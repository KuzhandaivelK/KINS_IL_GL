import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';

export interface FundAllocInput {
  fundCode: string;
  allocPct: number;
}

function makeTxnNo(prefix: string, seqVal: number): string {
  const ym = new Date().toISOString().slice(0, 7).replace('-', '');
  return `${prefix}-${ym}-${String(seqVal).padStart(5, '0')}`;
}

function validateAllocations(allocations: FundAllocInput[]): FundAllocInput[] {
  const clean = (allocations || [])
    .map((a) => ({
      fundCode: String(a.fundCode || '').trim().toUpperCase(),
      allocPct: Number(a.allocPct || 0)
    }))
    .filter((a) => a.fundCode && a.allocPct > 0);

  if (clean.length === 0) {
    throw new Error('At least one investment fund with allocation > 0% is required.');
  }
  const total = Math.round(clean.reduce((s, a) => s + a.allocPct, 0) * 100) / 100;
  if (Math.abs(total - 100) > 0.01) {
    throw new Error(`Total Fund Allocation must equal 100% (currently ${total}%).`);
  }
  return clean;
}

export const unitLinkedRepository = {
  /**
   * List active investment funds from T_ULIP_FUND_MASTER
   */
  async getFunds(): Promise<any[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `SELECT FUND_ID, FUND_CODE, FUND_NAME, RISK_PROFILE, ASSET_CLASS,
                NAV_PRICE, TO_CHAR(NAV_DATE, 'YYYY-MM-DD') AS NAV_DATE, YTD_RETURN_PCT
           FROM T_ULIP_FUND_MASTER
          WHERE IS_ACTIVE = 'Y'
          ORDER BY FUND_ID ASC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * List policies eligible for Unit Linked operations (strictly UL / ULIP / VUL / Fund-Linked products only)
   */
  async getPolicies(): Promise<any[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `SELECT p.POL_NO, p.POL_PROD_CODE, NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
                NVL(pr.PROD_TYPE, p.POL_PLAN_TYPE) AS PROD_TYPE,
                NVL(pr.PROD_FUND_LINKED_YN, 'N') AS PROD_FUND_LINKED_YN,
                p.POL_STATUS, p.POL_SUM_ASSURED, p.POL_TERM,
                TO_CHAR(p.POL_INCEPTION_DATE, 'YYYY-MM-DD') AS INCEPTION_DATE,
                NVL(a.PAS_NAME, 'Policyholder') AS INSURED_NAME,
                NVL((
                  SELECT SUM(h.UNITS_HELD * m.NAV_PRICE)
                    FROM T_POLICY_ULIP_HOLDING h
                    JOIN T_ULIP_FUND_MASTER m ON UPPER(m.FUND_CODE) = UPPER(h.FUND_CODE)
                   WHERE h.POL_NO = p.POL_NO
                ), 0) AS TOTAL_FUND_VALUE,
                NVL((SELECT SUM(h.UNITS_HELD) FROM T_POLICY_ULIP_HOLDING h WHERE h.POL_NO = p.POL_NO), 0) AS TOTAL_UNITS
           FROM T_POLICY_INFO p
           LEFT JOIN MTBL_PRODUCT pr ON UPPER(pr.PROD_CODE) = UPPER(p.POL_PROD_CODE)
           LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
          WHERE p.IS_ACTIVE = 'Y'
            AND (
              UPPER(NVL(pr.PROD_TYPE, NVL(p.POL_PLAN_TYPE, ''))) IN ('VUL', 'U', 'UL', 'ULIP', 'UNIT_LINKED')
              OR NVL(pr.PROD_FUND_LINKED_YN, 'N') = 'Y'
            )
          ORDER BY p.POL_ID DESC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Automatically allocates any active PAID premium receipts (FPR & RPR) that have not yet been
   * invested into Unit Linked funds for a VUL / ULIP / Fund-Linked policy. Idempotent by RECEIPT_NO.
   */
  async syncUnallocatedReceiptsForPolicy(polNo: string, appUser: string = 'SYSTEM'): Promise<number> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();

      const polRes = await connection.execute<any>(
        `SELECT p.POL_NO, p.PROP_NO, p.POL_PROD_CODE,
                NVL(pr.PROD_TYPE, p.POL_PLAN_TYPE) AS PROD_TYPE,
                NVL(pr.PROD_FUND_LINKED_YN, 'N') AS PROD_FUND_LINKED_YN,
                NVL(pr.PROD_ALLOC_CHARGE_PCT, 5) AS PROD_ALLOC_CHARGE_PCT
           FROM T_POLICY_INFO p
           LEFT JOIN MTBL_PRODUCT pr ON UPPER(pr.PROD_CODE) = UPPER(p.POL_PROD_CODE)
          WHERE UPPER(p.POL_NO) = UPPER(:code)`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!polRes.rows || polRes.rows.length === 0) return 0;
      const pol = polRes.rows[0];
      const pType = String(pol.PROD_TYPE || '').trim().toUpperCase();
      const isUnitLinked =
        ['VUL', 'U', 'ULIP', 'UNIT_LINKED'].includes(pType) || pol.PROD_FUND_LINKED_YN === 'Y';
      if (!isUnitLinked) return 0;

      // Find all ACTIVE paid receipts (FPR via PROP_NO or RPR via POL_NO) not yet in T_ULIP_UNIT_LEDGER
      const recRes = await connection.execute<any>(
        `SELECT r.RECEIPT_NO, r.RECEIPT_TYPE, NVL(r.TOTAL_PAID, r.PREMIUM_AMOUNT) AS PAID_AMT
           FROM T_POLICY_PREMIUM_RECEIPT r
          WHERE r.STATUS = 'ACTIVE'
            AND r.IS_ACTIVE = 'Y'
            AND (
              UPPER(r.POL_NO) = UPPER(:polNo)
              OR (:propNo IS NOT NULL AND UPPER(r.PROP_NO) = UPPER(:propNo))
            )
            AND NOT EXISTS (
              SELECT 1 FROM T_ULIP_UNIT_LEDGER l
               WHERE UPPER(l.POL_NO) = UPPER(:polNo)
                 AND l.TXN_TYPE = 'PREMIUM_ALLOC'
                 AND UPPER(l.TXN_REF_NO) = UPPER(r.RECEIPT_NO)
            )
          ORDER BY r.RECEIPT_ID ASC`,
        { polNo: pol.POL_NO, propNo: pol.PROP_NO || null },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const pendingReceipts = recRes.rows || [];
      if (pendingReceipts.length === 0) return 0;

      // Resolve allocation percentages: policy-level first, fallback to product-level MTBL_VUL_PROD_FUND
      let allocRes = await connection.execute<any>(
        `SELECT FUND_CODE, ALLOC_PCT FROM T_ULIP_PREMIUM_ALLOCATION
          WHERE UPPER(POL_NO) = UPPER(:polNo) AND IS_ACTIVE = 'Y' AND ALLOC_PCT > 0`,
        { polNo: pol.POL_NO },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      let allocs = (allocRes.rows || []).map((a: any) => ({
        fundCode: String(a.FUND_CODE).toUpperCase(),
        allocPct: Number(a.ALLOC_PCT)
      }));
      if (allocs.length === 0 && pol.POL_PROD_CODE) {
        const defRes = await connection.execute<any>(
          `SELECT FUND_CODE, DEFAULT_ALLOC_PCT AS ALLOC_PCT FROM MTBL_VUL_PROD_FUND
            WHERE UPPER(PROD_CODE) = UPPER(:prodCode) AND IS_ACTIVE = 'Y' AND DEFAULT_ALLOC_PCT > 0`,
          { prodCode: pol.POL_PROD_CODE },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        allocs = (defRes.rows || []).map((a: any) => ({
          fundCode: String(a.FUND_CODE).toUpperCase(),
          allocPct: Number(a.ALLOC_PCT)
        }));
      }
      if (allocs.length === 0) return 0;

      const chargePct = Number(pol.PROD_ALLOC_CHARGE_PCT ?? 5);
      let allocatedCount = 0;

      for (const rec of pendingReceipts) {
        const grossAmt = Number(rec.PAID_AMT || 0);
        if (grossAmt <= 0) continue;
        const chargeAmt = Math.round(grossAmt * (chargePct / 100) * 100) / 100;
        const netInvested = Math.round((grossAmt - chargeAmt) * 100) / 100;

        for (const a of allocs) {
          const fundRes = await connection.execute<any>(
            `SELECT NAV_PRICE FROM T_ULIP_FUND_MASTER WHERE UPPER(FUND_CODE) = UPPER(:fc)`,
            { fc: a.fundCode },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
          );
          if (!fundRes.rows || fundRes.rows.length === 0) continue;
          const nav = Number(fundRes.rows[0].NAV_PRICE);
          const fundAmt = Math.round(netInvested * (a.allocPct / 100) * 100) / 100;
          const unitsBought = Math.round((fundAmt / nav) * 10000) / 10000;

          const holdRes = await connection.execute<any>(
            `SELECT HOLDING_ID, UNITS_HELD, AVG_NAV FROM T_POLICY_ULIP_HOLDING
              WHERE UPPER(POL_NO) = UPPER(:polNo) AND UPPER(FUND_CODE) = UPPER(:fc)`,
            { polNo: pol.POL_NO, fc: a.fundCode },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
          );
          if (holdRes.rows && holdRes.rows.length > 0) {
            const oldUnits = Number(holdRes.rows[0].UNITS_HELD || 0);
            const oldNav = Number(holdRes.rows[0].AVG_NAV || nav);
            const newUnits = Math.round((oldUnits + unitsBought) * 10000) / 10000;
            const newAvgNav = newUnits > 0
              ? Math.round(((oldUnits * oldNav + unitsBought * nav) / newUnits) * 10000) / 10000
              : nav;
            await connection.execute(
              `UPDATE T_POLICY_ULIP_HOLDING
                  SET UNITS_HELD = :newUnits, AVG_NAV = :newAvgNav, UPDATED_BY = :appUser, UPDATED_AT = SYSDATE
                WHERE HOLDING_ID = :hid`,
              { newUnits, newAvgNav, appUser, hid: holdRes.rows[0].HOLDING_ID },
              { autoCommit: false }
            );
          } else {
            await connection.execute(
              `INSERT INTO T_POLICY_ULIP_HOLDING (
                 HOLDING_ID, POL_NO, FUND_CODE, UNITS_HELD, AVG_NAV, UPDATED_BY, UPDATED_AT
               ) VALUES (
                 SEQ_ULIP_HOLDING_ID.NEXTVAL, :polNo, :fc, :units, :nav, :appUser, SYSDATE
               )`,
              { polNo: pol.POL_NO, fc: a.fundCode, units: unitsBought, nav, appUser },
              { autoCommit: false }
            );
          }

          await connection.execute(
            `INSERT INTO T_ULIP_UNIT_LEDGER (
               LEDGER_ID, POL_NO, TXN_REF_NO, TXN_TYPE, FUND_CODE, UNITS_DELTA, NAV_PRICE, AMOUNT, NARRATION, CREATED_BY, CREATED_ON
             ) VALUES (
               SEQ_ULIP_LEDGER_ID.NEXTVAL, :polNo, :txnRef, 'PREMIUM_ALLOC', :fc, :units, :nav, :amt, :narr, :appUser, SYSDATE
             )`,
            {
              polNo: pol.POL_NO,
              txnRef: rec.RECEIPT_NO,
              fc: a.fundCode,
              units: unitsBought,
              nav,
              amt: fundAmt,
              narr: `Auto Fund Allocation for ${rec.RECEIPT_TYPE} Receipt ${rec.RECEIPT_NO} (${a.allocPct}% of Net ${netInvested}, Gross ${grossAmt}, Charge ${chargePct}%)`,
              appUser
            },
            { autoCommit: false }
          );
        }
        allocatedCount++;
      }

      await connection.commit();
      return allocatedCount;
    } catch (err) {
      if (connection) { try { await connection.rollback(); } catch {} }
      throw err;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * Complete Unit Linked Summary for a single policy:
   * holdings, active premium allocation, redirections, withdrawals, redemptions, and unit ledger
   */
  async getPolicySummary(polNo: string): Promise<any> {
    // Ensure any paid receipts (FPR / RPR) not yet allocated into funds are auto-allocated first
    try {
      await this.syncUnallocatedReceiptsForPolicy(polNo, 'SYSTEM');
    } catch (syncErr: any) {
      console.error(`[ULIP Auto-Sync] Warning for ${polNo}:`, syncErr?.message);
    }

    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();

      const polRes = await connection.execute<any>(
        `SELECT p.POL_NO, p.POL_PROD_CODE, NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
                NVL(pr.PROD_TYPE, p.POL_PLAN_TYPE) AS PROD_TYPE,
                NVL(pr.PROD_ALLOC_CHARGE_PCT, 5) AS PROD_ALLOC_CHARGE_PCT,
                NVL(pr.PROD_ESCALATION_RATE, 0) AS PROD_ESCALATION_RATE,
                p.POL_STATUS, p.POL_SUM_ASSURED, p.POL_TERM, p.POL_INSTALLMENT_PREM,
                NVL(p.POL_TOTAL_PREM_PAID, 0) AS POL_TOTAL_PREM_PAID,
                NVL((
                  SELECT SUM(r.TOTAL_PAID) FROM T_POLICY_PREMIUM_RECEIPT r
                   WHERE (UPPER(r.POL_NO) = UPPER(p.POL_NO) OR UPPER(r.PROP_NO) = UPPER(p.PROP_NO))
                     AND r.STATUS = 'ACTIVE' AND r.IS_ACTIVE = 'Y'
                ), 0) AS RECEIPTS_TOTAL_PAID,
                NVL((
                  SELECT COUNT(1) FROM T_POLICY_PREMIUM_RECEIPT r
                   WHERE (UPPER(r.POL_NO) = UPPER(p.POL_NO) OR UPPER(r.PROP_NO) = UPPER(p.PROP_NO))
                     AND r.STATUS = 'ACTIVE' AND r.IS_ACTIVE = 'Y'
                ), 0) AS PAID_RECEIPTS_COUNT,
                TO_CHAR(p.POL_INCEPTION_DATE, 'YYYY-MM-DD') AS INCEPTION_DATE,
                NVL(a.PAS_NAME, 'Policyholder') AS INSURED_NAME
           FROM T_POLICY_INFO p
           LEFT JOIN MTBL_PRODUCT pr ON UPPER(pr.PROD_CODE) = UPPER(p.POL_PROD_CODE)
           LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
          WHERE UPPER(p.POL_NO) = UPPER(:code)`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!polRes.rows || polRes.rows.length === 0) {
        throw new Error(`Policy '${code}' not found.`);
      }
      const policy = polRes.rows[0];

      // 1. Live Holdings
      const holdRes = await connection.execute<any>(
        `SELECT h.HOLDING_ID, h.POL_NO, h.FUND_CODE, h.UNITS_HELD, h.AVG_NAV,
                m.FUND_NAME, m.RISK_PROFILE, m.ASSET_CLASS, m.NAV_PRICE AS CURRENT_NAV,
                m.YTD_RETURN_PCT,
                ROUND(h.UNITS_HELD * m.NAV_PRICE, 2) AS MARKET_VALUE,
                ROUND(h.UNITS_HELD * (m.NAV_PRICE - h.AVG_NAV), 2) AS UNREALIZED_GAIN,
                TO_CHAR(h.UPDATED_AT, 'YYYY-MM-DD HH24:MI') AS UPDATED_AT
           FROM T_POLICY_ULIP_HOLDING h
           JOIN T_ULIP_FUND_MASTER m ON UPPER(m.FUND_CODE) = UPPER(h.FUND_CODE)
          WHERE UPPER(h.POL_NO) = UPPER(:code) AND h.UNITS_HELD > 0
          ORDER BY MARKET_VALUE DESC`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const holdings = holdRes.rows || [];
      const totalFundValue = Math.round(
        holdings.reduce((s: number, h: any) => s + Number(h.MARKET_VALUE || 0), 0) * 100
      ) / 100;

      // 2. Active Premium Allocation (T_ULIP_PREMIUM_ALLOCATION, fallback to MTBL_VUL_PROD_FUND)
      const allocRes = await connection.execute<any>(
        `SELECT a.ALLOC_ID, a.FUND_CODE, a.ALLOC_PCT,
                TO_CHAR(a.EFFECTIVE_FROM, 'YYYY-MM-DD') AS EFFECTIVE_FROM,
                m.FUND_NAME, m.RISK_PROFILE, m.NAV_PRICE
           FROM T_ULIP_PREMIUM_ALLOCATION a
           LEFT JOIN T_ULIP_FUND_MASTER m ON UPPER(m.FUND_CODE) = UPPER(a.FUND_CODE)
          WHERE UPPER(a.POL_NO) = UPPER(:code) AND a.IS_ACTIVE = 'Y'
          ORDER BY a.ALLOC_PCT DESC`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      let allocations = allocRes.rows || [];
      if (allocations.length === 0 && policy.POL_PROD_CODE) {
        const defRes = await connection.execute<any>(
          `SELECT f.FUND_CODE, f.DEFAULT_ALLOC_PCT AS ALLOC_PCT,
                  m.FUND_NAME, m.RISK_PROFILE, m.NAV_PRICE
             FROM MTBL_VUL_PROD_FUND f
             LEFT JOIN T_ULIP_FUND_MASTER m ON UPPER(m.FUND_CODE) = UPPER(f.FUND_CODE)
            WHERE UPPER(f.PROD_CODE) = UPPER(:prodCode) AND f.IS_ACTIVE = 'Y'
            ORDER BY f.DEFAULT_ALLOC_PCT DESC`,
          { prodCode: policy.POL_PROD_CODE },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        allocations = defRes.rows || [];
      }

      // 3. Redirection History
      const redirRes = await connection.execute<any>(
        `SELECT REDIR_ID, REDIR_NO, POL_NO, TO_CHAR(EFFECTIVE_DATE, 'YYYY-MM-DD') AS EFFECTIVE_DATE,
                OLD_ALLOC_JSON, NEW_ALLOC_JSON, REMARKS, STATUS, CREATED_BY,
                TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI') AS CREATED_ON
           FROM T_ULIP_PREM_REDIRECTION
          WHERE UPPER(POL_NO) = UPPER(:code)
          ORDER BY REDIR_ID DESC`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      // 4. Withdrawal History
      const wdRes = await connection.execute<any>(
        `SELECT WITHDRAWAL_ID, WITHDRAWAL_NO, POL_NO, FUND_CODE,
                TO_CHAR(REQUEST_DATE, 'YYYY-MM-DD') AS REQUEST_DATE,
                WITHDRAWAL_AMOUNT, NAV_PRICE, UNITS_REDEEMED,
                WITHDRAWAL_CHARGE_PCT, WITHDRAWAL_CHARGE_AMT, NET_PAYABLE_AMOUNT,
                REMAINING_FUND_VALUE, STATUS, REMARKS, CREATED_BY,
                TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI') AS CREATED_ON
           FROM T_ULIP_PARTIAL_WITHDRAWAL
          WHERE UPPER(POL_NO) = UPPER(:code)
          ORDER BY WITHDRAWAL_ID DESC`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      // 5. Redemption History
      const redRes = await connection.execute<any>(
        `SELECT REDEMPTION_ID, REDEMPTION_NO, POL_NO, REDEMPTION_TYPE, FUND_CODE,
                TO_CHAR(REQUEST_DATE, 'YYYY-MM-DD') AS REQUEST_DATE,
                UNITS_REDEEMED, NAV_PRICE, GROSS_AMOUNT,
                REDEMPTION_CHARGE_PCT, REDEMPTION_CHARGE_AMT, NET_PAYOUT_AMOUNT,
                STATUS, REMARKS, CREATED_BY,
                TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI') AS CREATED_ON
           FROM T_ULIP_UNIT_REDEMPTION
          WHERE UPPER(POL_NO) = UPPER(:code)
          ORDER BY REDEMPTION_ID DESC`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      // 6. Unit Ledger
      const ledRes = await connection.execute<any>(
        `SELECT LEDGER_ID, POL_NO, TXN_REF_NO, TXN_TYPE, FUND_CODE,
                UNITS_DELTA, NAV_PRICE, AMOUNT, NARRATION, CREATED_BY,
                TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI') AS CREATED_ON
           FROM T_ULIP_UNIT_LEDGER
          WHERE UPPER(POL_NO) = UPPER(:code)
          ORDER BY LEDGER_ID DESC`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const ledgerRows = ledRes.rows || [];
      const totalAllocatedFund = Math.round(
        ledgerRows
          .filter((l: any) => l.TXN_TYPE === 'PREMIUM_ALLOC')
          .reduce((s: number, l: any) => s + Number(l.AMOUNT || 0), 0) * 100
      ) / 100;
      const totalPaidPremium = Math.round(
        Math.max(Number(policy.POL_TOTAL_PREM_PAID || 0), Number(policy.RECEIPTS_TOTAL_PAID || 0)) * 100
      ) / 100;
      const allocationRatioPct =
        totalPaidPremium > 0 ? Math.round((totalAllocatedFund / totalPaidPremium) * 10000) / 100 : 0;

      return {
        policy,
        paidReceiptsCount: Number(policy.PAID_RECEIPTS_COUNT || 0),
        totalPaidPremium,
        totalAllocatedFund,
        allocationRatioPct,
        totalFundValue,
        holdings,
        allocations,
        redirections: redirRes.rows || [],
        withdrawals: wdRes.rows || [],
        redemptions: redRes.rows || [],
        ledger: ledgerRows
      };
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * 1. Fund Allocation for Premium:
   * Saves policy premium allocation % and (if premiumAmount > 0) allocates & purchases units at live NAV
   */
  async allocatePremium(
    polNo: string,
    payload: {
      allocations: FundAllocInput[];
      premiumAmount?: number;
      allocChargePct?: number;
      remarks?: string;
    },
    appUser: string
  ): Promise<any> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();
      const cleanAlloc = validateAllocations(payload.allocations);

      // Replace active allocation percentages in T_ULIP_PREMIUM_ALLOCATION
      await connection.execute(
        `DELETE FROM T_ULIP_PREMIUM_ALLOCATION WHERE UPPER(POL_NO) = UPPER(:code)`,
        { code },
        { autoCommit: false }
      );
      for (const a of cleanAlloc) {
        await connection.execute(
          `INSERT INTO T_ULIP_PREMIUM_ALLOCATION (
             ALLOC_ID, POL_NO, FUND_CODE, ALLOC_PCT, EFFECTIVE_FROM, IS_ACTIVE, CREATED_BY, CREATED_ON
           ) VALUES (
             SEQ_ULIP_ALLOC_ID.NEXTVAL, :code, :fundCode, :allocPct, SYSDATE, 'Y', :appUser, SYSDATE
           )`,
          { code, fundCode: a.fundCode, allocPct: a.allocPct, appUser },
          { autoCommit: false }
        );
      }

      const premAmt = Number(payload.premiumAmount || 0);
      const purchased: any[] = [];
      let txnRef = '';

      if (premAmt > 0) {
        const chargePct = Number(payload.allocChargePct ?? 5);
        const chargeAmt = Math.round(premAmt * (chargePct / 100) * 100) / 100;
        const netInvested = Math.round((premAmt - chargeAmt) * 100) / 100;

        const seqRes = await connection.execute<any>(`SELECT SEQ_ULIP_LEDGER_ID.NEXTVAL AS V FROM DUAL`, {}, { outFormat: oracledb.OUT_FORMAT_OBJECT });
        txnRef = makeTxnNo('ALLOC', Number(seqRes.rows?.[0]?.V || 1));

        for (const a of cleanAlloc) {
          const fundRes = await connection.execute<any>(
            `SELECT NAV_PRICE, FUND_NAME FROM T_ULIP_FUND_MASTER WHERE UPPER(FUND_CODE) = UPPER(:fc)`,
            { fc: a.fundCode },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
          );
          if (!fundRes.rows || fundRes.rows.length === 0) {
            throw new Error(`Investment fund '${a.fundCode}' not found.`);
          }
          const nav = Number(fundRes.rows[0].NAV_PRICE);
          const fundAmt = Math.round(netInvested * (a.allocPct / 100) * 100) / 100;
          const unitsBought = Math.round((fundAmt / nav) * 10000) / 10000;

          // Upsert T_POLICY_ULIP_HOLDING with weighted average NAV
          const holdRes = await connection.execute<any>(
            `SELECT HOLDING_ID, UNITS_HELD, AVG_NAV
               FROM T_POLICY_ULIP_HOLDING
              WHERE UPPER(POL_NO) = UPPER(:code) AND UPPER(FUND_CODE) = UPPER(:fc)`,
            { code, fc: a.fundCode },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
          );
          if (holdRes.rows && holdRes.rows.length > 0) {
            const oldUnits = Number(holdRes.rows[0].UNITS_HELD || 0);
            const oldNav = Number(holdRes.rows[0].AVG_NAV || nav);
            const newUnits = Math.round((oldUnits + unitsBought) * 10000) / 10000;
            const newAvgNav = newUnits > 0
              ? Math.round(((oldUnits * oldNav + unitsBought * nav) / newUnits) * 10000) / 10000
              : nav;
            await connection.execute(
              `UPDATE T_POLICY_ULIP_HOLDING
                  SET UNITS_HELD = :newUnits, AVG_NAV = :newAvgNav, UPDATED_BY = :appUser, UPDATED_AT = SYSDATE
                WHERE HOLDING_ID = :hid`,
              { newUnits, newAvgNav, appUser, hid: holdRes.rows[0].HOLDING_ID },
              { autoCommit: false }
            );
          } else {
            await connection.execute(
              `INSERT INTO T_POLICY_ULIP_HOLDING (
                 HOLDING_ID, POL_NO, FUND_CODE, UNITS_HELD, AVG_NAV, UPDATED_BY, UPDATED_AT
               ) VALUES (
                 SEQ_ULIP_HOLDING_ID.NEXTVAL, :code, :fc, :units, :nav, :appUser, SYSDATE
               )`,
              { code, fc: a.fundCode, units: unitsBought, nav, appUser },
              { autoCommit: false }
            );
          }

          await connection.execute(
            `INSERT INTO T_ULIP_UNIT_LEDGER (
               LEDGER_ID, POL_NO, TXN_REF_NO, TXN_TYPE, FUND_CODE, UNITS_DELTA, NAV_PRICE, AMOUNT, NARRATION, CREATED_BY, CREATED_ON
             ) VALUES (
               SEQ_ULIP_LEDGER_ID.NEXTVAL, :code, :txnRef, 'PREMIUM_ALLOC', :fc, :units, :nav, :amt, :narr, :appUser, SYSDATE
             )`,
            {
              code,
              txnRef,
              fc: a.fundCode,
              units: unitsBought,
              nav,
              amt: fundAmt,
              narr: `Premium Allocation (${a.allocPct}% of Net ${netInvested}, Gross ${premAmt}, Charge ${chargePct}%)${payload.remarks ? ' — ' + payload.remarks : ''}`,
              appUser
            },
            { autoCommit: false }
          );

          purchased.push({ fundCode: a.fundCode, allocPct: a.allocPct, amount: fundAmt, nav, unitsBought });
        }
      }

      await connection.commit();
      return { polNo: code, txnRef, allocations: cleanAlloc, purchased };
    } catch (err) {
      if (connection) { try { await connection.rollback(); } catch {} }
      throw err;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * 2. Premium Redirection:
   * Redirects FUTURE premium allocation percentages without disturbing existing units
   */
  async redirectPremium(
    polNo: string,
    payload: {
      allocations: FundAllocInput[];
      effectiveDate?: string;
      remarks?: string;
    },
    appUser: string
  ): Promise<any> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();
      const newAlloc = validateAllocations(payload.allocations);

      const oldRes = await connection.execute<any>(
        `SELECT FUND_CODE, ALLOC_PCT FROM T_ULIP_PREMIUM_ALLOCATION WHERE UPPER(POL_NO) = UPPER(:code) AND IS_ACTIVE = 'Y'`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const oldAlloc = (oldRes.rows || []).map((r: any) => ({ fundCode: r.FUND_CODE, allocPct: Number(r.ALLOC_PCT) }));

      const seqRes = await connection.execute<any>(`SELECT SEQ_ULIP_REDIR_ID.NEXTVAL AS V FROM DUAL`, {}, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      const redirId = Number(seqRes.rows?.[0]?.V || 1);
      const redirNo = makeTxnNo('REDIR', redirId);

      // Update active allocation rows
      await connection.execute(
        `DELETE FROM T_ULIP_PREMIUM_ALLOCATION WHERE UPPER(POL_NO) = UPPER(:code)`,
        { code },
        { autoCommit: false }
      );
      for (const a of newAlloc) {
        await connection.execute(
          `INSERT INTO T_ULIP_PREMIUM_ALLOCATION (
             ALLOC_ID, POL_NO, FUND_CODE, ALLOC_PCT, EFFECTIVE_FROM, IS_ACTIVE, CREATED_BY, CREATED_ON
           ) VALUES (
             SEQ_ULIP_ALLOC_ID.NEXTVAL, :code, :fc, :pct,
             ${payload.effectiveDate ? `TO_DATE(:effDt, 'YYYY-MM-DD')` : 'SYSDATE'},
             'Y', :appUser, SYSDATE
           )`,
          payload.effectiveDate
            ? { code, fc: a.fundCode, pct: a.allocPct, effDt: payload.effectiveDate, appUser }
            : { code, fc: a.fundCode, pct: a.allocPct, appUser },
          { autoCommit: false }
        );
      }

      await connection.execute(
        `INSERT INTO T_ULIP_PREM_REDIRECTION (
           REDIR_ID, REDIR_NO, POL_NO, EFFECTIVE_DATE, OLD_ALLOC_JSON, NEW_ALLOC_JSON, REMARKS, STATUS, CREATED_BY, CREATED_ON
         ) VALUES (
           :redirId, :redirNo, :code,
           ${payload.effectiveDate ? `TO_DATE(:effDt, 'YYYY-MM-DD')` : 'SYSDATE'},
           :oldJson, :newJson, :remarks, 'COMPLETED', :appUser, SYSDATE
         )`,
        {
          redirId,
          redirNo,
          code,
          ...(payload.effectiveDate ? { effDt: payload.effectiveDate } : {}),
          oldJson: JSON.stringify(oldAlloc),
          newJson: JSON.stringify(newAlloc),
          remarks: payload.remarks || 'Future premium redirection updated',
          appUser
        },
        { autoCommit: false }
      );

      await connection.execute(
        `INSERT INTO T_ULIP_UNIT_LEDGER (
           LEDGER_ID, POL_NO, TXN_REF_NO, TXN_TYPE, FUND_CODE, UNITS_DELTA, NAV_PRICE, AMOUNT, NARRATION, CREATED_BY, CREATED_ON
         ) VALUES (
           SEQ_ULIP_LEDGER_ID.NEXTVAL, :code, :redirNo, 'REDIRECTION', :fc, 0, 0, 0, :narr, :appUser, SYSDATE
         )`,
        {
          code,
          redirNo,
          fc: newAlloc[0].fundCode,
          narr: `Future Premium Redirection: ${newAlloc.map((a) => `${a.fundCode} ${a.allocPct}%`).join(', ')}`,
          appUser
        },
        { autoCommit: false }
      );

      await connection.commit();
      return { redirNo, polNo: code, oldAlloc, newAlloc };
    } catch (err) {
      if (connection) { try { await connection.rollback(); } catch {} }
      throw err;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * 3. Partial Withdrawal Process:
   * Redeems units from a specific fund holding to pay cash withdrawal net of withdrawal charge
   */
  async processWithdrawal(
    polNo: string,
    payload: {
      fundCode: string;
      withdrawalAmount: number;
      withdrawalChargePct?: number;
      remarks?: string;
    },
    appUser: string
  ): Promise<any> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();
      const fundCode = String(payload.fundCode || '').trim().toUpperCase();
      const amount = Number(payload.withdrawalAmount || 0);
      if (!fundCode || amount <= 0) {
        throw new Error('Fund code and a positive withdrawal amount are required.');
      }

      const holdRes = await connection.execute<any>(
        `SELECT h.HOLDING_ID, h.UNITS_HELD, m.NAV_PRICE, m.FUND_NAME
           FROM T_POLICY_ULIP_HOLDING h
           JOIN T_ULIP_FUND_MASTER m ON UPPER(m.FUND_CODE) = UPPER(h.FUND_CODE)
          WHERE UPPER(h.POL_NO) = UPPER(:code) AND UPPER(h.FUND_CODE) = UPPER(:fc)`,
        { code, fc: fundCode },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!holdRes.rows || holdRes.rows.length === 0) {
        throw new Error(`No holdings found in fund '${fundCode}' for policy '${code}'.`);
      }

      const h = holdRes.rows[0];
      const nav = Number(h.NAV_PRICE);
      const unitsHeld = Number(h.UNITS_HELD);
      const fundValue = Math.round(unitsHeld * nav * 100) / 100;

      if (amount > fundValue) {
        throw new Error(`Withdrawal amount (${amount.toFixed(2)}) exceeds available fund value (${fundValue.toFixed(2)}) in ${fundCode}.`);
      }

      const unitsRedeemed = Math.round((amount / nav) * 10000) / 10000;
      const newUnits = Math.max(0, Math.round((unitsHeld - unitsRedeemed) * 10000) / 10000);
      const remainingVal = Math.round(newUnits * nav * 100) / 100;

      const chargePct = Math.max(0, Number(payload.withdrawalChargePct ?? 0));
      const chargeAmt = Math.round(amount * (chargePct / 100) * 100) / 100;
      const netPayable = Math.round((amount - chargeAmt) * 100) / 100;

      const seqRes = await connection.execute<any>(`SELECT SEQ_ULIP_WITHDRAW_ID.NEXTVAL AS V FROM DUAL`, {}, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      const wdId = Number(seqRes.rows?.[0]?.V || 1);
      const wdNo = makeTxnNo('WD', wdId);

      await connection.execute(
        `UPDATE T_POLICY_ULIP_HOLDING
            SET UNITS_HELD = :newUnits, UPDATED_BY = :appUser, UPDATED_AT = SYSDATE
          WHERE HOLDING_ID = :hid`,
        { newUnits, appUser, hid: h.HOLDING_ID },
        { autoCommit: false }
      );

      await connection.execute(
        `INSERT INTO T_ULIP_PARTIAL_WITHDRAWAL (
           WITHDRAWAL_ID, WITHDRAWAL_NO, POL_NO, FUND_CODE, REQUEST_DATE,
           WITHDRAWAL_AMOUNT, NAV_PRICE, UNITS_REDEEMED,
           WITHDRAWAL_CHARGE_PCT, WITHDRAWAL_CHARGE_AMT, NET_PAYABLE_AMOUNT,
           REMAINING_FUND_VALUE, STATUS, REMARKS, CREATED_BY, CREATED_ON
         ) VALUES (
           :wdId, :wdNo, :code, :fc, SYSDATE,
           :amt, :nav, :units, :chgPct, :chgAmt, :netPay,
           :remVal, 'SETTLED', :remarks, :appUser, SYSDATE
         )`,
        {
          wdId,
          wdNo,
          code,
          fc: fundCode,
          amt: amount,
          nav,
          units: unitsRedeemed,
          chgPct: chargePct,
          chgAmt: chargeAmt,
          netPay: netPayable,
          remVal: remainingVal,
          remarks: payload.remarks || 'Partial withdrawal processed',
          appUser
        },
        { autoCommit: false }
      );

      await connection.execute(
        `INSERT INTO T_ULIP_UNIT_LEDGER (
           LEDGER_ID, POL_NO, TXN_REF_NO, TXN_TYPE, FUND_CODE, UNITS_DELTA, NAV_PRICE, AMOUNT, NARRATION, CREATED_BY, CREATED_ON
         ) VALUES (
           SEQ_ULIP_LEDGER_ID.NEXTVAL, :code, :wdNo, 'WITHDRAWAL', :fc, :delta, :nav, :amt, :narr, :appUser, SYSDATE
         )`,
        {
          code,
          wdNo,
          fc: fundCode,
          delta: -unitsRedeemed,
          nav,
          amt: netPayable,
          narr: `Partial Withdrawal from ${fundCode} (Gross ${amount}, Charge ${chargeAmt}, Net ${netPayable})`,
          appUser
        },
        { autoCommit: false }
      );

      await connection.commit();
      return {
        withdrawalNo: wdNo,
        polNo: code,
        fundCode,
        withdrawalAmount: amount,
        navPrice: nav,
        unitsRedeemed,
        withdrawalChargePct: chargePct,
        withdrawalChargeAmt: chargeAmt,
        netPayableAmount: netPayable,
        remainingFundValue: remainingVal
      };
    } catch (err) {
      if (connection) { try { await connection.rollback(); } catch {} }
      throw err;
    } finally {
      await releaseConnection(connection);
    }
  },

  /**
   * 4. Unit Redemption Process:
   * Redeems partial units from a fund OR full units across all funds (Full Surrender / Maturity Redemption)
   */
  async processRedemption(
    polNo: string,
    payload: {
      redemptionType: 'PARTIAL_FUND' | 'FULL_SURRENDER' | 'MATURITY';
      fundCode?: string;
      unitsToRedeem?: number;
      redemptionChargePct?: number;
      remarks?: string;
    },
    appUser: string
  ): Promise<any> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();
      const rType = payload.redemptionType || 'PARTIAL_FUND';

      const holdSql =
        rType === 'PARTIAL_FUND'
          ? `SELECT h.HOLDING_ID, h.FUND_CODE, h.UNITS_HELD, m.NAV_PRICE
               FROM T_POLICY_ULIP_HOLDING h
               JOIN T_ULIP_FUND_MASTER m ON UPPER(m.FUND_CODE) = UPPER(h.FUND_CODE)
              WHERE UPPER(h.POL_NO) = UPPER(:code) AND UPPER(h.FUND_CODE) = UPPER(:fc) AND h.UNITS_HELD > 0`
          : `SELECT h.HOLDING_ID, h.FUND_CODE, h.UNITS_HELD, m.NAV_PRICE
               FROM T_POLICY_ULIP_HOLDING h
               JOIN T_ULIP_FUND_MASTER m ON UPPER(m.FUND_CODE) = UPPER(h.FUND_CODE)
              WHERE UPPER(h.POL_NO) = UPPER(:code) AND h.UNITS_HELD > 0`;

      const binds = rType === 'PARTIAL_FUND'
        ? { code, fc: String(payload.fundCode || '').trim().toUpperCase() }
        : { code };

      const holdRes = await connection.execute<any>(holdSql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      if (!holdRes.rows || holdRes.rows.length === 0) {
        throw new Error(`No active unit holdings found to redeem for policy '${code}'.`);
      }

      const chargePct = Math.max(0, Number(payload.redemptionChargePct ?? (rType === 'MATURITY' ? 0 : 2)));
      const seqRes = await connection.execute<any>(`SELECT SEQ_ULIP_REDEEM_ID.NEXTVAL AS V FROM DUAL`, {}, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      const redId = Number(seqRes.rows?.[0]?.V || 1);
      const redNo = makeTxnNo('RED', redId);

      let totalUnits = 0;
      let totalGross = 0;
      let weightedNav = 0;

      for (const h of holdRes.rows) {
        const held = Number(h.UNITS_HELD);
        const nav = Number(h.NAV_PRICE);
        const redeemUnits =
          rType === 'PARTIAL_FUND' && payload.unitsToRedeem && Number(payload.unitsToRedeem) > 0
            ? Math.min(held, Number(payload.unitsToRedeem))
            : held;

        if (redeemUnits <= 0) continue;

        const gross = Math.round(redeemUnits * nav * 100) / 100;
        const newUnits = Math.max(0, Math.round((held - redeemUnits) * 10000) / 10000);

        await connection.execute(
          `UPDATE T_POLICY_ULIP_HOLDING
              SET UNITS_HELD = :newUnits, UPDATED_BY = :appUser, UPDATED_AT = SYSDATE
            WHERE HOLDING_ID = :hid`,
          { newUnits, appUser, hid: h.HOLDING_ID },
          { autoCommit: false }
        );

        await connection.execute(
          `INSERT INTO T_ULIP_UNIT_LEDGER (
             LEDGER_ID, POL_NO, TXN_REF_NO, TXN_TYPE, FUND_CODE, UNITS_DELTA, NAV_PRICE, AMOUNT, NARRATION, CREATED_BY, CREATED_ON
           ) VALUES (
             SEQ_ULIP_LEDGER_ID.NEXTVAL, :code, :redNo, 'REDEMPTION', :fc, :delta, :nav, :amt, :narr, :appUser, SYSDATE
           )`,
          {
            code,
            redNo,
            fc: h.FUND_CODE,
            delta: -redeemUnits,
            nav,
            amt: gross,
            narr: `Unit Redemption (${rType}) — ${redeemUnits} units @ NAV ${nav}`,
            appUser
          },
          { autoCommit: false }
        );

        totalUnits = Math.round((totalUnits + redeemUnits) * 10000) / 10000;
        totalGross = Math.round((totalGross + gross) * 100) / 100;
      }

      weightedNav = totalUnits > 0 ? Math.round((totalGross / totalUnits) * 10000) / 10000 : 0;
      const chargeAmt = Math.round(totalGross * (chargePct / 100) * 100) / 100;
      const netPayout = Math.round((totalGross - chargeAmt) * 100) / 100;

      await connection.execute(
        `INSERT INTO T_ULIP_UNIT_REDEMPTION (
           REDEMPTION_ID, REDEMPTION_NO, POL_NO, REDEMPTION_TYPE, FUND_CODE, REQUEST_DATE,
           UNITS_REDEEMED, NAV_PRICE, GROSS_AMOUNT, REDEMPTION_CHARGE_PCT, REDEMPTION_CHARGE_AMT,
           NET_PAYOUT_AMOUNT, STATUS, REMARKS, CREATED_BY, CREATED_ON
         ) VALUES (
           :redId, :redNo, :code, :rType, :fc, SYSDATE,
           :units, :nav, :gross, :chgPct, :chgAmt, :netPay, 'SETTLED', :remarks, :appUser, SYSDATE
         )`,
        {
          redId,
          redNo,
          code,
          rType,
          fc: rType === 'PARTIAL_FUND' ? String(payload.fundCode || '').toUpperCase() : 'ALL_FUNDS',
          units: totalUnits,
          nav: weightedNav,
          gross: totalGross,
          chgPct: chargePct,
          chgAmt: chargeAmt,
          netPay: netPayout,
          remarks: payload.remarks || `${rType} unit redemption completed`,
          appUser
        },
        { autoCommit: false }
      );

      await connection.commit();
      return {
        redemptionNo: redNo,
        polNo: code,
        redemptionType: rType,
        unitsRedeemed: totalUnits,
        grossAmount: totalGross,
        redemptionChargePct: chargePct,
        redemptionChargeAmt: chargeAmt,
        netPayoutAmount: netPayout
      };
    } catch (err) {
      if (connection) { try { await connection.rollback(); } catch {} }
      throw err;
    } finally {
      await releaseConnection(connection);
    }
  }
};
