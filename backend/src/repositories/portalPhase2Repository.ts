import oracledb from 'oracledb';
import { getCachedCurrencyCode } from '../config/currency';
import { getConnection, releaseConnection } from '../config/database';
import { getSystemCurrency } from '../config/currency';
import { proposalRepository } from './proposalRepository';
import { policyRepository } from './policyRepository';
import { policyServicingRepository } from './policyServicingRepository';
import { claimRepository } from './claimRepository';
import { groupLifeRepository } from './groupLifeRepository';
import { PortalType } from '../types/portal';

export const portalPhase2Repository = {
  // ===========================================================================
  // 1. B2C PROPOSALS (ONLINE SUBMISSION & TRACKING)
  // ===========================================================================

  async getB2CProposals(custAuthId: number, email: string) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const normEmail = (email || '').trim().toLowerCase();
      const res = await connection.execute<any>(
        `SELECT p.PROP_NO, p.PROP_STATUS, p.FPR_STATUS, p.PROP_PROD_CODE,
                NVL(pr.PROD_NAME, p.PROP_PROD_CODE) AS PROD_NAME,
                p.PROP_PLAN_TYPE, p.PROP_TERM, p.PROP_PREM_PAY_TERM,
                NVL(p.PROP_SUM_ASSURED, 0) AS SUM_ASSURED,
                p.PROP_PAY_FREQ,
                NVL(s.PPS_TOTAL_PAYABLE, NVL(s.PPS_INSTALLMENT_PREM, 0)) AS TOTAL_PAYABLE,
                TO_CHAR(p.CREATED_ON, 'YYYY-MM-DD') AS CREATED_ON,
                a.PAS_NAME
           FROM T_PROPOSAL_INFO p
           LEFT JOIN T_PROPOSAL_ASSURED a ON a.PROP_NO = p.PROP_NO
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.PROP_PROD_CODE
           LEFT JOIN T_PROPOSAL_PREMIUM_SUMMARY s ON s.PROP_NO = p.PROP_NO
          WHERE p.CUST_AUTH_ID = :custAuthId
             OR (a.PAS_EMAIL IS NOT NULL AND LOWER(TRIM(a.PAS_EMAIL)) = :normEmail)
          ORDER BY p.PROP_ID DESC`,
        { custAuthId, normEmail },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async createPortalProposal(
    portalType: 'B2C' | 'B2B',
    scope: { custAuthId?: number; orgId?: number; userId: string },
    formData: any
  ) {
    // Enforce B2B product access & max SA limit if configured
    if (portalType === 'B2B' && scope.orgId) {
      let conn: oracledb.Connection | null = null;
      try {
        conn = await getConnection();
        const chk = await conn.execute<any>(
          `SELECT CAN_QUOTE_YN, CAN_ISSUE_YN, MAX_SA_LIMIT
             FROM T_PORTAL_ORG_PRODUCT
            WHERE ORG_ID = :orgId AND PROD_CODE = :prodCode AND STATUS = 'ACTIVE'`,
          { orgId: scope.orgId, prodCode: formData.info.PROP_PROD_CODE },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        if (chk.rows && chk.rows.length > 0) {
          const rule = chk.rows[0];
          if (rule.CAN_ISSUE_YN !== 'Y') {
            throw new Error(`Your organization is not authorized to submit proposals for product '${formData.info.PROP_PROD_CODE}'.`);
          }
          if (rule.MAX_SA_LIMIT && Number(formData.info.PROP_SUM_ASSURED) > Number(rule.MAX_SA_LIMIT)) {
            throw new Error(
              `Sum Assured (${getCachedCurrencyCode()} ${Number(formData.info.PROP_SUM_ASSURED).toLocaleString()}) exceeds your organization's authorized limit (${getCachedCurrencyCode()} ${Number(rule.MAX_SA_LIMIT).toLocaleString()}).`
            );
          }
        }
      } finally {
        if (conn) await releaseConnection(conn);
      }
    }

    // Create real proposal via Core Proposal Engine (runs live Oracle PKG_TARIFF!)
    const created = await proposalRepository.create(formData, scope.userId.substring(0, 26));
    const propNo = created.info.PROP_NO;

    // Tag SOURCE_CHANNEL + CUST_AUTH_ID / ORG_ID on T_PROPOSAL_INFO
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `UPDATE T_PROPOSAL_INFO
            SET SOURCE_CHANNEL = :portalType,
                CUST_AUTH_ID   = :custAuthId,
                ORG_ID         = :orgId
          WHERE PROP_NO = :propNo`,
        {
          portalType,
          custAuthId: scope.custAuthId || null,
          orgId: scope.orgId || null,
          propNo
        },
        { autoCommit: true }
      );
    } finally {
      if (connection) await releaseConnection(connection);
    }

    return created;
  },

  // ===========================================================================
  // 2. B2C POLICY SCHEDULE DETAIL (OWNERSHIP VERIFIED)
  // ===========================================================================

  async getB2CPolicyDetail(custAuthId: number, email: string, polNo: string) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const own = await connection.execute<{ CNT: number }>(
        `SELECT COUNT(1) AS CNT
           FROM T_POLICY_INFO p
           LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
          WHERE p.POL_NO = :polNo
            AND (p.CUST_AUTH_ID = :custAuthId OR (a.PAS_EMAIL IS NOT NULL AND LOWER(TRIM(a.PAS_EMAIL)) = :normEmail))`,
        { polNo: polNo.trim(), custAuthId, normEmail: (email || '').trim().toLowerCase() },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (Number(own.rows?.[0]?.CNT || 0) === 0) {
        throw new Error(`Policy '${polNo}' is not associated with your customer account.`);
      }
    } finally {
      if (connection) await releaseConnection(connection);
    }

    const detail = await policyRepository.findByPolicyNo(polNo);
    const receipts = await policyServicingRepository.getAllReceipts(undefined, polNo);
    return { ...detail, receipts };
  },

  // ===========================================================================
  // 3. ONLINE PAYMENT GATEWAY CHECKOUT (FPR & RPR)
  // ===========================================================================

  async processOnlinePaymentCheckout(input: {
    portalType: PortalType;
    custAuthId?: number;
    orgId?: number;
    purpose: 'FPR' | 'RPR';
    propNo?: string;
    polNo?: string;
    paymentMethod: 'CARD' | 'BANK_TRANSFER' | 'WALLET';
    cardLast4?: string;
    userId: string;
  }) {
    const gwRef = `KPG-${Date.now().toString().slice(-8)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const mappedPayMode = input.paymentMethod === 'BANK_TRANSFER' ? 'BANK_TRANSFER' : 'CARD';
    const todayStr = new Date().toISOString().slice(0, 10);

    let receiptNo = '';
    let voucherNo = '';
    let amount = 0;

    if (input.purpose === 'FPR') {
      if (!input.propNo) throw new Error('Proposal Number is required for First Premium checkout.');
      const res = await policyServicingRepository.recordFirstPremium(
        {
          propNo: input.propNo,
          payMode: mappedPayMode,
          scheduledDate: todayStr,
          paidDate: todayStr,
          transactionRef: gwRef,
          remarks: `Online ${input.portalType} Payment Gateway (${input.paymentMethod}${input.cardLast4 ? ' ****' + input.cardLast4 : ''})`
        },
        input.userId.substring(0, 30)
      );
      receiptNo = res.receipt.RECEIPT_NO;
      voucherNo = res.voucherNo;
      amount = Number(res.receipt.TOTAL_PAID || 0);
    } else {
      if (!input.polNo) throw new Error('Policy Number is required for Renewal Premium checkout.');
      const res = await policyServicingRepository.recordRenewalPremium(
        {
          polNo: input.polNo,
          payMode: mappedPayMode,
          paidDate: todayStr,
          transactionRef: gwRef,
          remarks: `Online ${input.portalType} Renewal Gateway (${input.paymentMethod}${input.cardLast4 ? ' ****' + input.cardLast4 : ''})`
        },
        input.userId.substring(0, 30)
      );
      receiptNo = res.receipt.RECEIPT_NO;
      voucherNo = res.voucherNo;
      amount = Number(res.receipt.TOTAL_PAID || 0);
    }

    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const seqRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_PORTAL_PAY_TXN_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const txnId = Number(seqRes.rows?.[0]?.NEXTVAL || 1);
      const txnNo = `PTX-${new Date().toISOString().slice(0, 7).replace('-', '')}-${String(txnId).padStart(5, '0')}`;

      await connection.execute(
        `INSERT INTO T_PORTAL_PAYMENT_TXN (
           PAY_TXN_ID, TXN_NO, PORTAL_TYPE, CUST_AUTH_ID, ORG_ID, PURPOSE,
           PROP_NO, POL_NO, AMOUNT, CURRENCY_CODE, GATEWAY_PROVIDER, PAYMENT_METHOD,
           GATEWAY_REF_NO, RECEIPT_NO, GL_VOUCHER_NO, STATUS, CREATED_BY, CREATED_AT
         ) VALUES (
           :txnId, :txnNo, :portalType, :custAuthId, :orgId, :purpose,
           :propNo, :polNo, :amount, :currencyCode, 'KINSURE_PAY_GW', :paymentMethod,
           :gwRef, :receiptNo, :voucherNo, 'SUCCESS', :createdBy, SYSDATE
         )`,
        {
          txnId,
          txnNo,
          portalType: input.portalType,
          custAuthId: input.custAuthId || null,
          orgId: input.orgId || null,
          purpose: input.purpose,
          propNo: input.propNo || null,
          polNo: input.polNo || null,
          amount,
          currencyCode: (await getSystemCurrency()).code,
          paymentMethod: input.paymentMethod,
          gwRef,
          receiptNo,
          voucherNo,
          createdBy: input.userId.substring(0, 80)
        },
        { autoCommit: true }
      );

      return { txnNo, gatewayRef: gwRef, receiptNo, voucherNo, amount, status: 'SUCCESS' };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getPortalPayments(filter: { custAuthId?: number; orgId?: number }) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT PAY_TXN_ID, TXN_NO, PORTAL_TYPE, PURPOSE, PROP_NO, POL_NO, AMOUNT,
               CURRENCY_CODE, GATEWAY_PROVIDER, PAYMENT_METHOD, GATEWAY_REF_NO,
               RECEIPT_NO, GL_VOUCHER_NO, STATUS, CREATED_BY,
               TO_CHAR(CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT
          FROM T_PORTAL_PAYMENT_TXN
         WHERE 1=1
      `;
      const binds: any = {};
      if (filter.custAuthId) {
        sql += ` AND CUST_AUTH_ID = :custAuthId`;
        binds.custAuthId = filter.custAuthId;
      }
      if (filter.orgId) {
        sql += ` AND ORG_ID = :orgId`;
        binds.orgId = filter.orgId;
      }
      sql += ` ORDER BY PAY_TXN_ID DESC`;
      const res = await connection.execute<any>(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 4. ULIP FUND VALUE ENQUIRY & ATOMIC FUND SWITCHING
  // ===========================================================================

  async getUlipFundsAndHoldings(custAuthId: number, email: string) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const normEmail = (email || '').trim().toLowerCase();

      const fundsRes = await connection.execute<any>(
        `SELECT FUND_ID, FUND_CODE, FUND_NAME, RISK_PROFILE, ASSET_CLASS,
                NAV_PRICE, TO_CHAR(NAV_DATE, 'YYYY-MM-DD') AS NAV_DATE, YTD_RETURN_PCT
           FROM T_ULIP_FUND_MASTER
          WHERE IS_ACTIVE = 'Y'
          ORDER BY FUND_ID ASC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const holdRes = await connection.execute<any>(
        `SELECT h.HOLDING_ID, h.POL_NO, h.FUND_CODE, f.FUND_NAME, f.RISK_PROFILE,
                h.UNITS_HELD, h.AVG_NAV, f.NAV_PRICE AS CURRENT_NAV,
                ROUND(h.UNITS_HELD * f.NAV_PRICE, 2) AS MARKET_VALUE,
                ROUND(h.UNITS_HELD * (f.NAV_PRICE - h.AVG_NAV), 2) AS UNREALIZED_GAIN,
                TO_CHAR(h.UPDATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS UPDATED_AT
           FROM T_POLICY_ULIP_HOLDING h
          INNER JOIN T_ULIP_FUND_MASTER f ON f.FUND_CODE = h.FUND_CODE
          INNER JOIN T_POLICY_INFO p ON p.POL_NO = h.POL_NO
           LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
          WHERE (p.CUST_AUTH_ID = :custAuthId OR (a.PAS_EMAIL IS NOT NULL AND LOWER(TRIM(a.PAS_EMAIL)) = :normEmail))
            AND h.UNITS_HELD > 0
          ORDER BY h.POL_NO, MARKET_VALUE DESC`,
        { custAuthId, normEmail },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const holdings = holdRes.rows || [];
      const totalFundValue = Math.round(holdings.reduce((s: number, h: any) => s + Number(h.MARKET_VALUE || 0), 0) * 100) / 100;
      const totalGain = Math.round(holdings.reduce((s: number, h: any) => s + Number(h.UNREALIZED_GAIN || 0), 0) * 100) / 100;

      const switchRes = await connection.execute<any>(
        `SELECT SWITCH_ID, SWITCH_NO, POL_NO, FROM_FUND_CODE, TO_FUND_CODE,
                SWITCH_PCT, UNITS_SOLD, SWITCH_AMOUNT, UNITS_BOUGHT, STATUS,
                TO_CHAR(CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT
           FROM T_ULIP_FUND_SWITCH
          WHERE CUST_AUTH_ID = :custAuthId
          ORDER BY SWITCH_ID DESC`,
        { custAuthId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      return {
        funds: fundsRes.rows || [],
        holdings: holdings.map((h: any) => ({
          ...h,
          ALLOCATION_PCT: totalFundValue > 0 ? Math.round((Number(h.MARKET_VALUE) / totalFundValue) * 10000) / 100 : 0
        })),
        summary: {
          totalFundValue,
          totalGain,
          holdingsCount: holdings.length
        },
        switches: switchRes.rows || []
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async executeUlipFundSwitch(input: {
    custAuthId: number;
    email: string;
    polNo: string;
    fromFundCode: string;
    toFundCode: string;
    switchPct: number;
  }) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const polNo = input.polNo.trim();
      const fromCode = input.fromFundCode.trim().toUpperCase();
      const toCode = input.toFundCode.trim().toUpperCase();
      const pct = Number(input.switchPct);

      if (fromCode === toCode) throw new Error('Source fund and destination fund must be different.');
      if (isNaN(pct) || pct <= 0 || pct > 100) throw new Error('Switch percentage must be between 1% and 100%.');

      // Fetch current holding & NAVs
      const fromRes = await connection.execute<any>(
        `SELECT h.HOLDING_ID, h.UNITS_HELD, f.NAV_PRICE
           FROM T_POLICY_ULIP_HOLDING h
          INNER JOIN T_ULIP_FUND_MASTER f ON f.FUND_CODE = h.FUND_CODE
          WHERE h.POL_NO = :polNo AND h.FUND_CODE = :fromCode`,
        { polNo, fromCode },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!fromRes.rows || fromRes.rows.length === 0 || Number(fromRes.rows[0].UNITS_HELD) <= 0) {
        throw new Error(`No units available in fund '${fromCode}' for policy '${polNo}'.`);
      }

      const toFundRes = await connection.execute<any>(
        `SELECT NAV_PRICE FROM T_ULIP_FUND_MASTER WHERE FUND_CODE = :toCode AND IS_ACTIVE = 'Y'`,
        { toCode },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!toFundRes.rows || toFundRes.rows.length === 0) {
        throw new Error(`Destination fund '${toCode}' not found.`);
      }

      const curUnits = Number(fromRes.rows[0].UNITS_HELD);
      const fromNav = Number(fromRes.rows[0].NAV_PRICE);
      const toNav = Number(toFundRes.rows[0].NAV_PRICE);

      const unitsSold = Math.round(curUnits * (pct / 100) * 10000) / 10000;
      const switchAmount = Math.round(unitsSold * fromNav * 100) / 100;
      const unitsBought = Math.round((switchAmount / toNav) * 10000) / 10000;

      // 1. Deduct from source holding
      await connection.execute(
        `UPDATE T_POLICY_ULIP_HOLDING
            SET UNITS_HELD = GREATEST(0, UNITS_HELD - :unitsSold), UPDATED_BY = :byUser, UPDATED_AT = SYSDATE
          WHERE HOLDING_ID = :hid`,
        { unitsSold, byUser: input.email.substring(0, 80), hid: fromRes.rows[0].HOLDING_ID },
        { autoCommit: false }
      );

      // 2. Credit destination holding (UPSERT)
      await connection.execute(
        `MERGE INTO T_POLICY_ULIP_HOLDING t
         USING (SELECT :polNo AS POL_NO, :toCode AS FUND_CODE FROM DUAL) s
            ON (t.POL_NO = s.POL_NO AND t.FUND_CODE = s.FUND_CODE)
          WHEN MATCHED THEN
            UPDATE SET t.UNITS_HELD = t.UNITS_HELD + :unitsBought, t.UPDATED_BY = :byUser, t.UPDATED_AT = SYSDATE
          WHEN NOT MATCHED THEN
            INSERT (HOLDING_ID, POL_NO, FUND_CODE, UNITS_HELD, AVG_NAV, UPDATED_BY, UPDATED_AT)
            VALUES (SEQ_ULIP_HOLD_ID.NEXTVAL, :polNo, :toCode, :unitsBought, :toNav, :byUser, SYSDATE)`,
        { polNo, toCode, unitsBought, toNav, byUser: input.email.substring(0, 80) },
        { autoCommit: false }
      );

      // 3. Log in T_ULIP_FUND_SWITCH
      const swSeq = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_ULIP_SWITCH_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const swId = Number(swSeq.rows?.[0]?.NEXTVAL || 1);
      const switchNo = `SW-${new Date().toISOString().slice(0, 7).replace('-', '')}-${String(swId).padStart(5, '0')}`;

      await connection.execute(
        `INSERT INTO T_ULIP_FUND_SWITCH (
           SWITCH_ID, SWITCH_NO, POL_NO, CUST_AUTH_ID, FROM_FUND_CODE, TO_FUND_CODE,
           SWITCH_PCT, UNITS_SOLD, SWITCH_AMOUNT, UNITS_BOUGHT, STATUS, CREATED_BY, CREATED_AT
         ) VALUES (
           :swId, :switchNo, :polNo, :custAuthId, :fromCode, :toCode,
           :pct, :unitsSold, :switchAmount, :unitsBought, 'EXECUTED', :byUser, SYSDATE
         )`,
        {
          swId,
          switchNo,
          polNo,
          custAuthId: input.custAuthId,
          fromCode,
          toCode,
          pct,
          unitsSold,
          switchAmount,
          unitsBought,
          byUser: input.email.substring(0, 80)
        },
        { autoCommit: false }
      );

      await connection.commit();
      return { switchNo, polNo, fromFundCode: fromCode, toFundCode: toCode, switchPct: pct, unitsSold, switchAmount, unitsBought };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 5. PORTAL CLAIMS INTIMATION (REUSES CORE claimRepository.registerFnol)
  // ===========================================================================

  async intimatePortalClaim(
    portalType: 'B2C' | 'B2B',
    scope: { custAuthId?: number; orgId?: number; email?: string; userId: string },
    input: {
      polNo: string;
      claimType: string;
      dateOfLoss: string;
      causeOfLoss: string;
      placeOfLoss?: string;
      lossDescription?: string;
      intimantName: string;
      intimantRelation?: string;
      intimantContact?: string;
      claimedAmount?: number;
    }
  ) {
    const polDetail = await policyRepository.findByPolicyNo(input.polNo);
    if (!polDetail) throw new Error(`Policy '${input.polNo}' not found.`);

    // Verify ownership/isolation
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      if (portalType === 'B2C') {
        const chk = await connection.execute<{ CNT: number }>(
          `SELECT COUNT(1) AS CNT FROM T_POLICY_INFO p LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
            WHERE p.POL_NO = :polNo AND (p.CUST_AUTH_ID = :custAuthId OR LOWER(TRIM(a.PAS_EMAIL)) = :normEmail)`,
          { polNo: input.polNo.trim(), custAuthId: scope.custAuthId, normEmail: (scope.email || '').toLowerCase() },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        if (Number(chk.rows?.[0]?.CNT || 0) === 0) {
          throw new Error(`Policy '${input.polNo}' does not belong to your customer account.`);
        }
      } else if (portalType === 'B2B') {
        const chk = await connection.execute<{ CNT: number }>(
          `SELECT COUNT(1) AS CNT
             FROM T_POLICY_INFO p
            WHERE p.POL_NO = :polNo
              AND (
                p.ORG_ID = :orgId
                OR EXISTS (
                  SELECT 1
                    FROM T_POLICY_AGENCY_COMM pac
                    INNER JOIN T_PORTAL_ORGANIZATION po ON po.ORG_ID = :orgId
                   WHERE pac.POL_NO = p.POL_NO
                     AND pac.IS_ACTIVE = 'Y'
                     AND po.INTERMEDIARY_ID IS NOT NULL
                     AND pac.AGENCY_ID = po.INTERMEDIARY_ID
                )
              )`,
          { polNo: input.polNo.trim(), orgId: scope.orgId },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        if (Number(chk.rows?.[0]?.CNT || 0) === 0) {
          throw new Error(`Policy '${input.polNo}' does not belong to your organization.`);
        }
      }
    } finally {
      if (connection) await releaseConnection(connection);
    }

    const sa = Number(polDetail.info.POL_SUM_ASSURED || 0);
    return claimRepository.registerFnol(
      {
        lobType: 'IL',
        polNo: polDetail.info.POL_NO,
        insuredName: polDetail.assured?.PAS_NAME || 'Life Assured',
        prodCode: polDetail.info.POL_PROD_CODE,
        policySumAssured: sa,
        claimType: input.claimType || 'DEATH',
        dateOfLoss: input.dateOfLoss,
        causeOfLoss: input.causeOfLoss,
        placeOfLoss: input.placeOfLoss,
        lossDescription: input.lossDescription || `Intimated via ${portalType} Portal`,
        intimantName: input.intimantName,
        intimantRelation: input.intimantRelation || 'SELF',
        intimantContact: input.intimantContact,
        intimantEmail: scope.email,
        claimedAmount: Number(input.claimedAmount || sa)
      },
      scope.userId.substring(0, 30)
    );
  },

  // ===========================================================================
  // 6. PORTAL DOCUMENT UPLOAD & LISTING
  // ===========================================================================

  async savePortalDocument(input: {
    portalType: PortalType;
    custAuthId?: number;
    orgId?: number;
    refType: string;
    refNo?: string;
    docType: string;
    fileName: string;
    storedName: string;
    mimeType?: string;
    fileSize: number;
    remarks?: string;
    createdBy: string;
  }) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const seqRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_PORTAL_DOC_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const docId = Number(seqRes.rows?.[0]?.NEXTVAL || 1);
      const docNo = `DOC-${new Date().toISOString().slice(0, 7).replace('-', '')}-${String(docId).padStart(5, '0')}`;

      await connection.execute(
        `INSERT INTO T_PORTAL_DOCUMENT (
           DOC_ID, DOC_NO, PORTAL_TYPE, CUST_AUTH_ID, ORG_ID, REF_TYPE, REF_NO,
           DOC_TYPE, FILE_NAME, STORED_NAME, MIME_TYPE, FILE_SIZE, STATUS, REMARKS, CREATED_BY, CREATED_AT
         ) VALUES (
           :docId, :docNo, :portalType, :custAuthId, :orgId, :refType, :refNo,
           :docType, :fileName, :storedName, :mimeType, :fileSize, 'UPLOADED', :remarks, :createdBy, SYSDATE
         )`,
        {
          docId,
          docNo,
          portalType: input.portalType,
          custAuthId: input.custAuthId || null,
          orgId: input.orgId || null,
          refType: input.refType.toUpperCase(),
          refNo: input.refNo || null,
          docType: input.docType.toUpperCase(),
          fileName: input.fileName.substring(0, 250),
          storedName: input.storedName.substring(0, 250),
          mimeType: input.mimeType || 'application/octet-stream',
          fileSize: input.fileSize,
          remarks: input.remarks || null,
          createdBy: input.createdBy.substring(0, 80)
        },
        { autoCommit: false }
      );

      // If B2C customer uploaded KYC doc while KYC is PENDING, transition to SUBMITTED
      if (input.portalType === 'B2C' && input.custAuthId && input.refType.toUpperCase() === 'KYC') {
        await connection.execute(
          `UPDATE T_PORTAL_CUSTOMER_AUTH
              SET KYC_STATUS = CASE WHEN KYC_STATUS = 'PENDING' THEN 'SUBMITTED' ELSE KYC_STATUS END,
                  UPDATED_AT = SYSDATE
            WHERE CUST_AUTH_ID = :custAuthId`,
          { custAuthId: input.custAuthId },
          { autoCommit: false }
        );
      }

      await connection.commit();
      return { DOC_ID: docId, DOC_NO: docNo, FILE_NAME: input.fileName, DOC_TYPE: input.docType, REF_TYPE: input.refType };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getPortalDocuments(filter: { custAuthId?: number; orgId?: number }) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT DOC_ID, DOC_NO, PORTAL_TYPE, REF_TYPE, REF_NO, DOC_TYPE,
               FILE_NAME, STORED_NAME, MIME_TYPE, FILE_SIZE, STATUS, REMARKS, CREATED_BY,
               TO_CHAR(CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT
          FROM T_PORTAL_DOCUMENT
         WHERE 1=1
      `;
      const binds: any = {};
      if (filter.custAuthId) {
        sql += ` AND CUST_AUTH_ID = :custAuthId`;
        binds.custAuthId = filter.custAuthId;
      }
      if (filter.orgId) {
        sql += ` AND ORG_ID = :orgId`;
        binds.orgId = filter.orgId;
      }
      sql += ` ORDER BY DOC_ID DESC`;
      const res = await connection.execute<any>(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getPortalDocumentById(docId: number) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `SELECT DOC_ID, DOC_NO, PORTAL_TYPE, CUST_AUTH_ID, ORG_ID, FILE_NAME, STORED_NAME, MIME_TYPE
           FROM T_PORTAL_DOCUMENT WHERE DOC_ID = :docId`,
        { docId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows?.[0] || null;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 7. B2B AUTHORIZED PRODUCTS & GROUP LIFE BULK EMPLOYEE QUOTES
  // ===========================================================================

  async getB2BAuthorizedProducts(orgId: number) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `SELECT p.PROD_CODE, p.PROD_NAME,
                NVL(op.CAN_QUOTE_YN, 'Y') AS CAN_QUOTE_YN,
                NVL(op.CAN_ISSUE_YN, 'Y') AS CAN_ISSUE_YN,
                NVL(op.MAX_SA_LIMIT, 5000000) AS MAX_SA_LIMIT,
                CASE WHEN op.ORG_PROD_ID IS NOT NULL THEN 'Y' ELSE 'N' END AS ASSIGNED_YN
           FROM MTBL_PRODUCT p
           LEFT JOIN T_PORTAL_ORG_PRODUCT op
             ON op.PROD_CODE = p.PROD_CODE AND op.ORG_ID = :orgId AND op.STATUS = 'ACTIVE'
          ORDER BY p.PROD_CODE ASC`,
        { orgId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async saveOrgProductAccess(
    orgId: number,
    products: Array<{ prodCode: string; canQuote: boolean; canIssue: boolean; maxSaLimit?: number }>,
    adminUser: string
  ) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(`DELETE FROM T_PORTAL_ORG_PRODUCT WHERE ORG_ID = :orgId`, { orgId }, { autoCommit: false });
      for (const item of products) {
        if (!item.canQuote && !item.canIssue) continue;
        await connection.execute(
          `INSERT INTO T_PORTAL_ORG_PRODUCT (
             ORG_PROD_ID, ORG_ID, PROD_CODE, CAN_QUOTE_YN, CAN_ISSUE_YN, MAX_SA_LIMIT, STATUS, CREATED_BY, CREATED_AT
           ) VALUES (
             SEQ_PORTAL_ORG_PROD_ID.NEXTVAL, :orgId, :prodCode, :canQuote, :canIssue, :maxSa, 'ACTIVE', :adminUser, SYSDATE
           )`,
          {
            orgId,
            prodCode: item.prodCode,
            canQuote: item.canQuote ? 'Y' : 'N',
            canIssue: item.canIssue ? 'Y' : 'N',
            maxSa: item.maxSaLimit || 5000000,
            adminUser: adminUser.substring(0, 40)
          },
          { autoCommit: false }
        );
      }
      await connection.commit();
      return this.getB2BAuthorizedProducts(orgId);
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async createB2BGroupQuote(orgId: number, userId: string, payload: any) {
    const created = await groupLifeRepository.createQuote(payload, userId.substring(0, 26));
    const quoteNo = created.header.GL_QUOTE_NO;

    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `UPDATE T_GL_QUOTE_HEADER
            SET ORG_ID = :orgId, SOURCE_CHANNEL = 'B2B'
          WHERE GL_QUOTE_NO = :quoteNo`,
        { orgId, quoteNo },
        { autoCommit: true }
      );
    } finally {
      if (connection) await releaseConnection(connection);
    }
    return created;
  },

  async getB2BGroupQuotes(orgId: number) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `SELECT GL_QUOTE_ID, GL_QUOTE_NO, CORP_NAME, PROD_CODE, BENEFIT_STRUCTURE,
                FREE_COVER_LIMIT, TOTAL_MEMBERS, TOTAL_SUM_ASSURED,
                TOTAL_ANNUAL_PREMIUM AS NET_ANNUAL_PREMIUM,
                INSTALLMENT_PREMIUM AS TOTAL_PAYABLE,
                STATUS AS QUOTE_STATUS,
                TO_CHAR(CREATED_ON, 'YYYY-MM-DD') AS CREATED_ON,
                (SELECT COUNT(1) FROM T_GL_QUOTE_MEMBER m WHERE m.GL_QUOTE_NO = h.GL_QUOTE_NO AND (m.EOI_FLAG = 'Y' OR m.UNDERWRITING_FLAG = 'EVIDENCE_REQUIRED')) AS EOI_COUNT
           FROM T_GL_QUOTE_HEADER h
          WHERE h.ORG_ID = :orgId
          ORDER BY h.GL_QUOTE_ID DESC`,
        { orgId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 8. ADMIN SERVICE REQUEST GOVERNANCE
  // ===========================================================================

  async adminGetServiceRequests(status?: string) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT sr.SR_ID, sr.SR_NO, sr.PORTAL_TYPE, sr.POL_NO, sr.SR_TYPE,
               sr.REQUEST_SUMMARY, sr.STATUS, sr.REVIEWED_BY, sr.REVIEW_REMARKS,
               sr.CREATED_BY, TO_CHAR(sr.CREATED_AT, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_AT,
               c.FULL_NAME AS CUSTOMER_NAME,
               o.ORG_NAME
          FROM T_PORTAL_SERVICE_REQUEST sr
          LEFT JOIN T_PORTAL_CUSTOMER_AUTH c ON c.CUST_AUTH_ID = sr.CUST_AUTH_ID
          LEFT JOIN T_PORTAL_ORGANIZATION o ON o.ORG_ID = sr.ORG_ID
         WHERE 1=1
      `;
      const binds: any = {};
      if (status && status !== 'ALL') {
        sql += ` AND sr.STATUS = :status`;
        binds.status = status.toUpperCase();
      }
      sql += ` ORDER BY sr.SR_ID DESC`;
      const res = await connection.execute<any>(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async adminDecideServiceRequest(srNo: string, decision: 'APPROVED' | 'REJECTED' | 'COMPLETED', remarks: string | undefined, adminUser: string) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `UPDATE T_PORTAL_SERVICE_REQUEST
            SET STATUS = :decision, REVIEWED_BY = :adminUser, REVIEWED_AT = SYSDATE,
                REVIEW_REMARKS = :remarks, UPDATED_BY = :adminUser, UPDATED_AT = SYSDATE
          WHERE SR_NO = :srNo`,
        {
          srNo: srNo.trim(),
          decision,
          adminUser: adminUser.substring(0, 40),
          remarks: remarks || `${decision} by ${adminUser}`
        },
        { autoCommit: true }
      );
      return { srNo, status: decision };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  }
};
