import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';
import {
  AgencyRecord,
  AgencyCommRateRecord,
  HierarchyCommLine,
  ProposalCommissionDetail,
  PolicyCommissionHeader,
  CustomTierOverride
} from '../types/agency';

async function fetchAllFromCursor<T = any>(resultSet: oracledb.ResultSet<T>): Promise<T[]> {
  const rows: T[] = [];
  try {
    let chunk: T[];
    while ((chunk = await resultSet.getRows(200)) && chunk.length > 0) {
      rows.push(...chunk);
    }
  } finally {
    await resultSet.close();
  }
  return rows;
}

export const agencyRepository = {
  // ===========================================================================
  // 1. AGENCY / BROKER / PARTNER / OTHER DISTRIBUTION CHANNELS CRUD
  // ===========================================================================

  async findAllAgencies(filters?: { channelType?: string; status?: string; search?: string }): Promise<AgencyRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          a.AGENCY_ID,
          a.AGENCY_CODE,
          a.AGENCY_NAME,
          a.CHANNEL_TYPE,
          a.SUB_CHANNEL,
          a.HIERARCHY_LEVEL,
          a.TIER_ORDER,
          a.PARENT_AGENCY_ID,
          p.AGENCY_CODE AS PARENT_CODE,
          p.AGENCY_NAME AS PARENT_NAME,
          a.BRANCH_NAME,
          a.LICENSE_NO,
          TO_CHAR(a.LICENSE_EXPIRY_DATE, 'YYYY-MM-DD') AS LICENSE_EXPIRY_DATE,
          a.CONTACT_PERSON,
          a.MOBILE,
          a.EMAIL,
          a.TAX_ID,
          a.BANK_NAME,
          a.BANK_ACCOUNT_NO,
          NVL(a.FY_COMM_PCT, 0) AS FY_COMM_PCT,
          NVL(a.RN_COMM_PCT, 0) AS RN_COMM_PCT,
          NVL(a.OVERRIDE_FY_PCT, 0) AS OVERRIDE_FY_PCT,
          NVL(a.OVERRIDE_RN_PCT, 0) AS OVERRIDE_RN_PCT,
          a.STATUS,
          a.REMARKS,
          a.IS_ACTIVE,
          a.CREATED_BY,
          TO_CHAR(a.CREATED_ON, 'YYYY-MM-DD') AS CREATED_ON,
          (SELECT COUNT(1) FROM T_AGENCY_MASTER c WHERE c.PARENT_AGENCY_ID = a.AGENCY_ID AND c.IS_ACTIVE = 'Y') AS CHILD_COUNT
        FROM T_AGENCY_MASTER a
        LEFT JOIN T_AGENCY_MASTER p ON p.AGENCY_ID = a.PARENT_AGENCY_ID
        WHERE a.IS_ACTIVE = 'Y'
      `;
      const binds: Record<string, any> = {};

      if (filters?.channelType && filters.channelType !== 'ALL') {
        sql += ` AND UPPER(a.CHANNEL_TYPE) = :channelType`;
        binds.channelType = filters.channelType.toUpperCase();
      }
      if (filters?.status && filters.status !== 'ALL') {
        sql += ` AND UPPER(a.STATUS) = :status`;
        binds.status = filters.status.toUpperCase();
      }
      if (filters?.search && filters.search.trim()) {
        sql += ` AND (UPPER(a.AGENCY_CODE) LIKE :q OR UPPER(a.AGENCY_NAME) LIKE :q OR UPPER(NVL(a.LICENSE_NO, '')) LIKE :q OR UPPER(NVL(a.BRANCH_NAME, '')) LIKE :q)`;
        binds.q = `%${filters.search.trim().toUpperCase()}%`;
      }

      sql += ` ORDER BY a.CHANNEL_TYPE ASC, a.TIER_ORDER ASC, a.AGENCY_CODE ASC`;

      const res = await connection.execute<AgencyRecord>(sql, binds, {
        outFormat: oracledb.OUT_FORMAT_OBJECT
      });
      const rows = res.rows || [];

      // Compute full upline hierarchy path for display
      const byId = new Map<number, AgencyRecord>();
      for (const r of rows) byId.set(Number(r.AGENCY_ID), r);
      // If filtered, fetch parent map for accurate paths
      if (filters?.channelType && filters.channelType !== 'ALL') {
        const allRes = await connection.execute<any>(
          `SELECT AGENCY_ID, AGENCY_CODE, PARENT_AGENCY_ID FROM T_AGENCY_MASTER WHERE IS_ACTIVE = 'Y'`,
          {},
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        for (const a of allRes.rows || []) {
          if (!byId.has(Number(a.AGENCY_ID))) byId.set(Number(a.AGENCY_ID), a);
        }
      }

      return rows.map(r => {
        const chain: string[] = [];
        let curr: any = r;
        let guard = 0;
        while (curr && guard < 10) {
          chain.unshift(curr.AGENCY_CODE);
          curr = curr.PARENT_AGENCY_ID ? byId.get(Number(curr.PARENT_AGENCY_ID)) : null;
          guard++;
        }
        return { ...r, HIERARCHY_PATH: chain.join(' → ') };
      });
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async createAgency(payload: Partial<AgencyRecord>, username: string): Promise<AgencyRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const idRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_AGENCY_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const agencyId = Number(idRes.rows![0].NEXTVAL);

      await connection.execute(
        `INSERT INTO T_AGENCY_MASTER (
           AGENCY_ID, AGENCY_CODE, AGENCY_NAME, CHANNEL_TYPE, SUB_CHANNEL,
           HIERARCHY_LEVEL, TIER_ORDER, PARENT_AGENCY_ID, BRANCH_NAME,
           LICENSE_NO, LICENSE_EXPIRY_DATE, CONTACT_PERSON, MOBILE, EMAIL,
           TAX_ID, BANK_NAME, BANK_ACCOUNT_NO,
           FY_COMM_PCT, RN_COMM_PCT, OVERRIDE_FY_PCT, OVERRIDE_RN_PCT,
           STATUS, REMARKS, IS_ACTIVE, CREATED_BY, CREATED_ON
         ) VALUES (
           :agencyId, :code, :name, :channelType, :subChannel,
           :levelName, :tierOrder, :parentId, :branchName,
           :licenseNo, TO_DATE(:licExp, 'YYYY-MM-DD'), :contact, :mobile, :email,
           :taxId, :bankName, :bankAcc,
           :fyPct, :rnPct, :ovFyPct, :ovRnPct,
           :status, :remarks, 'Y', :createdBy, SYSDATE
         )`,
        {
          agencyId,
          code: String(payload.AGENCY_CODE || '').trim().toUpperCase(),
          name: String(payload.AGENCY_NAME || '').trim(),
          channelType: String(payload.CHANNEL_TYPE || 'AGENCY').toUpperCase(),
          subChannel: payload.SUB_CHANNEL || null,
          levelName: String(payload.HIERARCHY_LEVEL || 'WRITING_AGENT').toUpperCase(),
          tierOrder: Number(payload.TIER_ORDER ?? 4),
          parentId: payload.PARENT_AGENCY_ID ? Number(payload.PARENT_AGENCY_ID) : null,
          branchName: payload.BRANCH_NAME || null,
          licenseNo: payload.LICENSE_NO || null,
          licExp: payload.LICENSE_EXPIRY_DATE ? String(payload.LICENSE_EXPIRY_DATE).slice(0, 10) : null,
          contact: payload.CONTACT_PERSON || null,
          mobile: payload.MOBILE || null,
          email: payload.EMAIL || null,
          taxId: payload.TAX_ID || null,
          bankName: payload.BANK_NAME || null,
          bankAcc: payload.BANK_ACCOUNT_NO || null,
          fyPct: Number(payload.FY_COMM_PCT ?? 15),
          rnPct: Number(payload.RN_COMM_PCT ?? 5),
          ovFyPct: Number(payload.OVERRIDE_FY_PCT ?? 0),
          ovRnPct: Number(payload.OVERRIDE_RN_PCT ?? 0),
          status: String(payload.STATUS || 'ACTIVE').toUpperCase(),
          remarks: payload.REMARKS || null,
          createdBy: username.substring(0, 50)
        },
        { autoCommit: true }
      );

      const all = await this.findAllAgencies();
      return all.find(a => Number(a.AGENCY_ID) === agencyId)!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async updateAgency(agencyId: number, payload: Partial<AgencyRecord>, username: string): Promise<AgencyRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      if (payload.PARENT_AGENCY_ID && Number(payload.PARENT_AGENCY_ID) === Number(agencyId)) {
        throw new Error('An agency entity cannot be its own parent.');
      }
      await connection.execute(
        `UPDATE T_AGENCY_MASTER
            SET AGENCY_NAME         = :name,
                CHANNEL_TYPE        = :channelType,
                SUB_CHANNEL         = :subChannel,
                HIERARCHY_LEVEL     = :levelName,
                TIER_ORDER          = :tierOrder,
                PARENT_AGENCY_ID    = :parentId,
                BRANCH_NAME         = :branchName,
                LICENSE_NO          = :licenseNo,
                LICENSE_EXPIRY_DATE = TO_DATE(:licExp, 'YYYY-MM-DD'),
                CONTACT_PERSON      = :contact,
                MOBILE              = :mobile,
                EMAIL               = :email,
                TAX_ID              = :taxId,
                BANK_NAME           = :bankName,
                BANK_ACCOUNT_NO     = :bankAcc,
                FY_COMM_PCT         = :fyPct,
                RN_COMM_PCT         = :rnPct,
                OVERRIDE_FY_PCT     = :ovFyPct,
                OVERRIDE_RN_PCT     = :ovRnPct,
                STATUS              = :status,
                REMARKS             = :remarks,
                MODIFIED_BY         = :modBy,
                MODIFIED_ON         = SYSDATE
          WHERE AGENCY_ID = :agencyId`,
        {
          agencyId,
          name: String(payload.AGENCY_NAME || '').trim(),
          channelType: String(payload.CHANNEL_TYPE || 'AGENCY').toUpperCase(),
          subChannel: payload.SUB_CHANNEL || null,
          levelName: String(payload.HIERARCHY_LEVEL || 'WRITING_AGENT').toUpperCase(),
          tierOrder: Number(payload.TIER_ORDER ?? 4),
          parentId: payload.PARENT_AGENCY_ID ? Number(payload.PARENT_AGENCY_ID) : null,
          branchName: payload.BRANCH_NAME || null,
          licenseNo: payload.LICENSE_NO || null,
          licExp: payload.LICENSE_EXPIRY_DATE ? String(payload.LICENSE_EXPIRY_DATE).slice(0, 10) : null,
          contact: payload.CONTACT_PERSON || null,
          mobile: payload.MOBILE || null,
          email: payload.EMAIL || null,
          taxId: payload.TAX_ID || null,
          bankName: payload.BANK_NAME || null,
          bankAcc: payload.BANK_ACCOUNT_NO || null,
          fyPct: Number(payload.FY_COMM_PCT ?? 15),
          rnPct: Number(payload.RN_COMM_PCT ?? 5),
          ovFyPct: Number(payload.OVERRIDE_FY_PCT ?? 0),
          ovRnPct: Number(payload.OVERRIDE_RN_PCT ?? 0),
          status: String(payload.STATUS || 'ACTIVE').toUpperCase(),
          remarks: payload.REMARKS || null,
          modBy: username.substring(0, 50)
        },
        { autoCommit: true }
      );

      const all = await this.findAllAgencies();
      return all.find(a => Number(a.AGENCY_ID) === agencyId)!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async deleteAgency(agencyId: number, username: string): Promise<void> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const childRes = await connection.execute<{ CNT: number }>(
        `SELECT COUNT(1) AS CNT FROM T_AGENCY_MASTER WHERE PARENT_AGENCY_ID = :agencyId AND IS_ACTIVE = 'Y'`,
        { agencyId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (Number(childRes.rows?.[0]?.CNT || 0) > 0) {
        throw new Error('Cannot deactivate an agency node that still has active subordinate agents/branches.');
      }
      await connection.execute(
        `UPDATE T_AGENCY_MASTER SET IS_ACTIVE = 'N', STATUS = 'INACTIVE', MODIFIED_BY = :modBy, MODIFIED_ON = SYSDATE WHERE AGENCY_ID = :agencyId`,
        { agencyId, modBy: username.substring(0, 50) },
        { autoCommit: true }
      );
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 2. PRODUCT / CHANNEL COMMISSION RATE MATRIX CRUD
  // ===========================================================================

  async findAllRates(): Promise<AgencyCommRateRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<AgencyCommRateRecord>(
        `SELECT r.RATE_ID, r.CHANNEL_TYPE, r.PROD_CODE,
                CASE WHEN r.PROD_CODE = 'ALL' THEN 'All Products' ELSE NVL(p.PROD_NAME, r.PROD_CODE) END AS PROD_NAME,
                r.HIERARCHY_LEVEL, r.FY_COMM_PCT, r.RN_COMM_PCT, r.OVERRIDE_FY_PCT, r.OVERRIDE_RN_PCT,
                TO_CHAR(r.EFF_FROM_DATE, 'YYYY-MM-DD') AS EFF_FROM_DATE,
                TO_CHAR(r.EFF_TO_DATE, 'YYYY-MM-DD') AS EFF_TO_DATE,
                r.REMARKS, r.IS_ACTIVE
           FROM T_AGENCY_COMM_RATE r
           LEFT JOIN MTBL_PRODUCT p ON p.PROD_CODE = r.PROD_CODE
          WHERE r.IS_ACTIVE = 'Y'
          ORDER BY r.CHANNEL_TYPE, r.PROD_CODE, r.HIERARCHY_LEVEL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async saveRate(payload: Partial<AgencyCommRateRecord>, username: string): Promise<AgencyCommRateRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      if (payload.RATE_ID) {
        await connection.execute(
          `UPDATE T_AGENCY_COMM_RATE
              SET CHANNEL_TYPE    = :ch,
                  PROD_CODE       = :prodCode,
                  HIERARCHY_LEVEL = :lvl,
                  FY_COMM_PCT     = :fy,
                  RN_COMM_PCT     = :rn,
                  OVERRIDE_FY_PCT = :ovFy,
                  OVERRIDE_RN_PCT = :ovRn,
                  EFF_FROM_DATE   = TO_DATE(:effFrom, 'YYYY-MM-DD'),
                  EFF_TO_DATE     = TO_DATE(:effTo, 'YYYY-MM-DD'),
                  REMARKS         = :remarks,
                  MODIFIED_BY     = :userBy,
                  MODIFIED_ON     = SYSDATE
            WHERE RATE_ID = :rateId`,
          {
            rateId: Number(payload.RATE_ID),
            ch: String(payload.CHANNEL_TYPE || 'AGENCY').toUpperCase(),
            prodCode: String(payload.PROD_CODE || 'ALL').trim().toUpperCase(),
            lvl: String(payload.HIERARCHY_LEVEL || 'WRITING_AGENT').toUpperCase(),
            fy: Number(payload.FY_COMM_PCT ?? 15),
            rn: Number(payload.RN_COMM_PCT ?? 5),
            ovFy: Number(payload.OVERRIDE_FY_PCT ?? 0),
            ovRn: Number(payload.OVERRIDE_RN_PCT ?? 0),
            effFrom: payload.EFF_FROM_DATE ? String(payload.EFF_FROM_DATE).slice(0, 10) : null,
            effTo: payload.EFF_TO_DATE ? String(payload.EFF_TO_DATE).slice(0, 10) : null,
            remarks: payload.REMARKS || null,
            userBy: username.substring(0, 50)
          },
          { autoCommit: true }
        );
      } else {
        await connection.execute(
          `INSERT INTO T_AGENCY_COMM_RATE (
             RATE_ID, CHANNEL_TYPE, PROD_CODE, HIERARCHY_LEVEL,
             FY_COMM_PCT, RN_COMM_PCT, OVERRIDE_FY_PCT, OVERRIDE_RN_PCT,
             EFF_FROM_DATE, EFF_TO_DATE, REMARKS, IS_ACTIVE, CREATED_BY, CREATED_ON
           ) VALUES (
             SEQ_AGENCY_RATE_ID.NEXTVAL, :ch, :prodCode, :lvl,
             :fy, :rn, :ovFy, :ovRn,
             NVL(TO_DATE(:effFrom, 'YYYY-MM-DD'), TRUNC(SYSDATE)),
             TO_DATE(:effTo, 'YYYY-MM-DD'), :remarks, 'Y', :userBy, SYSDATE
           )`,
          {
            ch: String(payload.CHANNEL_TYPE || 'AGENCY').toUpperCase(),
            prodCode: String(payload.PROD_CODE || 'ALL').trim().toUpperCase(),
            lvl: String(payload.HIERARCHY_LEVEL || 'WRITING_AGENT').toUpperCase(),
            fy: Number(payload.FY_COMM_PCT ?? 15),
            rn: Number(payload.RN_COMM_PCT ?? 5),
            ovFy: Number(payload.OVERRIDE_FY_PCT ?? 0),
            ovRn: Number(payload.OVERRIDE_RN_PCT ?? 0),
            effFrom: payload.EFF_FROM_DATE ? String(payload.EFF_FROM_DATE).slice(0, 10) : null,
            effTo: payload.EFF_TO_DATE ? String(payload.EFF_TO_DATE).slice(0, 10) : null,
            remarks: payload.REMARKS || null,
            userBy: username.substring(0, 50)
          },
          { autoCommit: true }
        );
      }
      return this.findAllRates();
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async deleteRate(rateId: number, username: string): Promise<void> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `UPDATE T_AGENCY_COMM_RATE SET IS_ACTIVE = 'N', MODIFIED_BY = :userBy, MODIFIED_ON = SYSDATE WHERE RATE_ID = :rateId`,
        { rateId, userBy: username.substring(0, 50) },
        { autoCommit: true }
      );
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 3. ORACLE PKG_AGENCY_COMMISSION: PREVIEW HIERARCHY COMMISSION
  // ===========================================================================

  async previewHierarchyCommission(params: {
    agencyId: number;
    prodCode: string;
    basePremium: number;
    premType?: string;
  }) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<{ cursor: oracledb.ResultSet<HierarchyCommLine> }>(
        `BEGIN
           PKG_AGENCY_COMMISSION.PREVIEW_HIERARCHY_COMM(
             P_AGENCY_ID    => :agencyId,
             P_PROD_CODE    => :prodCode,
             P_BASE_PREMIUM => :basePrem,
             P_PREM_TYPE    => :premType,
             P_CURSOR       => :cursor
           );
         END;`,
        {
          agencyId: Number(params.agencyId),
          prodCode: String(params.prodCode || 'ALL'),
          basePrem: Number(params.basePremium || 0),
          premType: String(params.premType || 'FY').toUpperCase(),
          cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR }
        },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const lines = await fetchAllFromCursor<HierarchyCommLine>(res.outBinds!.cursor);
      const directPct = lines.filter(l => l.IS_OVERRIDE_YN === 'N').reduce((s, l) => s + Number(l.COMM_PCT || 0), 0);
      const directAmt = lines.filter(l => l.IS_OVERRIDE_YN === 'N').reduce((s, l) => s + Number(l.COMM_AMOUNT || 0), 0);
      const overridePct = lines.filter(l => l.IS_OVERRIDE_YN === 'Y').reduce((s, l) => s + Number(l.COMM_PCT || 0), 0);
      const overrideAmt = lines.filter(l => l.IS_OVERRIDE_YN === 'Y').reduce((s, l) => s + Number(l.COMM_AMOUNT || 0), 0);

      return {
        agencyId: Number(params.agencyId),
        prodCode: params.prodCode,
        premType: String(params.premType || 'FY').toUpperCase(),
        basePremium: Number(params.basePremium || 0),
        directCommPct: Math.round(directPct * 10000) / 10000,
        directCommAmount: Math.round(directAmt * 100) / 100,
        overrideCommPct: Math.round(overridePct * 10000) / 10000,
        overrideCommAmount: Math.round(overrideAmt * 100) / 100,
        totalCommPct: Math.round((directPct + overridePct) * 10000) / 10000,
        totalCommAmount: Math.round((directAmt + overrideAmt) * 100) / 100,
        hierarchyLines: lines
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 4. PROPOSAL COMMISSION (STEP 9 IN PROPOSAL)
  // ===========================================================================

  async getProposalCommission(propNo: string): Promise<ProposalCommissionDetail | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const hdrRes = await connection.execute<any>(
        `SELECT PROP_COMM_ID, PROP_NO, AGENCY_ID, AGENCY_CODE, AGENCY_NAME,
                CHANNEL_TYPE, SUB_CHANNEL, PREM_TYPE, BASE_PREMIUM,
                DIRECT_COMM_PCT, DIRECT_COMM_AMOUNT, OVERRIDE_COMM_PCT, OVERRIDE_COMM_AMOUNT,
                TOTAL_COMM_PCT, TOTAL_COMM_AMOUNT, REMARKS,
                TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
           FROM T_PROPOSAL_COMMISSION
          WHERE PROP_NO = :propNo AND IS_ACTIVE = 'Y'`,
        { propNo: propNo.trim() },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!hdrRes.rows || hdrRes.rows.length === 0) return null;
      const header = hdrRes.rows[0];

      const dtlRes = await connection.execute<HierarchyCommLine>(
        `SELECT h.HIER_LINE_ID, h.AGENCY_ID, h.AGENCY_CODE, h.AGENCY_NAME,
                h.CHANNEL_TYPE, a.SUB_CHANNEL, h.HIERARCHY_LEVEL, h.TIER_ORDER,
                h.IS_OVERRIDE_YN, h.PARENT_AGENCY_ID, a.BRANCH_NAME,
                h.BASE_PREMIUM, h.COMM_PCT, h.COMM_AMOUNT
           FROM T_PROPOSAL_COMM_HIER h
           LEFT JOIN T_AGENCY_MASTER a ON a.AGENCY_ID = h.AGENCY_ID
          WHERE h.PROP_COMM_ID = :propCommId AND h.IS_ACTIVE = 'Y'
          ORDER BY h.HIER_LINE_ID ASC`,
        { propCommId: header.PROP_COMM_ID },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      return { header, hierarchyLines: dtlRes.rows || [] };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async saveProposalCommission(
    params: {
      propNo: string;
      agencyId: number;
      prodCode: string;
      basePremium: number;
      premType?: string;
      remarks?: string;
      customRates?: CustomTierOverride[];
    },
    username: string
  ): Promise<ProposalCommissionDetail> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `BEGIN
           PKG_AGENCY_COMMISSION.SAVE_PROPOSAL_COMMISSION(
             P_PROP_NO      => :propNo,
             P_AGENCY_ID    => :agencyId,
             P_PROD_CODE    => :prodCode,
             P_BASE_PREMIUM => :basePrem,
             P_PREM_TYPE    => :premType,
             P_USER         => :userBy,
             P_REMARKS      => :remarks,
             P_OUT_TOTAL    => :outTotal
           );
         END;`,
        {
          propNo: params.propNo.trim(),
          agencyId: Number(params.agencyId),
          prodCode: String(params.prodCode || 'ALL'),
          basePrem: Number(params.basePremium || 0),
          premType: String(params.premType || 'FY').toUpperCase(),
          userBy: username.substring(0, 50),
          remarks: params.remarks || null,
          outTotal: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        },
        { autoCommit: false }
      );

      // Apply optional per-tier rate overrides if user customized rates in Step 9
      if (params.customRates && params.customRates.length > 0) {
        const basePrem = Number(params.basePremium || 0);
        for (const ov of params.customRates) {
          const pct = Math.max(0, Number(ov.commPct || 0));
          const amt = Math.round((basePrem * pct) / 100 * 100) / 100;
          await connection.execute(
            `UPDATE T_PROPOSAL_COMM_HIER
                SET COMM_PCT = :pct, COMM_AMOUNT = :amt
              WHERE PROP_NO = :propNo AND AGENCY_ID = :agyId AND IS_ACTIVE = 'Y'`,
            { pct, amt, propNo: params.propNo.trim(), agyId: Number(ov.agencyId) },
            { autoCommit: false }
          );
        }
        // Recalculate header rollups from customized tier lines
        await connection.execute(
          `UPDATE T_PROPOSAL_COMMISSION h
              SET DIRECT_COMM_PCT      = NVL((SELECT SUM(COMM_PCT)    FROM T_PROPOSAL_COMM_HIER d WHERE d.PROP_COMM_ID = h.PROP_COMM_ID AND d.IS_OVERRIDE_YN = 'N' AND d.IS_ACTIVE = 'Y'), 0),
                  DIRECT_COMM_AMOUNT   = NVL((SELECT SUM(COMM_AMOUNT) FROM T_PROPOSAL_COMM_HIER d WHERE d.PROP_COMM_ID = h.PROP_COMM_ID AND d.IS_OVERRIDE_YN = 'N' AND d.IS_ACTIVE = 'Y'), 0),
                  OVERRIDE_COMM_PCT    = NVL((SELECT SUM(COMM_PCT)    FROM T_PROPOSAL_COMM_HIER d WHERE d.PROP_COMM_ID = h.PROP_COMM_ID AND d.IS_OVERRIDE_YN = 'Y' AND d.IS_ACTIVE = 'Y'), 0),
                  OVERRIDE_COMM_AMOUNT = NVL((SELECT SUM(COMM_AMOUNT) FROM T_PROPOSAL_COMM_HIER d WHERE d.PROP_COMM_ID = h.PROP_COMM_ID AND d.IS_OVERRIDE_YN = 'Y' AND d.IS_ACTIVE = 'Y'), 0),
                  TOTAL_COMM_PCT       = NVL((SELECT SUM(COMM_PCT)    FROM T_PROPOSAL_COMM_HIER d WHERE d.PROP_COMM_ID = h.PROP_COMM_ID AND d.IS_ACTIVE = 'Y'), 0),
                  TOTAL_COMM_AMOUNT    = NVL((SELECT SUM(COMM_AMOUNT) FROM T_PROPOSAL_COMM_HIER d WHERE d.PROP_COMM_ID = h.PROP_COMM_ID AND d.IS_ACTIVE = 'Y'), 0),
                  MODIFIED_BY          = :userBy,
                  MODIFIED_ON          = SYSDATE
            WHERE h.PROP_NO = :propNo AND h.IS_ACTIVE = 'Y'`,
          { propNo: params.propNo.trim(), userBy: username.substring(0, 50) },
          { autoCommit: false }
        );
      }

      await connection.commit();
      return (await this.getProposalCommission(params.propNo))!;
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 5. POLICY COMMISSION (STEP 9 IN POLICY + CONVERSION + RENEWALS)
  // ===========================================================================

  async getPolicyCommissions(polNo: string): Promise<PolicyCommissionHeader[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const hdrRes = await connection.execute<PolicyCommissionHeader>(
        `SELECT h.POL_COMM_ID, h.COMM_NO, h.POL_NO, h.PROP_NO, h.PROD_CODE,
                NVL(pr.PROD_NAME, h.PROD_CODE) AS PROD_NAME,
                h.INSURED_NAME, h.AGENCY_ID, h.AGENCY_CODE, h.AGENCY_NAME,
                h.CHANNEL_TYPE, h.SUB_CHANNEL, h.PREM_TYPE, h.BASE_PREMIUM,
                h.DIRECT_COMM_PCT, h.DIRECT_COMM_AMOUNT,
                h.OVERRIDE_COMM_PCT, h.OVERRIDE_COMM_AMOUNT,
                h.TOTAL_COMM_PCT, h.TOTAL_COMM_AMOUNT,
                h.COMM_STATUS, h.APPROVED_BY,
                TO_CHAR(h.APPROVED_ON, 'YYYY-MM-DD') AS APPROVED_DATE,
                TO_CHAR(h.CREATED_ON, 'YYYY-MM-DD') AS COMM_DATE,
                h.REMARKS
           FROM T_POLICY_AGENCY_COMM h
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = h.PROD_CODE
          WHERE h.POL_NO = :polNo AND h.IS_ACTIVE = 'Y'
          ORDER BY h.POL_COMM_ID DESC`,
        { polNo: polNo.trim() },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const headers = hdrRes.rows || [];
      if (headers.length === 0) return [];

      const dtlRes = await connection.execute<HierarchyCommLine & { POL_COMM_ID: number }>(
        `SELECT d.POL_COMM_DTL_ID, d.POL_COMM_ID, d.AGENCY_ID, d.AGENCY_CODE, d.AGENCY_NAME,
                d.CHANNEL_TYPE, a.SUB_CHANNEL, d.HIERARCHY_LEVEL, d.TIER_ORDER,
                d.IS_OVERRIDE_YN, d.PARENT_AGENCY_ID, a.BRANCH_NAME,
                d.BASE_PREMIUM, d.COMM_PCT, d.COMM_AMOUNT, d.PAYOUT_STATUS
           FROM T_POLICY_AGENCY_COMM_DTL d
           LEFT JOIN T_AGENCY_MASTER a ON a.AGENCY_ID = d.AGENCY_ID
          WHERE d.POL_NO = :polNo AND d.IS_ACTIVE = 'Y'
          ORDER BY d.POL_COMM_DTL_ID ASC`,
        { polNo: polNo.trim() },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const byComm = new Map<number, HierarchyCommLine[]>();
      for (const d of dtlRes.rows || []) {
        const cid = Number(d.POL_COMM_ID);
        if (!byComm.has(cid)) byComm.set(cid, []);
        byComm.get(cid)!.push(d);
      }

      return headers.map(h => ({
        ...h,
        hierarchyLines: byComm.get(Number(h.POL_COMM_ID)) || []
      }));
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async savePolicyCommission(
    params: {
      polNo: string;
      agencyId: number;
      premType?: string;
      basePremium?: number;
      remarks?: string;
      customRates?: CustomTierOverride[];
    },
    username: string
  ): Promise<{ commNo: string; totalCommAmount: number; commissions: PolicyCommissionHeader[] }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<{ commNo: string; outTotal: number }>(
        `BEGIN
           PKG_AGENCY_COMMISSION.SAVE_POLICY_COMMISSION(
             P_POL_NO       => :polNo,
             P_AGENCY_ID    => :agencyId,
             P_PREM_TYPE    => :premType,
             P_BASE_PREMIUM => :basePrem,
             P_USER         => :userBy,
             P_REMARKS      => :remarks,
             P_OUT_COMM_NO  => :commNo,
             P_OUT_TOTAL    => :outTotal
           );
         END;`,
        {
          polNo: params.polNo.trim(),
          agencyId: Number(params.agencyId),
          premType: String(params.premType || 'FY').toUpperCase(),
          basePrem: params.basePremium !== undefined && params.basePremium !== null ? Number(params.basePremium) : null,
          userBy: username.substring(0, 50),
          remarks: params.remarks || null,
          commNo: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 40 },
          outTotal: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        },
        { autoCommit: false }
      );

      const commNo = res.outBinds!.commNo;
      let totalCommAmount = Number(res.outBinds!.outTotal || 0);

      if (params.customRates && params.customRates.length > 0) {
        // Fetch actual base premium saved on header
        const hdrRes = await connection.execute<{ POL_COMM_ID: number; BASE_PREMIUM: number }>(
          `SELECT POL_COMM_ID, BASE_PREMIUM FROM T_POLICY_AGENCY_COMM WHERE COMM_NO = :commNo`,
          { commNo },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        const polCommId = hdrRes.rows?.[0]?.POL_COMM_ID;
        const basePrem = Number(hdrRes.rows?.[0]?.BASE_PREMIUM || params.basePremium || 0);
        if (polCommId) {
          for (const ov of params.customRates) {
            const pct = Math.max(0, Number(ov.commPct || 0));
            const amt = Math.round((basePrem * pct) / 100 * 100) / 100;
            await connection.execute(
              `UPDATE T_POLICY_AGENCY_COMM_DTL
                  SET COMM_PCT = :pct, COMM_AMOUNT = :amt
                WHERE POL_COMM_ID = :polCommId AND AGENCY_ID = :agyId AND IS_ACTIVE = 'Y'`,
              { pct, amt, polCommId, agyId: Number(ov.agencyId) },
              { autoCommit: false }
            );
          }
          await connection.execute(
            `UPDATE T_POLICY_AGENCY_COMM h
                SET DIRECT_COMM_PCT      = NVL((SELECT SUM(COMM_PCT)    FROM T_POLICY_AGENCY_COMM_DTL d WHERE d.POL_COMM_ID = h.POL_COMM_ID AND d.IS_OVERRIDE_YN = 'N' AND d.IS_ACTIVE = 'Y'), 0),
                    DIRECT_COMM_AMOUNT   = NVL((SELECT SUM(COMM_AMOUNT) FROM T_POLICY_AGENCY_COMM_DTL d WHERE d.POL_COMM_ID = h.POL_COMM_ID AND d.IS_OVERRIDE_YN = 'N' AND d.IS_ACTIVE = 'Y'), 0),
                    OVERRIDE_COMM_PCT    = NVL((SELECT SUM(COMM_PCT)    FROM T_POLICY_AGENCY_COMM_DTL d WHERE d.POL_COMM_ID = h.POL_COMM_ID AND d.IS_OVERRIDE_YN = 'Y' AND d.IS_ACTIVE = 'Y'), 0),
                    OVERRIDE_COMM_AMOUNT = NVL((SELECT SUM(COMM_AMOUNT) FROM T_POLICY_AGENCY_COMM_DTL d WHERE d.POL_COMM_ID = h.POL_COMM_ID AND d.IS_OVERRIDE_YN = 'Y' AND d.IS_ACTIVE = 'Y'), 0),
                    TOTAL_COMM_PCT       = NVL((SELECT SUM(COMM_PCT)    FROM T_POLICY_AGENCY_COMM_DTL d WHERE d.POL_COMM_ID = h.POL_COMM_ID AND d.IS_ACTIVE = 'Y'), 0),
                    TOTAL_COMM_AMOUNT    = NVL((SELECT SUM(COMM_AMOUNT) FROM T_POLICY_AGENCY_COMM_DTL d WHERE d.POL_COMM_ID = h.POL_COMM_ID AND d.IS_ACTIVE = 'Y'), 0),
                    MODIFIED_BY          = :userBy,
                    MODIFIED_ON          = SYSDATE
              WHERE h.POL_COMM_ID = :polCommId`,
            { polCommId, userBy: username.substring(0, 50) },
            { autoCommit: false }
          );
          const totRes = await connection.execute<{ TOTAL_COMM_AMOUNT: number }>(
            `SELECT TOTAL_COMM_AMOUNT FROM T_POLICY_AGENCY_COMM WHERE POL_COMM_ID = :polCommId`,
            { polCommId },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
          );
          totalCommAmount = Number(totRes.rows?.[0]?.TOTAL_COMM_AMOUNT || totalCommAmount);
        }
      }

      await connection.commit();
      const commissions = await this.getPolicyCommissions(params.polNo);
      return { commNo, totalCommAmount, commissions };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async updatePolicyCommissionStatus(commNo: string, status: 'APPROVED' | 'PAID', username: string, remarks?: string) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `BEGIN
           PKG_AGENCY_COMMISSION.UPDATE_POLICY_COMM_STATUS(
             P_COMM_NO => :commNo,
             P_STATUS  => :status,
             P_USER    => :userBy,
             P_REMARKS => :remarks
           );
         END;`,
        {
          commNo: commNo.trim(),
          status: status.toUpperCase(),
          userBy: username.substring(0, 50),
          remarks: remarks || null
        },
        { autoCommit: true }
      );
      return { commNo, status };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 6. SEPARATE REPORT 1: AGENT COMMISSION STATEMENT (PKG_AGENCY_COMMISSION)
  // ===========================================================================

  async getAgentCommissionStatement(filters: {
    fromDate?: string;
    toDate?: string;
    channelType?: string;
    agencyId?: number;
    premType?: string;
    status?: string;
  }) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<{ cursor: oracledb.ResultSet<any> }>(
        `BEGIN
           PKG_AGENCY_COMMISSION.GET_AGENT_COMM_STATEMENT(
             P_FROM_DATE    => :fromDate,
             P_TO_DATE      => :toDate,
             P_CHANNEL_TYPE => :channelType,
             P_AGENCY_ID    => :agencyId,
             P_PREM_TYPE    => :premType,
             P_STATUS       => :status,
             P_CURSOR       => :cursor
           );
         END;`,
        {
          fromDate: filters.fromDate || null,
          toDate: filters.toDate || null,
          channelType: filters.channelType || 'ALL',
          agencyId: filters.agencyId ? Number(filters.agencyId) : null,
          premType: filters.premType || 'ALL',
          status: filters.status || 'ALL',
          cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR }
        },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const lines = await fetchAllFromCursor<any>(res.outBinds!.cursor);

      // Build upline path map from T_AGENCY_MASTER
      const agyRes = await connection.execute<any>(
        `SELECT AGENCY_ID, AGENCY_CODE, AGENCY_NAME, HIERARCHY_LEVEL, PARENT_AGENCY_ID
           FROM T_AGENCY_MASTER WHERE IS_ACTIVE = 'Y'`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const agyMap = new Map<number, any>();
      for (const a of agyRes.rows || []) agyMap.set(Number(a.AGENCY_ID), a);

      const buildPath = (id: number): string => {
        const chain: string[] = [];
        let curr = agyMap.get(Number(id));
        let guard = 0;
        while (curr && guard < 10) {
          chain.unshift(curr.AGENCY_CODE);
          curr = curr.PARENT_AGENCY_ID ? agyMap.get(Number(curr.PARENT_AGENCY_ID)) : null;
          guard++;
        }
        return chain.join(' → ');
      };

      // Group by Agent/Broker/Partner
      const agentMap = new Map<number, any>();
      for (const row of lines) {
        const aid = Number(row.AGENCY_ID);
        if (!agentMap.has(aid)) {
          agentMap.set(aid, {
            AGENCY_ID: aid,
            AGENCY_CODE: row.AGENCY_CODE,
            AGENCY_NAME: row.AGENCY_NAME,
            CHANNEL_TYPE: row.CHANNEL_TYPE,
            SUB_CHANNEL: row.SUB_CHANNEL,
            HIERARCHY_LEVEL: row.HIERARCHY_LEVEL,
            TIER_ORDER: Number(row.TIER_ORDER || 4),
            BRANCH_NAME: row.BRANCH_NAME || '-',
            LICENSE_NO: row.LICENSE_NO || '-',
            PARENT_CODE: row.PARENT_CODE || null,
            PARENT_NAME: row.PARENT_NAME || null,
            HIERARCHY_PATH: buildPath(aid),
            POLICIES_COUNT: 0,
            POLICY_SET: new Set<string>(),
            DIRECT_POLICIES: 0,
            OVERRIDE_POLICIES: 0,
            TOTAL_BASE_PREMIUM: 0,
            DIRECT_COMM_AMOUNT: 0,
            OVERRIDE_COMM_AMOUNT: 0,
            TOTAL_COMM_AMOUNT: 0,
            earnings: [] as any[]
          });
        }
        const agg = agentMap.get(aid);
        agg.POLICY_SET.add(row.POL_NO);
        agg.POLICIES_COUNT = agg.POLICY_SET.size;
        const amt = Number(row.COMM_AMOUNT || 0);
        const prem = Number(row.BASE_PREMIUM || 0);
        agg.TOTAL_BASE_PREMIUM = Math.round((agg.TOTAL_BASE_PREMIUM + prem) * 100) / 100;
        if (row.IS_OVERRIDE_YN === 'Y') {
          agg.OVERRIDE_POLICIES += 1;
          agg.OVERRIDE_COMM_AMOUNT = Math.round((agg.OVERRIDE_COMM_AMOUNT + amt) * 100) / 100;
        } else {
          agg.DIRECT_POLICIES += 1;
          agg.DIRECT_COMM_AMOUNT = Math.round((agg.DIRECT_COMM_AMOUNT + amt) * 100) / 100;
        }
        agg.TOTAL_COMM_AMOUNT = Math.round((agg.DIRECT_COMM_AMOUNT + agg.OVERRIDE_COMM_AMOUNT) * 100) / 100;
        agg.earnings.push(row);
      }

      const agents = Array.from(agentMap.values())
        .map(({ POLICY_SET, ...rest }) => rest)
        .sort((a, b) => b.TOTAL_COMM_AMOUNT - a.TOTAL_COMM_AMOUNT);

      const summary = {
        totalAgents: agents.length,
        totalEntries: lines.length,
        totalDirectCommission: Math.round(agents.reduce((s, a) => s + a.DIRECT_COMM_AMOUNT, 0) * 100) / 100,
        totalOverrideCommission: Math.round(agents.reduce((s, a) => s + a.OVERRIDE_COMM_AMOUNT, 0) * 100) / 100,
        grandTotalCommission: Math.round(agents.reduce((s, a) => s + a.TOTAL_COMM_AMOUNT, 0) * 100) / 100
      };

      return { summary, agents, flatLines: lines };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 7. SEPARATE REPORT 2: POLICY COMMISSION STATEMENT (PKG_AGENCY_COMMISSION)
  // ===========================================================================

  async getPolicyCommissionStatement(filters: {
    fromDate?: string;
    toDate?: string;
    channelType?: string;
    polNo?: string;
    premType?: string;
    status?: string;
  }) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<{ cursor: oracledb.ResultSet<PolicyCommissionHeader> }>(
        `BEGIN
           PKG_AGENCY_COMMISSION.GET_POLICY_COMM_STATEMENT(
             P_FROM_DATE    => :fromDate,
             P_TO_DATE      => :toDate,
             P_CHANNEL_TYPE => :channelType,
             P_POL_NO       => :polNo,
             P_PREM_TYPE    => :premType,
             P_STATUS       => :status,
             P_CURSOR       => :cursor
           );
         END;`,
        {
          fromDate: filters.fromDate || null,
          toDate: filters.toDate || null,
          channelType: filters.channelType || 'ALL',
          polNo: filters.polNo || null,
          premType: filters.premType || 'ALL',
          status: filters.status || 'ALL',
          cursor: { dir: oracledb.BIND_OUT, type: oracledb.CURSOR }
        },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const headers = await fetchAllFromCursor<PolicyCommissionHeader>(res.outBinds!.cursor);

      // Attach hierarchy tier lines for each policy commission record
      if (headers.length > 0) {
        const commIds = headers.map(h => Number(h.POL_COMM_ID));
        const dtlRes = await connection.execute<HierarchyCommLine & { POL_COMM_ID: number }>(
          `SELECT d.POL_COMM_DTL_ID, d.POL_COMM_ID, d.AGENCY_ID, d.AGENCY_CODE, d.AGENCY_NAME,
                  d.CHANNEL_TYPE, a.SUB_CHANNEL, d.HIERARCHY_LEVEL, d.TIER_ORDER,
                  d.IS_OVERRIDE_YN, d.PARENT_AGENCY_ID, a.BRANCH_NAME,
                  d.BASE_PREMIUM, d.COMM_PCT, d.COMM_AMOUNT, d.PAYOUT_STATUS
             FROM T_POLICY_AGENCY_COMM_DTL d
             LEFT JOIN T_AGENCY_MASTER a ON a.AGENCY_ID = d.AGENCY_ID
            WHERE d.IS_ACTIVE = 'Y'
            ORDER BY d.POL_COMM_ID DESC, d.POL_COMM_DTL_ID ASC`,
          {},
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        const idSet = new Set(commIds);
        const byComm = new Map<number, HierarchyCommLine[]>();
        for (const d of dtlRes.rows || []) {
          const cid = Number(d.POL_COMM_ID);
          if (!idSet.has(cid)) continue;
          if (!byComm.has(cid)) byComm.set(cid, []);
          byComm.get(cid)!.push(d);
        }
        for (const h of headers) {
          h.hierarchyLines = byComm.get(Number(h.POL_COMM_ID)) || [];
        }
      }

      const totalBasePremium = Math.round(headers.reduce((s, h) => s + Number(h.BASE_PREMIUM || 0), 0) * 100) / 100;
      const totalDirectCommission = Math.round(headers.reduce((s, h) => s + Number(h.DIRECT_COMM_AMOUNT || 0), 0) * 100) / 100;
      const totalOverrideCommission = Math.round(headers.reduce((s, h) => s + Number(h.OVERRIDE_COMM_AMOUNT || 0), 0) * 100) / 100;
      const totalCommission = Math.round(headers.reduce((s, h) => s + Number(h.TOTAL_COMM_AMOUNT || 0), 0) * 100) / 100;

      const summary = {
        totalRecords: headers.length,
        uniquePolicies: new Set(headers.map(h => h.POL_NO)).size,
        totalBasePremium,
        totalDirectCommission,
        totalOverrideCommission,
        totalCommission,
        avgCommissionPct: totalBasePremium > 0 ? Math.round((totalCommission / totalBasePremium) * 10000) / 100 : 0
      };

      return { summary, policies: headers };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  }
};
