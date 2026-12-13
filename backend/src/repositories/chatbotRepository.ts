import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';

export type ChatbotPortalType = 'CORE' | 'B2B' | 'B2C';

export interface ChatbotActor {
  portalType: ChatbotPortalType;
  userId: string;
  userName: string;
  userRole: string;
  orgId?: number | null;
  orgName?: string | null;
  custAuthId?: number | null;
  email?: string | null;
}

export interface ChatbotMessageRecord {
  MSG_ID: number;
  SESSION_ID: number;
  SENDER: 'USER' | 'ASSISTANT';
  MESSAGE_TEXT: string;
  INTENT_CODE: string | null;
  AI_MODE: string | null;
  METADATA_JSON: any;
  CREATED_ON: string;
}

export const chatbotRepository = {
  async getOrCreateActiveSession(actor: ChatbotActor): Promise<number> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<{ SESSION_ID: number }>(
        `SELECT SESSION_ID
           FROM T_CHATBOT_SESSION
          WHERE PORTAL_TYPE = :portalType
            AND UPPER(USER_ID) = UPPER(:userId)
            AND IS_ACTIVE = 'Y'
          ORDER BY SESSION_ID DESC
          FETCH FIRST 1 ROWS ONLY`,
        { portalType: actor.portalType, userId: actor.userId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (res.rows && res.rows.length > 0) {
        return Number(res.rows[0].SESSION_ID);
      }

      const seqRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_CHATBOT_SESSION_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const sessionId = Number(seqRes.rows?.[0]?.NEXTVAL || 1001);

      await connection.execute(
        `INSERT INTO T_CHATBOT_SESSION (
           SESSION_ID, PORTAL_TYPE, USER_ID, USER_ROLE, ORG_ID, CUST_AUTH_ID, TITLE, IS_ACTIVE, CREATED_ON, LAST_MESSAGE_ON
         ) VALUES (
           :sessionId, :portalType, :userId, :userRole, :orgId, :custAuthId, :title, 'Y', SYSDATE, SYSDATE
         )`,
        {
          sessionId,
          portalType: actor.portalType,
          userId: actor.userId.slice(0, 80),
          userRole: actor.userRole.slice(0, 50),
          orgId: actor.orgId || null,
          custAuthId: actor.custAuthId || null,
          title: `${actor.portalType} Assistant — ${actor.userName}`.slice(0, 200)
        },
        { autoCommit: true }
      );
      return sessionId;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async saveMessage(params: {
    sessionId: number;
    sender: 'USER' | 'ASSISTANT';
    messageText: string;
    intentCode?: string | null;
    aiMode?: string;
    metadata?: any;
  }): Promise<number> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const seqRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_CHATBOT_MSG_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const msgId = Number(seqRes.rows?.[0]?.NEXTVAL || 10001);

      await connection.execute(
        `INSERT INTO T_CHATBOT_MESSAGE (
           MSG_ID, SESSION_ID, SENDER, MESSAGE_TEXT, INTENT_CODE, AI_MODE, METADATA_JSON, CREATED_ON
         ) VALUES (
           :msgId, :sessionId, :sender, :messageText, :intentCode, :aiMode, :metadataJson, SYSDATE
         )`,
        {
          msgId,
          sessionId: params.sessionId,
          sender: params.sender,
          messageText: params.messageText,
          intentCode: params.intentCode || null,
          aiMode: params.aiMode || 'SMART_DB',
          metadataJson: params.metadata ? JSON.stringify(params.metadata) : null
        },
        { autoCommit: false }
      );

      await connection.execute(
        `UPDATE T_CHATBOT_SESSION SET LAST_MESSAGE_ON = SYSDATE WHERE SESSION_ID = :sessionId`,
        { sessionId: params.sessionId },
        { autoCommit: false }
      );

      await connection.commit();
      return msgId;
    } catch (err) {
      if (connection) {
        try { await connection.rollback(); } catch { /* ignore */ }
      }
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getHistory(actor: ChatbotActor, limit: number = 40): Promise<ChatbotMessageRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const sessRes = await connection.execute<{ SESSION_ID: number }>(
        `SELECT SESSION_ID
           FROM T_CHATBOT_SESSION
          WHERE PORTAL_TYPE = :portalType
            AND UPPER(USER_ID) = UPPER(:userId)
            AND IS_ACTIVE = 'Y'
          ORDER BY SESSION_ID DESC
          FETCH FIRST 1 ROWS ONLY`,
        { portalType: actor.portalType, userId: actor.userId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!sessRes.rows || sessRes.rows.length === 0) return [];
      const sessionId = Number(sessRes.rows[0].SESSION_ID);

      const res = await connection.execute<any>(
        `SELECT * FROM (
           SELECT
             MSG_ID, SESSION_ID, SENDER, MESSAGE_TEXT, INTENT_CODE, AI_MODE, METADATA_JSON,
             TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
           FROM T_CHATBOT_MESSAGE
           WHERE SESSION_ID = :sessionId
           ORDER BY MSG_ID DESC
           FETCH FIRST :lim ROWS ONLY
         ) ORDER BY MSG_ID ASC`,
        { sessionId, lim: limit },
        {
          outFormat: oracledb.OUT_FORMAT_OBJECT,
          fetchInfo: {
            MESSAGE_TEXT: { type: oracledb.STRING },
            METADATA_JSON: { type: oracledb.STRING }
          }
        }
      );

      return (res.rows || []).map((r) => {
        let meta = null;
        if (r.METADATA_JSON) {
          try { meta = JSON.parse(r.METADATA_JSON); } catch { meta = null; }
        }
        return {
          MSG_ID: Number(r.MSG_ID),
          SESSION_ID: Number(r.SESSION_ID),
          SENDER: r.SENDER,
          MESSAGE_TEXT: r.MESSAGE_TEXT || '',
          INTENT_CODE: r.INTENT_CODE || null,
          AI_MODE: r.AI_MODE || 'SMART_DB',
          METADATA_JSON: meta,
          CREATED_ON: r.CREATED_ON
        };
      });
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async clearSession(actor: ChatbotActor): Promise<void> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `UPDATE T_CHATBOT_SESSION
            SET IS_ACTIVE = 'N'
          WHERE PORTAL_TYPE = :portalType
            AND UPPER(USER_ID) = UPPER(:userId)
            AND IS_ACTIVE = 'Y'`,
        { portalType: actor.portalType, userId: actor.userId },
        { autoCommit: true }
      );
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // =========================================================================
  // ROLE-SCOPED LIVE DATA LOOKUPS FOR CHATBOT GROUNDING
  // =========================================================================

  async getCoreOverviewStats(): Promise<{
    totalPolicies: number;
    inForcePolicies: number;
    pendingApprovalPolicies: number;
    totalProposals: number;
    pendingProposals: number;
    totalCustomers: number;
    kycVerifiedCustomers: number;
    openClaims: number;
    activeAnnuities: number;
    totalSumAssured: number;
  }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const q = async (sql: string) => {
        const r = await connection!.execute<{ V: number }>(sql, {}, { outFormat: oracledb.OUT_FORMAT_OBJECT });
        return Number(r.rows?.[0]?.V || 0);
      };

      const [
        totalPolicies,
        inForcePolicies,
        pendingApprovalPolicies,
        totalProposals,
        pendingProposals,
        totalCustomers,
        kycVerifiedCustomers,
        openClaims,
        activeAnnuities,
        totalSumAssured
      ] = await Promise.all([
        q(`SELECT COUNT(1) AS V FROM T_POLICY_INFO WHERE IS_ACTIVE = 'Y'`),
        q(`SELECT COUNT(1) AS V FROM T_POLICY_INFO WHERE IS_ACTIVE = 'Y' AND POL_STATUS = 'IN_FORCE'`),
        q(`SELECT COUNT(1) AS V FROM T_POLICY_INFO WHERE IS_ACTIVE = 'Y' AND POL_STATUS = 'PENDING_APPROVAL'`),
        q(`SELECT COUNT(1) AS V FROM T_PROPOSAL_INFO WHERE IS_ACTIVE = 'Y'`),
        q(`SELECT COUNT(1) AS V FROM T_PROPOSAL_INFO WHERE IS_ACTIVE = 'Y' AND PROP_STATUS IN ('DRAFT','SUBMITTED','UNDERWRITING','REWORK')`),
        q(`SELECT COUNT(1) AS V FROM MTBL_CUSTOMER WHERE NVL(CUST_STATUS,'Y') = 'Y'`),
        q(`SELECT COUNT(1) AS V FROM MTBL_CUSTOMER WHERE NVL(KYC_STATUS,'PENDING') = 'VERIFIED'`),
        q(`SELECT COUNT(1) AS V FROM T_CLAIM_MASTER WHERE CLAIM_STATUS NOT IN ('SETTLED','PAID','REJECTED','CLOSED')`),
        q(`SELECT COUNT(1) AS V FROM T_ANNUITY_CONTRACT WHERE IS_ACTIVE = 'Y' AND CONTRACT_STATUS IN ('IN_PAYOUT','DEFERRED')`),
        q(`SELECT NVL(SUM(POL_SUM_ASSURED), 0) AS V FROM T_POLICY_INFO WHERE IS_ACTIVE = 'Y' AND POL_STATUS = 'IN_FORCE'`)
      ]);

      return {
        totalPolicies,
        inForcePolicies,
        pendingApprovalPolicies,
        totalProposals,
        pendingProposals,
        totalCustomers,
        kycVerifiedCustomers,
        openClaims,
        activeAnnuities,
        totalSumAssured
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async lookupPolicyScoped(polNo: string, actor: ChatbotActor): Promise<any | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let scopeSql = '';
      const binds: Record<string, any> = { polNo: polNo.trim().toUpperCase() };

      if (actor.portalType === 'B2C') {
        scopeSql = ` AND (p.CUST_AUTH_ID = :custAuthId OR LOWER(TRIM(a.PAS_EMAIL)) = :normEmail)`;
        binds.custAuthId = actor.custAuthId || -1;
        binds.normEmail = (actor.email || '').trim().toLowerCase();
      } else if (actor.portalType === 'B2B') {
        scopeSql = ` AND (
          p.ORG_ID = :orgId
          OR EXISTS (
            SELECT 1 FROM T_POLICY_AGENCY_COMM pac
            INNER JOIN T_PORTAL_ORGANIZATION po ON po.ORG_ID = :orgId
            WHERE pac.POL_NO = p.POL_NO AND pac.IS_ACTIVE = 'Y'
              AND po.INTERMEDIARY_ID IS NOT NULL AND pac.AGENCY_ID = po.INTERMEDIARY_ID
          )
        )`;
        binds.orgId = actor.orgId || -1;
      }

      const res = await connection.execute<any>(
        `SELECT
           p.POL_NO, p.PROP_NO, p.POL_PROD_CODE, NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
           p.POL_STATUS, p.POL_TERM, p.POL_PAY_FREQ,
           NVL(p.POL_SUM_ASSURED, 0) AS SUM_ASSURED,
           NVL(p.POL_INSTALLMENT_PREM, 0) AS INSTALLMENT_PREM,
           NVL(p.POL_TOTAL_PREM_PAID, 0) AS TOTAL_PREM_PAID,
           TO_CHAR(p.POL_INCEPTION_DATE, 'YYYY-MM-DD') AS INCEPTION_DATE,
           TO_CHAR(p.POL_MATURITY_DATE, 'YYYY-MM-DD') AS MATURITY_DATE,
           TO_CHAR(p.POL_NEXT_DUE_DATE, 'YYYY-MM-DD') AS NEXT_DUE_DATE,
           a.PAS_NAME, a.PAS_EMAIL, a.PAS_MOBILE
         FROM T_POLICY_INFO p
         LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
         LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
         WHERE UPPER(p.POL_NO) = :polNo
           ${scopeSql}
           AND ROWNUM = 1`,
        binds,
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows?.[0] || null;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async lookupProposalScoped(propNo: string, actor: ChatbotActor): Promise<any | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let scopeSql = '';
      const binds: Record<string, any> = { propNo: propNo.trim().toUpperCase() };

      if (actor.portalType === 'B2C') {
        scopeSql = ` AND (p.CUST_AUTH_ID = :custAuthId OR LOWER(TRIM(a.PAS_EMAIL)) = :normEmail)`;
        binds.custAuthId = actor.custAuthId || -1;
        binds.normEmail = (actor.email || '').trim().toLowerCase();
      } else if (actor.portalType === 'B2B') {
        scopeSql = ` AND (
          p.ORG_ID = :orgId
          OR EXISTS (
            SELECT 1 FROM T_PROPOSAL_COMMISSION pc
            INNER JOIN T_PORTAL_ORGANIZATION po ON po.ORG_ID = :orgId
            WHERE pc.PROP_NO = p.PROP_NO AND pc.IS_ACTIVE = 'Y'
              AND po.INTERMEDIARY_ID IS NOT NULL AND pc.AGENCY_ID = po.INTERMEDIARY_ID
          )
        )`;
        binds.orgId = actor.orgId || -1;
      }

      const res = await connection.execute<any>(
        `SELECT
           p.PROP_NO, p.PROP_PROD_CODE, NVL(pr.PROD_NAME, p.PROP_PROD_CODE) AS PROD_NAME,
           p.PROP_STATUS, p.PROP_TERM, p.PROP_PAY_FREQ,
           NVL(p.PROP_SUM_ASSURED, 0) AS SUM_ASSURED,
           TO_CHAR(p.CREATED_ON, 'YYYY-MM-DD') AS CREATED_ON,
           a.PAS_NAME, a.PAS_EMAIL, a.PAS_MOBILE
         FROM T_PROPOSAL_INFO p
         LEFT JOIN T_PROPOSAL_ASSURED a ON a.PROP_NO = p.PROP_NO
         LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.PROP_PROD_CODE
         WHERE UPPER(p.PROP_NO) = :propNo
           ${scopeSql}
           AND ROWNUM = 1`,
        binds,
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows?.[0] || null;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async lookupCustomerCore(custCode: string): Promise<any | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `SELECT CUST_CODE, CUST_NAME, TO_CHAR(CUST_DOB,'YYYY-MM-DD') AS DOB,
                CUST_MOBILE, CUST_EMAIL, KYC_ID_TYPE, KYC_ID_NUMBER, NVL(KYC_STATUS,'PENDING') AS KYC_STATUS
           FROM MTBL_CUSTOMER
          WHERE UPPER(CUST_CODE) = :code AND ROWNUM = 1`,
        { code: custCode.trim().toUpperCase() },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows?.[0] || null;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getActiveProductsSummary(limit: number = 8): Promise<any[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `SELECT PROD_CODE, PROD_NAME, PROD_TYPE, NVL(PROD_MIN_SA, 0) AS MIN_SA, NVL(PROD_MAX_SA, 0) AS MAX_SA
           FROM MTBL_PRODUCT
          WHERE NVL(IS_ACTIVE, 'Y') = 'Y'
          ORDER BY PROD_CODE ASC
          FETCH FIRST :lim ROWS ONLY`,
        { lim: limit },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getOverdueOrDuePremiumsScoped(actor: ChatbotActor): Promise<any[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let scopeSql = '';
      const binds: Record<string, any> = {};

      if (actor.portalType === 'B2C') {
        scopeSql = ` AND (p.CUST_AUTH_ID = :custAuthId OR EXISTS (SELECT 1 FROM T_POLICY_ASSURED a WHERE a.POL_NO = p.POL_NO AND LOWER(TRIM(a.PAS_EMAIL)) = :normEmail))`;
        binds.custAuthId = actor.custAuthId || -1;
        binds.normEmail = (actor.email || '').trim().toLowerCase();
      } else if (actor.portalType === 'B2B') {
        scopeSql = ` AND (
          p.ORG_ID = :orgId
          OR EXISTS (
            SELECT 1 FROM T_POLICY_AGENCY_COMM pac
            INNER JOIN T_PORTAL_ORGANIZATION po ON po.ORG_ID = :orgId
            WHERE pac.POL_NO = p.POL_NO AND pac.IS_ACTIVE = 'Y'
              AND po.INTERMEDIARY_ID IS NOT NULL AND pac.AGENCY_ID = po.INTERMEDIARY_ID
          )
        )`;
        binds.orgId = actor.orgId || -1;
      }

      const res = await connection.execute<any>(
        `SELECT
           s.POL_NO,
           NVL((SELECT MAX(a.PAS_NAME) FROM T_POLICY_ASSURED a WHERE a.POL_NO = s.POL_NO), s.POL_NO) AS INSURED_NAME,
           s.INSTALLMENT_NO,
           TO_CHAR(s.SCHEDULED_DATE, 'YYYY-MM-DD') AS DUE_DATE,
           NVL(s.INSTALLMENT_AMOUNT, 0) AS AMOUNT,
           CASE WHEN TRUNC(s.SCHEDULED_DATE) < TRUNC(SYSDATE) THEN 'OVERDUE' ELSE 'UPCOMING' END AS DUE_STATUS
         FROM T_POLICY_PREMIUM_SCHEDULE s
         INNER JOIN T_POLICY_INFO p ON p.POL_NO = s.POL_NO AND p.IS_ACTIVE = 'Y'
         WHERE s.IS_ACTIVE = 'Y'
           AND s.PAYMENT_STATUS <> 'PAID'
           ${scopeSql}
         ORDER BY s.SCHEDULED_DATE ASC
         FETCH FIRST 10 ROWS ONLY`,
        binds,
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  }
};
