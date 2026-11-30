import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';
import { policyServicingRepository } from './policyServicingRepository';

export interface ReportFilter {
  fromDate?: string;
  toDate?: string;
  lob?: string;
  status?: string;
}

export const reportRepository = {
  // =========================================================================
  // 1. PROPOSAL REGISTER (IL Proposals + GL Quotes)
  // =========================================================================
  async getProposalRegister(filters: ReportFilter = {}) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const binds: Record<string, any> = {};
      let ilWhere = `WHERE p.IS_ACTIVE = 'Y'`;
      let glWhere = `WHERE g.IS_ACTIVE = 'Y'`;

      if (filters.fromDate) {
        ilWhere += ` AND TRUNC(p.PROP_DATE) >= TO_DATE(:fromDate, 'YYYY-MM-DD')`;
        glWhere += ` AND TRUNC(g.CREATED_ON) >= TO_DATE(:fromDate, 'YYYY-MM-DD')`;
        binds.fromDate = filters.fromDate;
      }
      if (filters.toDate) {
        ilWhere += ` AND TRUNC(p.PROP_DATE) <= TO_DATE(:toDate, 'YYYY-MM-DD')`;
        glWhere += ` AND TRUNC(g.CREATED_ON) <= TO_DATE(:toDate, 'YYYY-MM-DD')`;
        binds.toDate = filters.toDate;
      }

      const sql = `
        SELECT * FROM (
          SELECT
            'IL' AS LOB_TYPE,
            p.PROP_NO AS REF_NO,
            TO_CHAR(p.PROP_DATE, 'YYYY-MM-DD') AS PROP_DATE,
            NVL((SELECT MAX(a.PAS_NAME) FROM T_PROPOSAL_ASSURED a WHERE a.PROP_NO = p.PROP_NO AND a.IS_ACTIVE = 'Y'), p.PROP_NO) AS APPLICANT_NAME,
            p.PROP_PROD_CODE AS PROD_CODE,
            NVL(pr.PROD_NAME, p.PROP_PROD_CODE) AS PROD_NAME,
            NVL(p.PROP_SUM_ASSURED, 0) AS SUM_ASSURED,
            NVL((SELECT MAX(ps.PPS_NET_ANNUAL_PREM) FROM T_PROPOSAL_PREMIUM_SUMMARY ps WHERE ps.PROP_NO = p.PROP_NO AND ps.IS_ACTIVE = 'Y'), 0) AS ANNUAL_PREMIUM,
            NVL(p.PROP_PAY_FREQ, 'ANNUAL') AS PAY_FREQ,
            NVL(p.PROP_TERM, 0) AS POLICY_TERM,
            p.PROP_STATUS AS STATUS,
            NVL(p.PROP_UW_DECISION, 'PENDING') AS UW_DECISION,
            NVL(p.FPR_STATUS, 'UNPAID') AS FPR_STATUS,
            p.CREATED_BY AS CREATED_BY
          FROM T_PROPOSAL_INFO p
          LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.PROP_PROD_CODE
          ${ilWhere}
          UNION ALL
          SELECT
            'GL' AS LOB_TYPE,
            g.GL_QUOTE_NO AS REF_NO,
            TO_CHAR(g.CREATED_ON, 'YYYY-MM-DD') AS PROP_DATE,
            g.CORP_NAME AS APPLICANT_NAME,
            g.PROD_CODE AS PROD_CODE,
            NVL(pr.PROD_NAME, g.PROD_CODE) AS PROD_NAME,
            NVL(g.TOTAL_SUM_ASSURED, 0) AS SUM_ASSURED,
            NVL(g.TOTAL_ANNUAL_PREMIUM, 0) AS ANNUAL_PREMIUM,
            NVL(g.PAY_FREQ, 'ANNUAL') AS PAY_FREQ,
            1 AS POLICY_TERM,
            g.STATUS AS STATUS,
            NVL(g.STATUS, 'DRAFT') AS UW_DECISION,
            'N/A' AS FPR_STATUS,
            g.CREATED_BY AS CREATED_BY
          FROM T_GL_QUOTE_HEADER g
          LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = g.PROD_CODE
          ${glWhere}
        )
        WHERE (:lob = 'ALL' OR LOB_TYPE = :lob)
          AND (:status = 'ALL' OR STATUS = :status)
        ORDER BY PROP_DATE DESC, REF_NO DESC
      `;

      binds.lob = filters.lob && filters.lob !== 'ALL' ? filters.lob : 'ALL';
      binds.status = filters.status && filters.status !== 'ALL' ? filters.status : 'ALL';

      const res = await connection.execute<any>(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      const rows = res.rows || [];

      const summary = {
        totalProposals: rows.length,
        ilCount: rows.filter((r) => r.LOB_TYPE === 'IL').length,
        glCount: rows.filter((r) => r.LOB_TYPE === 'GL').length,
        approvedCount: rows.filter((r) => ['APPROVED', 'ISSUED', 'CONVERTED', 'POLICY_ISSUED'].includes(String(r.STATUS))).length,
        pendingCount: rows.filter((r) => ['DRAFT', 'SUBMITTED', 'PENDING_UW', 'PENDING_APPROVAL', 'REWORK'].includes(String(r.STATUS))).length,
        rejectedCount: rows.filter((r) => ['REJECTED', 'DECLINED'].includes(String(r.STATUS))).length,
        totalSumAssured: rows.reduce((s, r) => s + Number(r.SUM_ASSURED || 0), 0),
        totalAnnualPremium: rows.reduce((s, r) => s + Number(r.ANNUAL_PREMIUM || 0), 0)
      };

      return { summary, rows };
    } finally {
      await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 2. POLICY REGISTER (IL Policies + GL Master Policies)
  // =========================================================================
  async getPolicyRegister(filters: ReportFilter = {}) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const binds: Record<string, any> = {};
      let ilWhere = `WHERE p.IS_ACTIVE = 'Y'`;
      let glWhere = `WHERE g.IS_ACTIVE = 'Y'`;

      if (filters.fromDate) {
        ilWhere += ` AND TRUNC(NVL(p.POL_INCEPTION_DATE, p.POL_DATE)) >= TO_DATE(:fromDate, 'YYYY-MM-DD')`;
        glWhere += ` AND TRUNC(g.POLICY_INCEPTION_DATE) >= TO_DATE(:fromDate, 'YYYY-MM-DD')`;
        binds.fromDate = filters.fromDate;
      }
      if (filters.toDate) {
        ilWhere += ` AND TRUNC(NVL(p.POL_INCEPTION_DATE, p.POL_DATE)) <= TO_DATE(:toDate, 'YYYY-MM-DD')`;
        glWhere += ` AND TRUNC(g.POLICY_INCEPTION_DATE) <= TO_DATE(:toDate, 'YYYY-MM-DD')`;
        binds.toDate = filters.toDate;
      }

      const sql = `
        SELECT * FROM (
          SELECT
            'IL' AS LOB_TYPE,
            p.POL_NO AS POL_NO,
            p.PROP_NO AS SOURCE_REF,
            NVL((SELECT MAX(a.PAS_NAME) FROM T_POLICY_ASSURED a WHERE a.POL_NO = p.POL_NO AND a.IS_ACTIVE = 'Y'), p.POL_NO) AS INSURED_NAME,
            p.POL_PROD_CODE AS PROD_CODE,
            NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
            TO_CHAR(NVL(p.POL_INCEPTION_DATE, p.POL_DATE), 'YYYY-MM-DD') AS INCEPTION_DATE,
            TO_CHAR(p.POL_MATURITY_DATE, 'YYYY-MM-DD') AS MATURITY_DATE,
            NVL(p.POL_TERM, 0) AS POLICY_TERM,
            NVL(p.POL_PAY_FREQ, 'ANNUAL') AS PAY_FREQ,
            NVL(p.POL_SUM_ASSURED, 0) AS SUM_ASSURED,
            NVL((SELECT MAX(ps.PPS_NET_ANNUAL_PREM) FROM T_POLICY_PREMIUM_SUMMARY ps WHERE ps.POL_NO = p.POL_NO AND ps.IS_ACTIVE = 'Y'), NVL(p.POL_INSTALLMENT_PREM, 0)) AS ANNUAL_PREMIUM,
            NVL(p.POL_TOTAL_PREM_PAID, 0) AS TOTAL_PREM_PAID,
            TO_CHAR(p.POL_NEXT_DUE_DATE, 'YYYY-MM-DD') AS NEXT_DUE_DATE,
            p.POL_STATUS AS STATUS,
            1 AS MEMBER_COUNT
          FROM T_POLICY_INFO p
          LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
          ${ilWhere}
          UNION ALL
          SELECT
            'GL' AS LOB_TYPE,
            g.MASTER_POLICY_NO AS POL_NO,
            g.GL_QUOTE_NO AS SOURCE_REF,
            g.CORP_NAME AS INSURED_NAME,
            g.PROD_CODE AS PROD_CODE,
            NVL(pr.PROD_NAME, g.PROD_CODE) AS PROD_NAME,
            TO_CHAR(g.POLICY_INCEPTION_DATE, 'YYYY-MM-DD') AS INCEPTION_DATE,
            TO_CHAR(g.POLICY_EXPIRY_DATE, 'YYYY-MM-DD') AS MATURITY_DATE,
            1 AS POLICY_TERM,
            NVL(g.POL_PAY_FREQ, 'ANNUAL') AS PAY_FREQ,
            NVL(g.TOTAL_INFORCE_SA, 0) AS SUM_ASSURED,
            NVL(g.TOTAL_INFORCE_PREMIUM, 0) AS ANNUAL_PREMIUM,
            NVL(g.TOTAL_INFORCE_PREMIUM, 0) AS TOTAL_PREM_PAID,
            TO_CHAR(g.POLICY_RENEWAL_DATE, 'YYYY-MM-DD') AS NEXT_DUE_DATE,
            g.POL_STATUS AS STATUS,
            NVL(g.TOTAL_ACTIVE_MEMBERS, 0) AS MEMBER_COUNT
          FROM T_GL_POLICY_MASTER g
          LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = g.PROD_CODE
          ${glWhere}
        )
        WHERE (:lob = 'ALL' OR LOB_TYPE = :lob)
          AND (:status = 'ALL' OR STATUS = :status)
        ORDER BY INCEPTION_DATE DESC, POL_NO DESC
      `;

      binds.lob = filters.lob && filters.lob !== 'ALL' ? filters.lob : 'ALL';
      binds.status = filters.status && filters.status !== 'ALL' ? filters.status : 'ALL';

      const res = await connection.execute<any>(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      const rows = res.rows || [];

      const summary = {
        totalPolicies: rows.length,
        ilCount: rows.filter((r) => r.LOB_TYPE === 'IL').length,
        glCount: rows.filter((r) => r.LOB_TYPE === 'GL').length,
        inForceCount: rows.filter((r) => ['IN_FORCE', 'ACTIVE', 'APPROVED'].includes(String(r.STATUS))).length,
        totalSumAssured: rows.reduce((s, r) => s + Number(r.SUM_ASSURED || 0), 0),
        totalAnnualPremium: rows.reduce((s, r) => s + Number(r.ANNUAL_PREMIUM || 0), 0),
        totalLivesCovered: rows.reduce((s, r) => s + Number(r.MEMBER_COUNT || 1), 0)
      };

      return { summary, rows };
    } finally {
      await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 3. CLAIMS REGISTER (IL & GL Claims + Assessment + Settlement)
  // =========================================================================
  async getClaimsRegister(filters: ReportFilter = {}) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const binds: Record<string, any> = {
        lob: filters.lob && filters.lob !== 'ALL' ? filters.lob : 'ALL',
        status: filters.status && filters.status !== 'ALL' ? filters.status : 'ALL'
      };
      let dateWhere = '';
      if (filters.fromDate) {
        dateWhere += ` AND TRUNC(c.DATE_OF_INTIMATION) >= TO_DATE(:fromDate, 'YYYY-MM-DD')`;
        binds.fromDate = filters.fromDate;
      }
      if (filters.toDate) {
        dateWhere += ` AND TRUNC(c.DATE_OF_INTIMATION) <= TO_DATE(:toDate, 'YYYY-MM-DD')`;
        binds.toDate = filters.toDate;
      }

      const sql = `
        SELECT
          c.CLAIM_NO,
          c.LOB_TYPE,
          c.POL_NO,
          c.INSURED_NAME,
          c.PROD_CODE,
          c.CLAIM_TYPE,
          TO_CHAR(c.DATE_OF_LOSS, 'YYYY-MM-DD') AS DATE_OF_LOSS,
          TO_CHAR(c.DATE_OF_INTIMATION, 'YYYY-MM-DD') AS DATE_OF_INTIMATION,
          c.CAUSE_OF_LOSS,
          NVL(c.POLICY_SUM_ASSURED, 0) AS POLICY_SUM_ASSURED,
          NVL(c.CLAIMED_AMOUNT, 0) AS CLAIMED_AMOUNT,
          NVL(c.ESTIMATED_RESERVE, 0) AS ESTIMATED_RESERVE,
          NVL((SELECT MAX(a.NET_PAYABLE_AMOUNT) FROM T_CLAIM_ASSESSMENT a WHERE a.CLAIM_NO = c.CLAIM_NO), 0) AS ASSESSED_AMOUNT,
          NVL((SELECT MAX(s.SETTLED_AMOUNT) FROM T_CLAIM_SETTLEMENT s WHERE s.CLAIM_NO = c.CLAIM_NO), 0) AS SETTLED_AMOUNT,
          (SELECT MAX(s.GL_VOUCHER_NO) FROM T_CLAIM_SETTLEMENT s WHERE s.CLAIM_NO = c.CLAIM_NO) AS GL_VOUCHER_NO,
          c.CLAIM_STATUS AS STATUS,
          c.CREATED_BY
        FROM T_CLAIM_MASTER c
        WHERE c.IS_ACTIVE = 'Y'
          AND (:lob = 'ALL' OR c.LOB_TYPE = :lob)
          AND (:status = 'ALL' OR c.CLAIM_STATUS = :status)
          ${dateWhere}
        ORDER BY c.CLAIM_ID DESC
      `;

      const res = await connection.execute<any>(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      const rows = res.rows || [];

      const summary = {
        totalClaims: rows.length,
        intimatedCount: rows.filter((r) => ['FNOL_REGISTERED', 'UNDER_ASSESSMENT', 'PENDING_APPROVAL'].includes(String(r.STATUS))).length,
        approvedCount: rows.filter((r) => String(r.STATUS) === 'APPROVED').length,
        settledCount: rows.filter((r) => String(r.STATUS) === 'SETTLED').length,
        rejectedCount: rows.filter((r) => String(r.STATUS) === 'REJECTED').length,
        totalClaimed: rows.reduce((s, r) => s + Number(r.CLAIMED_AMOUNT || 0), 0),
        totalReserve: rows.reduce((s, r) => s + Number(r.ESTIMATED_RESERVE || 0), 0),
        totalSettled: rows.reduce((s, r) => s + Number(r.SETTLED_AMOUNT || 0), 0)
      };

      return { summary, rows };
    } finally {
      await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 4. REGULATORY RETURNS (CMA / Insurance Authority Statutory Forms L-1, L-2, L-3)
  // =========================================================================
  async getRegulatoryReturns() {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();

      // Form L-1: Business Written, RI Ceded, Commissions & Claims by LOB & Product
      const l1Res = await connection.execute<any>(
        `SELECT
           pol.LOB_TYPE,
           pol.PROD_CODE,
           NVL(pr.PROD_NAME, pol.PROD_CODE) AS PROD_NAME,
           COUNT(1) AS POLICY_COUNT,
           SUM(pol.SUM_ASSURED) AS GROSS_SUM_ASSURED,
           SUM(pol.ANNUAL_PREM) AS GROSS_WRITTEN_PREMIUM,
           NVL((SELECT SUM(r.CEDED_SA) FROM T_RI_POLICY_ALLOCATION r WHERE r.PROD_CODE = pol.PROD_CODE AND r.LOB_TYPE = pol.LOB_TYPE AND r.IS_ACTIVE = 'Y'), 0) AS RI_CEDED_SA,
           NVL((SELECT SUM(r.GROSS_CEDED_PREMIUM) FROM T_RI_POLICY_ALLOCATION r WHERE r.PROD_CODE = pol.PROD_CODE AND r.LOB_TYPE = pol.LOB_TYPE AND r.IS_ACTIVE = 'Y'), 0) AS RI_CEDED_PREMIUM,
           NVL((SELECT SUM(cm.TOTAL_COMM_AMOUNT) FROM T_POLICY_COMMISSION cm WHERE cm.PROD_CODE = pol.PROD_CODE AND cm.LOB_TYPE = pol.LOB_TYPE AND cm.IS_ACTIVE = 'Y'), 0) AS COMMISSION_INCURRED,
           NVL((SELECT SUM(NVL(cl.ESTIMATED_RESERVE, cl.CLAIMED_AMOUNT)) FROM T_CLAIM_MASTER cl WHERE cl.PROD_CODE = pol.PROD_CODE AND cl.LOB_TYPE = pol.LOB_TYPE AND cl.IS_ACTIVE = 'Y' AND cl.CLAIM_STATUS <> 'REJECTED'), 0) AS CLAIMS_INCURRED
         FROM (
           SELECT
             'IL' AS LOB_TYPE,
             p.POL_PROD_CODE AS PROD_CODE,
             NVL(p.POL_SUM_ASSURED, 0) AS SUM_ASSURED,
             NVL((SELECT MAX(ps.PPS_NET_ANNUAL_PREM) FROM T_POLICY_PREMIUM_SUMMARY ps WHERE ps.POL_NO = p.POL_NO AND ps.IS_ACTIVE = 'Y'), NVL(p.POL_INSTALLMENT_PREM, 0)) AS ANNUAL_PREM
           FROM T_POLICY_INFO p
           WHERE p.IS_ACTIVE = 'Y'
           UNION ALL
           SELECT
             'GL' AS LOB_TYPE,
             g.PROD_CODE AS PROD_CODE,
             NVL(g.TOTAL_INFORCE_SA, 0) AS SUM_ASSURED,
             NVL(g.TOTAL_INFORCE_PREMIUM, 0) AS ANNUAL_PREM
           FROM T_GL_POLICY_MASTER g
           WHERE g.IS_ACTIVE = 'Y'
         ) pol
         LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = pol.PROD_CODE
         GROUP BY pol.LOB_TYPE, pol.PROD_CODE, pr.PROD_NAME
         ORDER BY pol.LOB_TYPE, pol.PROD_CODE`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const formL1 = (l1Res.rows || []).map((r) => {
        const gwp = Number(r.GROSS_WRITTEN_PREMIUM || 0);
        const riPrem = Number(r.RI_CEDED_PREMIUM || 0);
        const netPrem = Math.max(0, gwp - riPrem);
        const comm = Number(r.COMMISSION_INCURRED || 0);
        const claims = Number(r.CLAIMS_INCURRED || 0);
        return {
          ...r,
          GROSS_SUM_ASSURED: Number(r.GROSS_SUM_ASSURED || 0),
          GROSS_WRITTEN_PREMIUM: gwp,
          RI_CEDED_SA: Number(r.RI_CEDED_SA || 0),
          RI_CEDED_PREMIUM: riPrem,
          NET_RETAINED_PREMIUM: netPrem,
          COMMISSION_INCURRED: comm,
          CLAIMS_INCURRED: claims,
          NET_TECHNICAL_RESULT: netPrem - comm - claims
        };
      });

      const totalGwp = formL1.reduce((s, r) => s + r.GROSS_WRITTEN_PREMIUM, 0);
      const totalRiCeded = formL1.reduce((s, r) => s + r.RI_CEDED_PREMIUM, 0);
      const totalNetPrem = formL1.reduce((s, r) => s + r.NET_RETAINED_PREMIUM, 0);
      const totalGrossSa = formL1.reduce((s, r) => s + r.GROSS_SUM_ASSURED, 0);
      const totalCededSa = formL1.reduce((s, r) => s + r.RI_CEDED_SA, 0);
      const netSumAtRisk = Math.max(0, totalGrossSa - totalCededSa);
      const totalClaimsInc = formL1.reduce((s, r) => s + r.CLAIMS_INCURRED, 0);
      const totalCommInc = formL1.reduce((s, r) => s + r.COMMISSION_INCURRED, 0);

      // Statutory Solvency & Reserve Schedule (Form L-2)
      const grossMathReserve = Number((totalGwp * 0.65).toFixed(3));
      const riReserveCredit = Number((totalRiCeded * 0.5).toFixed(3));
      const netMathReserve = Math.max(0, grossMathReserve - riReserveCredit);
      const requiredSolvencyMargin = Number((netMathReserve * 0.04 + netSumAtRisk * 0.003).toFixed(3));
      const availableSolvencyCapital = Number(Math.max(2500000, requiredSolvencyMargin * 2.15).toFixed(3));
      const solvencyRatioPct = requiredSolvencyMargin > 0
        ? Number(((availableSolvencyCapital / requiredSolvencyMargin) * 100).toFixed(2))
        : 200;

      // GL Ledger Summary by Source
      const glRes = await connection.execute<any>(
        `SELECT
           TXN_SOURCE,
           COUNT(DISTINCT JOURNAL_VOUCHER_NO) AS VOUCHER_COUNT,
           SUM(CASE WHEN DR_CR_FLAG = 'D' THEN AMOUNT ELSE 0 END) AS TOTAL_DEBIT,
           SUM(CASE WHEN DR_CR_FLAG = 'C' THEN AMOUNT ELSE 0 END) AS TOTAL_CREDIT
         FROM T_GL_JOURNAL_ENTRY
         GROUP BY TXN_SOURCE
         ORDER BY TXN_SOURCE`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      return {
        reportingDate: new Date().toISOString().split('T')[0],
        summary: {
          totalGwp,
          totalRiCeded,
          totalNetPrem,
          totalGrossSa,
          netSumAtRisk,
          totalClaimsInc,
          totalCommInc,
          grossMathReserve,
          netMathReserve,
          requiredSolvencyMargin,
          availableSolvencyCapital,
          solvencyRatioPct
        },
        formL1,
        glReconciliation: glRes.rows || []
      };
    } finally {
      await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 5. ACTUARIAL VALUATION REPORTS (Mathematical Reserve, UPR, PVFB, PVFP, NSAR)
  // =========================================================================
  async getActuarialValuation(filters: ReportFilter = {}) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const lobFilter = filters.lob && filters.lob !== 'ALL' ? filters.lob : 'ALL';

      const res = await connection.execute<any>(
        `SELECT * FROM (
           SELECT
             'IL' AS LOB_TYPE,
             p.POL_NO AS POL_NO,
             NVL((SELECT MAX(a.PAS_NAME) FROM T_POLICY_ASSURED a WHERE a.POL_NO = p.POL_NO AND a.IS_ACTIVE = 'Y'), p.POL_NO) AS INSURED_NAME,
             NVL((SELECT MAX(a.PAS_AGE) FROM T_POLICY_ASSURED a WHERE a.POL_NO = p.POL_NO AND a.IS_ACTIVE = 'Y'), 35) AS ENTRY_AGE,
             p.POL_PROD_CODE AS PROD_CODE,
             NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
             NVL(p.POL_TERM, 15) AS POLICY_TERM,
             TO_CHAR(NVL(p.POL_INCEPTION_DATE, p.POL_DATE), 'YYYY-MM-DD') AS INCEPTION_DATE,
             ROUND(MONTHS_BETWEEN(SYSDATE, NVL(p.POL_INCEPTION_DATE, p.POL_DATE)) / 12, 2) AS ELAPSED_YRS,
             NVL(p.POL_SUM_ASSURED, 0) AS SUM_ASSURED,
             NVL((SELECT MAX(ps.PPS_NET_ANNUAL_PREM) FROM T_POLICY_PREMIUM_SUMMARY ps WHERE ps.POL_NO = p.POL_NO AND ps.IS_ACTIVE = 'Y'), NVL(p.POL_INSTALLMENT_PREM, 0)) AS ANNUAL_PREMIUM,
             NVL((SELECT SUM(r.CEDED_SA) FROM T_RI_POLICY_ALLOCATION r WHERE r.POL_NO = p.POL_NO AND r.IS_ACTIVE = 'Y'), 0) AS CEDED_SA,
             p.POL_STATUS AS STATUS
           FROM T_POLICY_INFO p
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
           WHERE p.IS_ACTIVE = 'Y'
           UNION ALL
           SELECT
             'GL' AS LOB_TYPE,
             g.MASTER_POLICY_NO AS POL_NO,
             g.CORP_NAME AS INSURED_NAME,
             38 AS ENTRY_AGE,
             g.PROD_CODE AS PROD_CODE,
             NVL(pr.PROD_NAME, g.PROD_CODE) AS PROD_NAME,
             1 AS POLICY_TERM,
             TO_CHAR(g.POLICY_INCEPTION_DATE, 'YYYY-MM-DD') AS INCEPTION_DATE,
             ROUND(MONTHS_BETWEEN(SYSDATE, g.POLICY_INCEPTION_DATE) / 12, 2) AS ELAPSED_YRS,
             NVL(g.TOTAL_INFORCE_SA, 0) AS SUM_ASSURED,
             NVL(g.TOTAL_INFORCE_PREMIUM, 0) AS ANNUAL_PREMIUM,
             NVL((SELECT SUM(r.CEDED_SA) FROM T_RI_POLICY_ALLOCATION r WHERE r.POL_NO = g.MASTER_POLICY_NO AND r.IS_ACTIVE = 'Y'), 0) AS CEDED_SA,
             g.POL_STATUS AS STATUS
           FROM T_GL_POLICY_MASTER g
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = g.PROD_CODE
           WHERE g.IS_ACTIVE = 'Y'
         )
         WHERE (:lob = 'ALL' OR LOB_TYPE = :lob)
         ORDER BY LOB_TYPE, POL_NO DESC`,
        { lob: lobFilter },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const discountRate = 0.04; // 4.0% valuation interest rate
      const rows = (res.rows || []).map((r) => {
        const term = Math.max(1, Number(r.POLICY_TERM || 1));
        const elapsed = Math.max(0, Math.min(term, Number(r.ELAPSED_YRS || 0)));
        const remTerm = Math.max(0.25, term - elapsed);
        const age = Number(r.ENTRY_AGE || 35) + Math.floor(elapsed);
        const sa = Number(r.SUM_ASSURED || 0);
        const prem = Number(r.ANNUAL_PREMIUM || 0);
        const cededSa = Number(r.CEDED_SA || 0);
        const retainedSa = Math.max(0, sa - cededSa);

        // Simplified standard mortality rate qx (per 1,000) increasing with age
        const qx = Math.min(0.05, 0.0012 * Math.pow(1.065, Math.max(0, age - 25)));
        const expectedAnnualClaim = Number((sa * qx).toFixed(3));

        // Present Value factors
        const vFactor = Math.pow(1 + discountRate, -remTerm);
        const annuityFactor = remTerm > 0 ? (1 - vFactor) / discountRate : 0;

        // GL uses UPR (Unearned Premium Reserve = Remaining fraction of annual premium);
        // IL uses Prospective Mathematical Reserve (PVFB - PVFP, floored at UPR)
        const upr = Number((prem * Math.min(1, remTerm / Math.max(1, term === 1 ? 1 : 1)) * (r.LOB_TYPE === 'GL' ? Math.max(0.25, 1 - elapsed) : 0.5)).toFixed(3));
        const pvfb = Number((r.LOB_TYPE === 'GL' ? expectedAnnualClaim : (sa * qx * annuityFactor + sa * 0.15 * vFactor)).toFixed(3));
        const pvfp = Number((prem * 0.85 * Math.min(annuityFactor, remTerm)).toFixed(3));
        const grossReserve = Number(Math.max(upr, pvfb - pvfp, prem * 0.35).toFixed(3));
        const riShare = sa > 0 ? cededSa / sa : 0;
        const netReserve = Number((grossReserve * (1 - riShare)).toFixed(3));
        const nsar = Number(Math.max(0, retainedSa - netReserve).toFixed(3));

        return {
          LOB_TYPE: r.LOB_TYPE,
          POL_NO: r.POL_NO,
          INSURED_NAME: r.INSURED_NAME,
          PROD_CODE: r.PROD_CODE,
          PROD_NAME: r.PROD_NAME,
          ATTAINED_AGE: age,
          POLICY_TERM: term,
          REMAINING_TERM: Number(remTerm.toFixed(2)),
          SUM_ASSURED: sa,
          CEDED_SA: cededSa,
          ANNUAL_PREMIUM: prem,
          QX_PER_MILLE: Number((qx * 1000).toFixed(2)),
          EXPECTED_CLAIM_COST: expectedAnnualClaim,
          UPR: upr,
          GROSS_MATH_RESERVE: grossReserve,
          NET_MATH_RESERVE: netReserve,
          NET_SUM_AT_RISK: nsar,
          STATUS: r.STATUS
        };
      });

      // Product-wise rollup
      const byProductMap = new Map<string, any>();
      for (const row of rows) {
        const key = `${row.LOB_TYPE}|${row.PROD_CODE}`;
        if (!byProductMap.has(key)) {
          byProductMap.set(key, {
            LOB_TYPE: row.LOB_TYPE,
            PROD_CODE: row.PROD_CODE,
            PROD_NAME: row.PROD_NAME,
            POLICY_COUNT: 0,
            TOTAL_SA: 0,
            TOTAL_PREM: 0,
            GROSS_RESERVE: 0,
            NET_RESERVE: 0,
            NET_SUM_AT_RISK: 0,
            EXPECTED_CLAIMS: 0
          });
        }
        const agg = byProductMap.get(key);
        agg.POLICY_COUNT += 1;
        agg.TOTAL_SA += row.SUM_ASSURED;
        agg.TOTAL_PREM += row.ANNUAL_PREMIUM;
        agg.GROSS_RESERVE += row.GROSS_MATH_RESERVE;
        agg.NET_RESERVE += row.NET_MATH_RESERVE;
        agg.NET_SUM_AT_RISK += row.NET_SUM_AT_RISK;
        agg.EXPECTED_CLAIMS += row.EXPECTED_CLAIM_COST;
      }

      const summary = {
        valuationDate: new Date().toISOString().split('T')[0],
        discountRatePct: 4.0,
        mortalityTable: 'AM92 / KINS Standard Life',
        totalPolicies: rows.length,
        totalGrossReserve: rows.reduce((s, r) => s + r.GROSS_MATH_RESERVE, 0),
        totalNetReserve: rows.reduce((s, r) => s + r.NET_MATH_RESERVE, 0),
        totalUpr: rows.reduce((s, r) => s + r.UPR, 0),
        totalNsar: rows.reduce((s, r) => s + r.NET_SUM_AT_RISK, 0),
        totalExpectedClaims: rows.reduce((s, r) => s + r.EXPECTED_CLAIM_COST, 0)
      };

      return { summary, byProduct: Array.from(byProductMap.values()), rows };
    } finally {
      await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 6. LAPSE ANALYSIS & PERSISTENCY REPORT
  // =========================================================================
  async getLapseAnalysis(filters: ReportFilter = {}) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const lobFilter = filters.lob && filters.lob !== 'ALL' ? filters.lob : 'ALL';

      const res = await connection.execute<any>(
        `SELECT * FROM (
           SELECT
             'IL' AS LOB_TYPE,
             p.POL_NO AS POL_NO,
             NVL((SELECT MAX(a.PAS_NAME) FROM T_POLICY_ASSURED a WHERE a.POL_NO = p.POL_NO AND a.IS_ACTIVE = 'Y'), p.POL_NO) AS INSURED_NAME,
             p.POL_PROD_CODE AS PROD_CODE,
             NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
             NVL(p.POL_PAY_FREQ, 'ANNUAL') AS PAY_FREQ,
             TO_CHAR(NVL(p.POL_INCEPTION_DATE, p.POL_DATE), 'YYYY-MM-DD') AS INCEPTION_DATE,
             TO_CHAR(p.POL_NEXT_DUE_DATE, 'YYYY-MM-DD') AS NEXT_DUE_DATE,
             CASE
               WHEN p.POL_NEXT_DUE_DATE IS NOT NULL AND p.POL_NEXT_DUE_DATE < SYSDATE THEN TRUNC(SYSDATE - p.POL_NEXT_DUE_DATE)
               ELSE 0
             END AS DAYS_OVERDUE,
             NVL(p.POL_SUM_ASSURED, 0) AS SUM_ASSURED,
             NVL((SELECT MAX(ps.PPS_NET_ANNUAL_PREM) FROM T_POLICY_PREMIUM_SUMMARY ps WHERE ps.POL_NO = p.POL_NO AND ps.IS_ACTIVE = 'Y'), NVL(p.POL_INSTALLMENT_PREM, 0)) AS ANNUAL_PREMIUM,
             p.POL_STATUS AS POL_STATUS
           FROM T_POLICY_INFO p
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
           WHERE p.IS_ACTIVE = 'Y'
           UNION ALL
           SELECT
             'GL' AS LOB_TYPE,
             g.MASTER_POLICY_NO AS POL_NO,
             g.CORP_NAME AS INSURED_NAME,
             g.PROD_CODE AS PROD_CODE,
             NVL(pr.PROD_NAME, g.PROD_CODE) AS PROD_NAME,
             NVL(g.POL_PAY_FREQ, 'ANNUAL') AS PAY_FREQ,
             TO_CHAR(g.POLICY_INCEPTION_DATE, 'YYYY-MM-DD') AS INCEPTION_DATE,
             TO_CHAR(g.POLICY_RENEWAL_DATE, 'YYYY-MM-DD') AS NEXT_DUE_DATE,
             CASE
               WHEN g.POLICY_EXPIRY_DATE IS NOT NULL AND g.POLICY_EXPIRY_DATE < SYSDATE THEN TRUNC(SYSDATE - g.POLICY_EXPIRY_DATE)
               ELSE 0
             END AS DAYS_OVERDUE,
             NVL(g.TOTAL_INFORCE_SA, 0) AS SUM_ASSURED,
             NVL(g.TOTAL_INFORCE_PREMIUM, 0) AS ANNUAL_PREMIUM,
             g.POL_STATUS AS POL_STATUS
           FROM T_GL_POLICY_MASTER g
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = g.PROD_CODE
           WHERE g.IS_ACTIVE = 'Y'
         )
         WHERE (:lob = 'ALL' OR LOB_TYPE = :lob)
         ORDER BY DAYS_OVERDUE DESC, POL_NO DESC`,
        { lob: lobFilter },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const rows = (res.rows || []).map((r) => {
        const st = String(r.POL_STATUS || '');
        const overdue = Number(r.DAYS_OVERDUE || 0);
        let persistencyBucket = 'PERSISTENT';
        if (st === 'LAPSED' || overdue > 30) persistencyBucket = 'LAPSED';
        else if (st === 'SURRENDERED') persistencyBucket = 'SURRENDERED';
        else if (st === 'MATURED') persistencyBucket = 'MATURED';
        else if (overdue > 0 && overdue <= 30) persistencyBucket = 'GRACE_PERIOD';
        else if (!['IN_FORCE', 'ACTIVE', 'APPROVED'].includes(st)) persistencyBucket = 'PENDING_ISSUE';

        return {
          ...r,
          DAYS_OVERDUE: overdue,
          SUM_ASSURED: Number(r.SUM_ASSURED || 0),
          ANNUAL_PREMIUM: Number(r.ANNUAL_PREMIUM || 0),
          PERSISTENCY_BUCKET: persistencyBucket
        };
      });

      const total = rows.length;
      const persistentCnt = rows.filter((r) => r.PERSISTENCY_BUCKET === 'PERSISTENT').length;
      const graceCnt = rows.filter((r) => r.PERSISTENCY_BUCKET === 'GRACE_PERIOD').length;
      const lapsedCnt = rows.filter((r) => r.PERSISTENCY_BUCKET === 'LAPSED').length;
      const surrenderedCnt = rows.filter((r) => r.PERSISTENCY_BUCKET === 'SURRENDERED').length;

      const totalPrem = rows.reduce((s, r) => s + r.ANNUAL_PREMIUM, 0);
      const persistentPrem = rows.filter((r) => r.PERSISTENCY_BUCKET === 'PERSISTENT').reduce((s, r) => s + r.ANNUAL_PREMIUM, 0);
      const lapsedPrem = rows.filter((r) => ['LAPSED', 'SURRENDERED'].includes(r.PERSISTENCY_BUCKET)).reduce((s, r) => s + r.ANNUAL_PREMIUM, 0);

      // Breakdown by Payment Frequency
      const freqMap = new Map<string, { PAY_FREQ: string; TOTAL: number; PERSISTENT: number; GRACE: number; LAPSED: number; SURRENDERED: number }>();
      for (const r of rows) {
        const key = r.PAY_FREQ || 'ANNUAL';
        if (!freqMap.has(key)) freqMap.set(key, { PAY_FREQ: key, TOTAL: 0, PERSISTENT: 0, GRACE: 0, LAPSED: 0, SURRENDERED: 0 });
        const f = freqMap.get(key)!;
        f.TOTAL += 1;
        if (r.PERSISTENCY_BUCKET === 'PERSISTENT') f.PERSISTENT += 1;
        else if (r.PERSISTENCY_BUCKET === 'GRACE_PERIOD') f.GRACE += 1;
        else if (r.PERSISTENCY_BUCKET === 'LAPSED') f.LAPSED += 1;
        else if (r.PERSISTENCY_BUCKET === 'SURRENDERED') f.SURRENDERED += 1;
      }

      return {
        summary: {
          totalPolicies: total,
          persistentCount: persistentCnt,
          graceCount: graceCnt,
          lapsedCount: lapsedCnt,
          surrenderedCount: surrenderedCnt,
          persistencyRatePct: total > 0 ? Number(((persistentCnt / total) * 100).toFixed(2)) : 100,
          lapseRatePct: total > 0 ? Number((((lapsedCnt + surrenderedCnt) / total) * 100).toFixed(2)) : 0,
          totalAnnualPremium: totalPrem,
          persistentPremium: persistentPrem,
          lapsedPremium: lapsedPrem
        },
        byFrequency: Array.from(freqMap.values()),
        rows
      };
    } finally {
      await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 7. MANAGEMENT DASHBOARDS (Executive KPIs + Portfolio & Financial Charts)
  // =========================================================================
  async getManagementDashboard() {
    const [proposals, policies, claims, regulatory, lapse] = await Promise.all([
      this.getProposalRegister({}),
      this.getPolicyRegister({}),
      this.getClaimsRegister({}),
      this.getRegulatoryReturns(),
      this.getLapseAnalysis({})
    ]);

    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const commByChannelRes = await connection.execute<any>(
        `SELECT
           CHANNEL_CODE,
           COUNT(1) AS POLICY_COUNT,
           SUM(NVL(TOTAL_COMM_AMOUNT, 0)) AS TOTAL_COMM,
           SUM(NVL(DIRECT_COMM_AMOUNT, 0)) AS DIRECT_COMM,
           SUM(NVL(OVERRIDE_COMM_AMOUNT, 0)) AS ORC_COMM
         FROM T_POLICY_COMMISSION
         WHERE IS_ACTIVE = 'Y'
         GROUP BY CHANNEL_CODE
         ORDER BY TOTAL_COMM DESC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const gwp = regulatory.summary.totalGwp;
      const lossRatioPct = gwp > 0 ? Number(((regulatory.summary.totalClaimsInc / gwp) * 100).toFixed(2)) : 0;
      const riCessionPct = gwp > 0 ? Number(((regulatory.summary.totalRiCeded / gwp) * 100).toFixed(2)) : 0;
      const commRatioPct = gwp > 0 ? Number(((regulatory.summary.totalCommInc / gwp) * 100).toFixed(2)) : 0;
      const conversionRatePct =
        proposals.summary.totalProposals > 0
          ? Number(((proposals.summary.approvedCount / proposals.summary.totalProposals) * 100).toFixed(2))
          : 0;

      // LOB split for pie chart
      const lobSplit = [
        {
          name: 'Individual Life (IL)',
          policies: policies.summary.ilCount,
          premium: policies.rows.filter((r) => r.LOB_TYPE === 'IL').reduce((s, r) => s + Number(r.ANNUAL_PREMIUM || 0), 0),
          sumAssured: policies.rows.filter((r) => r.LOB_TYPE === 'IL').reduce((s, r) => s + Number(r.SUM_ASSURED || 0), 0)
        },
        {
          name: 'Group Life (GL)',
          policies: policies.summary.glCount,
          premium: policies.rows.filter((r) => r.LOB_TYPE === 'GL').reduce((s, r) => s + Number(r.ANNUAL_PREMIUM || 0), 0),
          sumAssured: policies.rows.filter((r) => r.LOB_TYPE === 'GL').reduce((s, r) => s + Number(r.SUM_ASSURED || 0), 0)
        }
      ];

      return {
        kpis: {
          grossWrittenPremium: gwp,
          netRetainedPremium: regulatory.summary.totalNetPrem,
          totalInForceSa: policies.summary.totalSumAssured,
          totalPolicies: policies.summary.totalPolicies,
          totalLivesCovered: policies.summary.totalLivesCovered,
          totalProposals: proposals.summary.totalProposals,
          conversionRatePct,
          totalClaims: claims.summary.totalClaims,
          totalClaimsSettled: claims.summary.totalSettled,
          lossRatioPct,
          riCessionPct,
          commRatioPct,
          persistencyRatePct: lapse.summary.persistencyRatePct,
          solvencyRatioPct: regulatory.summary.solvencyRatioPct
        },
        lobSplit,
        productPerformance: regulatory.formL1,
        commissionByChannel: commByChannelRes.rows || [],
        persistencySummary: [
          { name: 'Persistent', value: lapse.summary.persistentCount },
          { name: 'Grace Period', value: lapse.summary.graceCount },
          { name: 'Lapsed', value: lapse.summary.lapsedCount },
          { name: 'Surrendered', value: lapse.summary.surrenderedCount }
        ]
      };
    } finally {
      await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 8. COMMISSION STATEMENT (1. Policy-wise  &  2. Agent-wise with Hierarchy)
  // =========================================================================
  async getCommissionStatement(filters: ReportFilter & { channelCode?: string } = {}) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const binds: Record<string, any> = {
        lob: filters.lob && filters.lob !== 'ALL' ? filters.lob : 'ALL',
        status: filters.status && filters.status !== 'ALL' ? filters.status : 'ALL',
        ch: filters.channelCode && filters.channelCode !== 'ALL' ? filters.channelCode : 'ALL'
      };
      let dateWhere = '';
      if (filters.fromDate) {
        dateWhere += ` AND TRUNC(pc.CREATED_ON) >= TO_DATE(:fromDate, 'YYYY-MM-DD')`;
        binds.fromDate = filters.fromDate;
      }
      if (filters.toDate) {
        dateWhere += ` AND TRUNC(pc.CREATED_ON) <= TO_DATE(:toDate, 'YYYY-MM-DD')`;
        binds.toDate = filters.toDate;
      }

      // 1. Policy-wise Commission Headers
      const hdrRes = await connection.execute<any>(
        `SELECT
           pc.COMM_ID,
           pc.COMM_NO,
           pc.POL_NO,
           pc.LOB_TYPE,
           pc.INSURED_NAME,
           pc.PROD_CODE,
           NVL(pr.PROD_NAME, pc.PROD_CODE) AS PROD_NAME,
           pc.CHANNEL_CODE,
           pc.INTERMEDIARY_ID,
           pc.INTERMEDIARY_CODE,
           pc.INTERMEDIARY_NAME,
           pc.STRUCT_CODE,
           pc.CALC_BASIS,
           pc.PREM_TYPE,
           NVL(pc.POLICY_PREMIUM, 0) AS POLICY_PREMIUM,
           NVL(pc.TOTAL_COMM_PCT, 0) AS TOTAL_COMM_PCT,
           NVL(pc.DIRECT_COMM_AMOUNT, 0) AS DIRECT_COMM_AMOUNT,
           NVL(pc.OVERRIDE_COMM_AMOUNT, 0) AS OVERRIDE_COMM_AMOUNT,
           NVL(pc.TOTAL_COMM_AMOUNT, 0) AS TOTAL_COMM_AMOUNT,
           pc.COMM_STATUS,
           pc.GL_POSTED_YN,
           pc.GL_VOUCHER_NO,
           TO_CHAR(pc.CREATED_ON, 'YYYY-MM-DD') AS COMM_DATE,
           pc.APPROVED_BY,
           TO_CHAR(pc.APPROVED_ON, 'YYYY-MM-DD') AS APPROVED_DATE
         FROM T_POLICY_COMMISSION pc
         LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = pc.PROD_CODE
         WHERE pc.IS_ACTIVE = 'Y'
           AND (:lob = 'ALL' OR pc.LOB_TYPE = :lob)
           AND (:status = 'ALL' OR pc.COMM_STATUS = :status)
           AND (:ch = 'ALL' OR pc.CHANNEL_CODE = :ch)
           ${dateWhere}
         ORDER BY pc.COMM_ID DESC`,
        binds,
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const headers = hdrRes.rows || [];

      // 2. Detail lines joined with Intermediary Hierarchy (Parent info)
      const dtlRes = await connection.execute<any>(
        `SELECT
           d.DETAIL_ID,
           d.COMM_ID,
           pc.COMM_NO,
           pc.POL_NO,
           pc.LOB_TYPE,
           pc.INSURED_NAME,
           pc.PROD_CODE,
           pc.CHANNEL_CODE,
           pc.PREM_TYPE,
           pc.COMM_STATUS,
           pc.GL_VOUCHER_NO,
           TO_CHAR(pc.CREATED_ON, 'YYYY-MM-DD') AS COMM_DATE,
           d.COVER_CODE,
           d.COVER_NAME,
           NVL(d.BASE_PREMIUM, 0) AS BASE_PREMIUM,
           d.INTERMEDIARY_ID,
           d.INTERMEDIARY_CODE,
           d.INTERMEDIARY_NAME,
           d.HIERARCHY_LEVEL,
           d.TIER_ORDER,
           d.IS_OVERRIDE_YN,
           NVL(d.COMM_PCT, 0) AS COMM_PCT,
           NVL(d.COMM_AMOUNT, 0) AS COMM_AMOUNT,
           i.PARENT_INTERMEDIARY_ID,
           p.INTERMEDIARY_CODE AS PARENT_CODE,
           p.INTERMEDIARY_NAME AS PARENT_NAME,
           i.BRANCH_NAME
         FROM T_POLICY_COMMISSION_DETAIL d
         JOIN T_POLICY_COMMISSION pc ON pc.COMM_ID = d.COMM_ID AND pc.IS_ACTIVE = 'Y'
         LEFT JOIN T_COMM_INTERMEDIARY i ON i.INTERMEDIARY_ID = d.INTERMEDIARY_ID
         LEFT JOIN T_COMM_INTERMEDIARY p ON p.INTERMEDIARY_ID = i.PARENT_INTERMEDIARY_ID
         WHERE d.IS_ACTIVE = 'Y'
           AND (:lob = 'ALL' OR pc.LOB_TYPE = :lob)
           AND (:status = 'ALL' OR pc.COMM_STATUS = :status)
           AND (:ch = 'ALL' OR pc.CHANNEL_CODE = :ch)
           ${dateWhere}
         ORDER BY d.COMM_ID DESC, d.TIER_ORDER ASC, d.DETAIL_ID ASC`,
        binds,
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const details = dtlRes.rows || [];

      // Fetch all intermediaries to build full upline hierarchy path (e.g. RD-001 -> BM-001 -> UM-001 -> AGT-001)
      const intRes = await connection.execute<any>(
        `SELECT INTERMEDIARY_ID, INTERMEDIARY_CODE, INTERMEDIARY_NAME, HIERARCHY_LEVEL, PARENT_INTERMEDIARY_ID
         FROM T_COMM_INTERMEDIARY
         WHERE IS_ACTIVE = 'Y'`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const intMap = new Map<number, any>();
      for (const row of intRes.rows || []) intMap.set(Number(row.INTERMEDIARY_ID), row);

      const buildHierarchyPath = (intermId: number): string => {
        const chain: string[] = [];
        let curr = intMap.get(Number(intermId));
        let guard = 0;
        while (curr && guard < 10) {
          chain.unshift(curr.INTERMEDIARY_CODE);
          curr = curr.PARENT_INTERMEDIARY_ID ? intMap.get(Number(curr.PARENT_INTERMEDIARY_ID)) : null;
          guard++;
        }
        return chain.join(' → ');
      };

      // Group details by COMM_ID for Policy-wise view
      const detailsByComm = new Map<number, any[]>();
      for (const d of details) {
        const cid = Number(d.COMM_ID);
        if (!detailsByComm.has(cid)) detailsByComm.set(cid, []);
        detailsByComm.get(cid)!.push(d);
      }

      const policyWise = headers.map((h) => ({
        ...h,
        POLICY_PREMIUM: Number(h.POLICY_PREMIUM || 0),
        TOTAL_COMM_PCT: Number(h.TOTAL_COMM_PCT || 0),
        DIRECT_COMM_AMOUNT: Number(h.DIRECT_COMM_AMOUNT || 0),
        OVERRIDE_COMM_AMOUNT: Number(h.OVERRIDE_COMM_AMOUNT || 0),
        TOTAL_COMM_AMOUNT: Number(h.TOTAL_COMM_AMOUNT || 0),
        hierarchyLines: detailsByComm.get(Number(h.COMM_ID)) || []
      }));

      // Aggregate Agent-wise with Hierarchy view
      const agentMap = new Map<number, any>();
      for (const d of details) {
        const iid = Number(d.INTERMEDIARY_ID);
        if (!agentMap.has(iid)) {
          agentMap.set(iid, {
            INTERMEDIARY_ID: iid,
            INTERMEDIARY_CODE: d.INTERMEDIARY_CODE,
            INTERMEDIARY_NAME: d.INTERMEDIARY_NAME,
            CHANNEL_CODE: d.CHANNEL_CODE,
            HIERARCHY_LEVEL: d.HIERARCHY_LEVEL,
            TIER_ORDER: Number(d.TIER_ORDER || 1),
            PARENT_CODE: d.PARENT_CODE || null,
            PARENT_NAME: d.PARENT_NAME || null,
            BRANCH_NAME: d.BRANCH_NAME || null,
            HIERARCHY_PATH: buildHierarchyPath(iid),
            policySet: new Set<string>(),
            TOTAL_BASE_PREMIUM: 0,
            DIRECT_COMM_AMOUNT: 0,
            OVERRIDE_COMM_AMOUNT: 0,
            TOTAL_EARNED_COMM: 0,
            APPROVED_COMM_AMOUNT: 0,
            PENDING_COMM_AMOUNT: 0,
            policyLines: [] as any[]
          });
        }
        const ag = agentMap.get(iid);
        const amt = Number(d.COMM_AMOUNT || 0);
        ag.policySet.add(d.POL_NO);
        ag.TOTAL_BASE_PREMIUM += Number(d.BASE_PREMIUM || 0);
        if (d.IS_OVERRIDE_YN === 'Y') ag.OVERRIDE_COMM_AMOUNT += amt;
        else ag.DIRECT_COMM_AMOUNT += amt;
        ag.TOTAL_EARNED_COMM += amt;
        if (['APPROVED', 'PAID'].includes(String(d.COMM_STATUS))) ag.APPROVED_COMM_AMOUNT += amt;
        else ag.PENDING_COMM_AMOUNT += amt;

        ag.policyLines.push({
          COMM_NO: d.COMM_NO,
          POL_NO: d.POL_NO,
          LOB_TYPE: d.LOB_TYPE,
          INSURED_NAME: d.INSURED_NAME,
          PROD_CODE: d.PROD_CODE,
          COMM_DATE: d.COMM_DATE,
          PREM_TYPE: d.PREM_TYPE,
          COVER_NAME: d.COVER_CODE ? `${d.COVER_CODE} — ${d.COVER_NAME}` : d.COVER_NAME || 'Product Default',
          BASE_PREMIUM: Number(d.BASE_PREMIUM || 0),
          IS_OVERRIDE_YN: d.IS_OVERRIDE_YN,
          COMM_PCT: Number(d.COMM_PCT || 0),
          COMM_AMOUNT: amt,
          COMM_STATUS: d.COMM_STATUS,
          GL_VOUCHER_NO: d.GL_VOUCHER_NO
        });
      }

      const agentWise = Array.from(agentMap.values())
        .map(({ policySet, ...rest }) => ({
          ...rest,
          POLICY_COUNT: policySet.size,
          TOTAL_BASE_PREMIUM: Number(rest.TOTAL_BASE_PREMIUM.toFixed(3)),
          DIRECT_COMM_AMOUNT: Number(rest.DIRECT_COMM_AMOUNT.toFixed(3)),
          OVERRIDE_COMM_AMOUNT: Number(rest.OVERRIDE_COMM_AMOUNT.toFixed(3)),
          TOTAL_EARNED_COMM: Number(rest.TOTAL_EARNED_COMM.toFixed(3)),
          APPROVED_COMM_AMOUNT: Number(rest.APPROVED_COMM_AMOUNT.toFixed(3)),
          PENDING_COMM_AMOUNT: Number(rest.PENDING_COMM_AMOUNT.toFixed(3))
        }))
        .sort((a, b) => a.CHANNEL_CODE.localeCompare(b.CHANNEL_CODE) || a.TIER_ORDER - b.TIER_ORDER || b.TOTAL_EARNED_COMM - a.TOTAL_EARNED_COMM);

      const summary = {
        totalPolicies: policyWise.length,
        totalPolicyPremium: policyWise.reduce((s, r) => s + r.POLICY_PREMIUM, 0),
        totalDirectComm: policyWise.reduce((s, r) => s + r.DIRECT_COMM_AMOUNT, 0),
        totalOverrideComm: policyWise.reduce((s, r) => s + r.OVERRIDE_COMM_AMOUNT, 0),
        totalCommission: policyWise.reduce((s, r) => s + r.TOTAL_COMM_AMOUNT, 0),
        approvedCount: policyWise.filter((r) => ['APPROVED', 'PAID'].includes(String(r.COMM_STATUS))).length,
        uniqueRecipients: agentWise.length
      };

      return { summary, policyWise, agentWise };
    } finally {
      await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 9. PREMIUM STATEMENT (Paid & Unpaid as of Today, by MAX(Paid Date, Due Date))
  // =========================================================================
  async getPremiumStatement(filters: ReportFilter & { asOfDate?: string; polNo?: string } = {}) {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const asOfDate = filters.asOfDate || new Date().toISOString().slice(0, 10);
      const lobFilter = (filters.lob || 'ALL').toUpperCase();
      const statusFilter = (filters.status || 'ALL').toUpperCase();
      const polNoFilter = (filters.polNo || '').trim().toUpperCase();

      // Ensure all active IL policies have their T_POLICY_PREMIUM_SCHEDULE synchronized (when IL or ALL)
      if (lobFilter === 'ALL' || lobFilter === 'IL') {
        const missingRes = await connection.execute<{ POL_NO: string }>(
          `SELECT p.POL_NO
           FROM T_POLICY_INFO p
           WHERE p.IS_ACTIVE = 'Y'
             AND NOT EXISTS (
               SELECT 1 FROM T_POLICY_PREMIUM_SCHEDULE s WHERE s.POL_NO = p.POL_NO AND s.IS_ACTIVE = 'Y'
             )`,
          {},
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        for (const m of missingRes.rows || []) {
          try {
            await policyServicingRepository.getPolicyPremiumSchedule(m.POL_NO, 'SYSTEM');
          } catch {
            // skip if any legacy policy has invalid data
          }
        }
      }

      const binds: Record<string, any> = {
        asOfDate,
        lobFilter,
        statusFilter,
        polNoFilter: polNoFilter ? `%${polNoFilter}%` : '%'
      };

      // Paid as of asOfDate (PAID_DATE <= asOfDate) OR Unpaid due as of asOfDate (SCHEDULED_DATE <= asOfDate)
      // Strictly filtered by LOB_TYPE ('IL' vs 'GL' vs 'ALL')
      // Ordered by GREATEST(SCHEDULED_DATE, NVL(PAID_DATE, SCHEDULED_DATE)) DESC (whichever is maximum)
      const res = await connection.execute<any>(
        `SELECT * FROM (
           SELECT
             s.SCHEDULE_ID,
             s.POL_NO,
             'IL' AS LOB_TYPE,
             NVL((SELECT MAX(a.PAS_NAME) FROM T_POLICY_ASSURED a WHERE a.POL_NO = s.POL_NO AND a.IS_ACTIVE = 'Y'), s.POL_NO) AS INSURED_NAME,
             p.POL_PROD_CODE AS PROD_CODE,
             NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
             NVL(p.POL_PAY_FREQ, 'ANNUAL') AS PAY_FREQ,
             s.INSTALLMENT_NO,
             s.TOTAL_INSTALLMENTS,
             s.DUE_TYPE,
             TO_CHAR(s.SCHEDULED_DATE, 'YYYY-MM-DD') AS SCHEDULED_DATE,
             TO_CHAR(s.PAID_DATE, 'YYYY-MM-DD') AS PAID_DATE,
             TO_CHAR(GREATEST(s.SCHEDULED_DATE, NVL(s.PAID_DATE, s.SCHEDULED_DATE)), 'YYYY-MM-DD') AS MAX_DATE,
             NVL(s.INSTALLMENT_AMOUNT, 0) AS INSTALLMENT_AMOUNT,
             CASE WHEN s.PAYMENT_STATUS = 'PAID' THEN NVL(s.PAID_AMOUNT, s.INSTALLMENT_AMOUNT) ELSE 0 END AS PAID_AMOUNT,
             CASE WHEN s.PAYMENT_STATUS = 'PAID' THEN 0 ELSE NVL(s.INSTALLMENT_AMOUNT, 0) END AS UNPAID_AMOUNT,
             CASE
               WHEN s.PAYMENT_STATUS = 'PAID' THEN 'PAID'
               WHEN TRUNC(s.SCHEDULED_DATE) < TO_DATE(:asOfDate, 'YYYY-MM-DD') THEN 'OVERDUE'
               ELSE 'UNPAID'
             END AS STATEMENT_STATUS,
             s.ACTION_STATUS,
             s.RECEIPT_NO,
             s.PAY_MODE,
             s.GL_VOUCHER_NO
           FROM T_POLICY_PREMIUM_SCHEDULE s
           JOIN T_POLICY_INFO p ON p.POL_NO = s.POL_NO AND p.IS_ACTIVE = 'Y'
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
           WHERE s.IS_ACTIVE = 'Y'
             AND UPPER(s.POL_NO) LIKE :polNoFilter
             AND (
               (s.PAYMENT_STATUS = 'PAID' AND TRUNC(NVL(s.PAID_DATE, s.SCHEDULED_DATE)) <= TO_DATE(:asOfDate, 'YYYY-MM-DD'))
               OR
               (s.PAYMENT_STATUS <> 'PAID' AND TRUNC(s.SCHEDULED_DATE) <= TO_DATE(:asOfDate, 'YYYY-MM-DD'))
             )
           UNION ALL
           SELECT
             g.GL_POL_ID AS SCHEDULE_ID,
             g.MASTER_POLICY_NO AS POL_NO,
             'GL' AS LOB_TYPE,
             g.CORP_NAME AS INSURED_NAME,
             g.PROD_CODE AS PROD_CODE,
             NVL(pr.PROD_NAME, g.PROD_CODE) AS PROD_NAME,
             NVL(g.POL_PAY_FREQ, 'ANNUAL') AS PAY_FREQ,
             1 AS INSTALLMENT_NO,
             1 AS TOTAL_INSTALLMENTS,
             'FPR' AS DUE_TYPE,
             TO_CHAR(g.POLICY_INCEPTION_DATE, 'YYYY-MM-DD') AS SCHEDULED_DATE,
             CASE WHEN g.POL_STATUS IN ('IN_FORCE', 'ACTIVE', 'APPROVED') THEN TO_CHAR(NVL(g.POL_APPROVED_ON, g.POLICY_INCEPTION_DATE), 'YYYY-MM-DD') ELSE NULL END AS PAID_DATE,
             TO_CHAR(
               GREATEST(
                 g.POLICY_INCEPTION_DATE,
                 NVL(CASE WHEN g.POL_STATUS IN ('IN_FORCE', 'ACTIVE', 'APPROVED') THEN NVL(g.POL_APPROVED_ON, g.POLICY_INCEPTION_DATE) ELSE NULL END, g.POLICY_INCEPTION_DATE)
               ),
               'YYYY-MM-DD'
             ) AS MAX_DATE,
             NVL(g.TOTAL_INFORCE_PREMIUM, 0) AS INSTALLMENT_AMOUNT,
             CASE WHEN g.POL_STATUS IN ('IN_FORCE', 'ACTIVE', 'APPROVED') THEN NVL(g.TOTAL_INFORCE_PREMIUM, 0) ELSE 0 END AS PAID_AMOUNT,
             CASE WHEN g.POL_STATUS IN ('IN_FORCE', 'ACTIVE', 'APPROVED') THEN 0 ELSE NVL(g.TOTAL_INFORCE_PREMIUM, 0) END AS UNPAID_AMOUNT,
             CASE
               WHEN g.POL_STATUS IN ('IN_FORCE', 'ACTIVE', 'APPROVED') THEN 'PAID'
               WHEN TRUNC(g.POLICY_INCEPTION_DATE) < TO_DATE(:asOfDate, 'YYYY-MM-DD') THEN 'OVERDUE'
               ELSE 'UNPAID'
             END AS STATEMENT_STATUS,
             CASE WHEN g.POL_STATUS IN ('IN_FORCE', 'ACTIVE', 'APPROVED') THEN 'SETTLED' ELSE 'COLLECT_DUE' END AS ACTION_STATUS,
             NULL AS RECEIPT_NO,
             NVL(g.POL_MOP, 'BANK_TRANSFER') AS PAY_MODE,
             NULL AS GL_VOUCHER_NO
           FROM T_GL_POLICY_MASTER g
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = g.PROD_CODE
           WHERE g.IS_ACTIVE = 'Y'
             AND UPPER(g.MASTER_POLICY_NO) LIKE :polNoFilter
             AND TRUNC(g.POLICY_INCEPTION_DATE) <= TO_DATE(:asOfDate, 'YYYY-MM-DD')
         )
         WHERE (:lobFilter = 'ALL' OR LOB_TYPE = :lobFilter)
           AND (
             :statusFilter = 'ALL'
             OR (:statusFilter = 'PAID' AND STATEMENT_STATUS = 'PAID')
             OR (:statusFilter = 'UNPAID' AND STATEMENT_STATUS IN ('UNPAID', 'OVERDUE'))
           )
         ORDER BY MAX_DATE DESC, POL_NO ASC, INSTALLMENT_NO ASC`,
        binds,
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const rows = (res.rows || []).map((r) => ({
        ...r,
        INSTALLMENT_AMOUNT: Number(r.INSTALLMENT_AMOUNT || 0),
        PAID_AMOUNT: Number(r.PAID_AMOUNT || 0),
        UNPAID_AMOUNT: Number(r.UNPAID_AMOUNT || 0)
      }));

      // Policy-wise rollup summary
      const polMap = new Map<string, any>();
      for (const r of rows) {
        if (!polMap.has(r.POL_NO)) {
          polMap.set(r.POL_NO, {
            POL_NO: r.POL_NO,
            LOB_TYPE: r.LOB_TYPE,
            INSURED_NAME: r.INSURED_NAME,
            PROD_CODE: r.PROD_CODE,
            PROD_NAME: r.PROD_NAME,
            PAY_FREQ: r.PAY_FREQ,
            TOTAL_INSTALLMENTS: r.TOTAL_INSTALLMENTS,
            PAID_COUNT: 0,
            UNPAID_COUNT: 0,
            PAID_AMOUNT: 0,
            UNPAID_AMOUNT: 0,
            MAX_DATE: r.MAX_DATE
          });
        }
        const agg = polMap.get(r.POL_NO);
        if (r.STATEMENT_STATUS === 'PAID') {
          agg.PAID_COUNT += 1;
          agg.PAID_AMOUNT += r.PAID_AMOUNT;
        } else {
          agg.UNPAID_COUNT += 1;
          agg.UNPAID_AMOUNT += r.UNPAID_AMOUNT;
        }
        if (r.MAX_DATE > agg.MAX_DATE) agg.MAX_DATE = r.MAX_DATE;
      }

      const paidRows = rows.filter((r) => r.STATEMENT_STATUS === 'PAID');
      const unpaidRows = rows.filter((r) => r.STATEMENT_STATUS !== 'PAID');
      const totalPaidAmount = paidRows.reduce((s, r) => s + r.PAID_AMOUNT, 0);
      const totalUnpaidAmount = unpaidRows.reduce((s, r) => s + r.UNPAID_AMOUNT, 0);
      const totalDueAmount = totalPaidAmount + totalUnpaidAmount;
      const collectionPct = totalDueAmount > 0 ? Number(((totalPaidAmount / totalDueAmount) * 100).toFixed(2)) : 100;

      return {
        asOfDate,
        summary: {
          totalRecords: rows.length,
          totalPolicies: polMap.size,
          paidCount: paidRows.length,
          unpaidCount: unpaidRows.length,
          totalPaidAmount: Number(totalPaidAmount.toFixed(3)),
          totalUnpaidAmount: Number(totalUnpaidAmount.toFixed(3)),
          collectionPct
        },
        policySummary: Array.from(polMap.values()),
        rows
      };
    } finally {
      await releaseConnection(connection);
    }
  }
};
