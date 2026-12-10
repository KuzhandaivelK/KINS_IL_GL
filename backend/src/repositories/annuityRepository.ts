import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';
import {
  AnnuityProductRecord,
  AnnuityQuoteResult,
  AnnuityContractRecord,
  AnnuityPayoutRecord,
  AnnuityValuationRunRecord,
  AnnuityValuationDetailRecord,
  AnnuityPayoutFreq,
  AnnuityContractStatus
} from '../types/annuity';

async function nextVoucherNo(connection: oracledb.Connection, prefix: string): Promise<string> {
  const res = await connection.execute<{ NEXTVAL: number }>(
    `SELECT SEQ_VOUCHER_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
    {},
    { outFormat: oracledb.OUT_FORMAT_OBJECT }
  );
  const val = res.rows?.[0]?.NEXTVAL || 10001;
  const d = new Date();
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  return `${prefix}-${ym}-${String(val).padStart(5, '0')}`;
}

async function postAnnuityGlPair(
  connection: oracledb.Connection,
  voucherNo: string,
  txnSource: string,
  sourceRefNo: string,
  drCode: string,
  drName: string,
  crCode: string,
  crName: string,
  amount: number,
  narration: string,
  appUser: string
): Promise<void> {
  const rounded = Math.round(amount * 100) / 100;
  if (rounded <= 0) return;

  const sql = `
    INSERT INTO T_GL_JOURNAL_ENTRY (
      ENTRY_ID, JOURNAL_VOUCHER_NO, VOUCHER_DATE, TXN_SOURCE, SOURCE_REF_NO,
      GL_ACCOUNT_CODE, GL_ACCOUNT_NAME, DR_CR_FLAG, AMOUNT, NARRATION, CREATED_BY, CREATED_ON
    ) VALUES (
      SEQ_VOUCHER_ID.NEXTVAL, :voucherNo, SYSDATE, :txnSource, :sourceRefNo,
      :glCode, :glName, :drCr, :amount, :narration, :appUser, SYSDATE
    )
  `;

  await connection.execute(
    sql,
    { voucherNo, txnSource, sourceRefNo, glCode: drCode, glName: drName, drCr: 'D', amount: rounded, narration, appUser },
    { autoCommit: false }
  );
  await connection.execute(
    sql,
    { voucherNo, txnSource, sourceRefNo, glCode: crCode, glName: crName, drCr: 'C', amount: rounded, narration, appUser },
    { autoCommit: false }
  );
}

export const annuityRepository = {
  // =========================================================================
  // 1. PRODUCT CONFIGURATION (MTBL_ANNUITY_PRODUCT)
  // =========================================================================

  async getProducts(activeOnly: boolean = false): Promise<AnnuityProductRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const where = activeOnly ? `WHERE IS_ACTIVE = 'Y'` : '';
      const res = await connection.execute<AnnuityProductRecord>(
        `SELECT
           ANN_PROD_ID, PROD_CODE, PROD_NAME, ANNUITY_TYPE, PAYOUT_MODES,
           MIN_ENTRY_AGE, MAX_ENTRY_AGE, MIN_PURCHASE_PRICE, MAX_PURCHASE_PRICE,
           MIN_DEFERMENT_YRS, MAX_DEFERMENT_YRS, GUARANTEE_PERIOD_YRS,
           BASE_ANNUITY_RATE_PCT, ESCALATION_RATE_PCT, JOINT_SURVIVOR_PCT,
           DEATH_BENEFIT_PCT, DISCOUNT_RATE_PCT, MORTALITY_LOADING_PCT,
           IS_ACTIVE, CREATED_BY, TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
         FROM MTBL_ANNUITY_PRODUCT
         ${where}
         ORDER BY ANN_PROD_ID ASC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async saveProduct(payload: any, appUser: string = 'ADMIN', existingCode?: string): Promise<AnnuityProductRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const prodCode = String(existingCode || payload.prodCode || '').trim().toUpperCase();
      const prodName = String(payload.prodName || '').trim();
      const annuityType = String(payload.annuityType || 'IMMEDIATE').trim().toUpperCase();

      if (!prodCode) throw new Error('Product Code is required.');
      if (!prodName) throw new Error('Product Name is required.');

      const binds = {
        prodCode,
        prodName,
        annuityType,
        payoutModes: String(payload.payoutModes || 'MONTHLY,QUARTERLY,SEMI_ANNUAL,ANNUAL').trim(),
        minEntryAge: Number(payload.minEntryAge ?? 40),
        maxEntryAge: Number(payload.maxEntryAge ?? 80),
        minPurchasePrice: Number(payload.minPurchasePrice ?? 10000),
        maxPurchasePrice: Number(payload.maxPurchasePrice ?? 50000000),
        minDefermentYrs: Number(payload.minDefermentYrs ?? 0),
        maxDefermentYrs: Number(payload.maxDefermentYrs ?? 20),
        guaranteePeriodYrs: Number(payload.guaranteePeriodYrs ?? 0),
        baseAnnuityRatePct: Number(payload.baseAnnuityRatePct ?? 6.5),
        escalationRatePct: Number(payload.escalationRatePct ?? 0),
        jointSurvivorPct: Number(payload.jointSurvivorPct ?? 0),
        deathBenefitPct: Number(payload.deathBenefitPct ?? 100),
        discountRatePct: Number(payload.discountRatePct ?? 5.5),
        mortalityLoadingPct: Number(payload.mortalityLoadingPct ?? 0),
        isActive: payload.isActive === 'N' ? 'N' : 'Y',
        appUser
      };

      if (existingCode) {
        await connection.execute(
          `UPDATE MTBL_ANNUITY_PRODUCT
           SET PROD_NAME             = :prodName,
               ANNUITY_TYPE          = :annuityType,
               PAYOUT_MODES          = :payoutModes,
               MIN_ENTRY_AGE         = :minEntryAge,
               MAX_ENTRY_AGE         = :maxEntryAge,
               MIN_PURCHASE_PRICE    = :minPurchasePrice,
               MAX_PURCHASE_PRICE    = :maxPurchasePrice,
               MIN_DEFERMENT_YRS     = :minDefermentYrs,
               MAX_DEFERMENT_YRS     = :maxDefermentYrs,
               GUARANTEE_PERIOD_YRS  = :guaranteePeriodYrs,
               BASE_ANNUITY_RATE_PCT = :baseAnnuityRatePct,
               ESCALATION_RATE_PCT   = :escalationRatePct,
               JOINT_SURVIVOR_PCT    = :jointSurvivorPct,
               DEATH_BENEFIT_PCT     = :deathBenefitPct,
               DISCOUNT_RATE_PCT     = :discountRatePct,
               MORTALITY_LOADING_PCT = :mortalityLoadingPct,
               IS_ACTIVE             = :isActive,
               MODIFIED_BY           = :appUser,
               MODIFIED_ON           = SYSDATE
           WHERE PROD_CODE = :prodCode`,
          binds,
          { autoCommit: true }
        );
      } else {
        await connection.execute(
          `INSERT INTO MTBL_ANNUITY_PRODUCT (
             ANN_PROD_ID, PROD_CODE, PROD_NAME, ANNUITY_TYPE, PAYOUT_MODES,
             MIN_ENTRY_AGE, MAX_ENTRY_AGE, MIN_PURCHASE_PRICE, MAX_PURCHASE_PRICE,
             MIN_DEFERMENT_YRS, MAX_DEFERMENT_YRS, GUARANTEE_PERIOD_YRS,
             BASE_ANNUITY_RATE_PCT, ESCALATION_RATE_PCT, JOINT_SURVIVOR_PCT,
             DEATH_BENEFIT_PCT, DISCOUNT_RATE_PCT, MORTALITY_LOADING_PCT,
             IS_ACTIVE, CREATED_BY, CREATED_ON
           ) VALUES (
             SEQ_ANN_PROD_ID.NEXTVAL, :prodCode, :prodName, :annuityType, :payoutModes,
             :minEntryAge, :maxEntryAge, :minPurchasePrice, :maxPurchasePrice,
             :minDefermentYrs, :maxDefermentYrs, :guaranteePeriodYrs,
             :baseAnnuityRatePct, :escalationRatePct, :jointSurvivorPct,
             :deathBenefitPct, :discountRatePct, :mortalityLoadingPct,
             :isActive, :appUser, SYSDATE
           )`,
          binds,
          { autoCommit: true }
        );
      }

      const list = await this.getProducts(false);
      return list.find((p) => p.PROD_CODE === prodCode)!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async deleteProduct(prodCode: string): Promise<void> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const chk = await connection.execute<{ CNT: number }>(
        `SELECT COUNT(1) AS CNT FROM T_ANNUITY_CONTRACT WHERE PROD_CODE = :prodCode`,
        { prodCode },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (Number(chk.rows?.[0]?.CNT || 0) > 0) {
        await connection.execute(
          `UPDATE MTBL_ANNUITY_PRODUCT SET IS_ACTIVE = 'N', MODIFIED_ON = SYSDATE WHERE PROD_CODE = :prodCode`,
          { prodCode },
          { autoCommit: true }
        );
      } else {
        await connection.execute(
          `DELETE FROM MTBL_ANNUITY_PRODUCT WHERE PROD_CODE = :prodCode`,
          { prodCode },
          { autoCommit: true }
        );
      }
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 2. ANNUITY QUOTE CALCULATOR (Calls PL/SQL PKG_ANNUITY_ENGINE.SP_CALC_ANNUITY_QUOTE)
  // =========================================================================

  async calculateQuote(payload: {
    prodCode: string;
    purchasePrice: number;
    age: number;
    defermentYears?: number;
    payoutFreq?: AnnuityPayoutFreq;
  }): Promise<AnnuityQuoteResult> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const prodCode = String(payload.prodCode || '').trim().toUpperCase();
      const purchasePrice = Number(payload.purchasePrice || 0);
      const age = Number(payload.age || 0);
      const defermentYears = Number(payload.defermentYears ?? 0);
      const payoutFreq = (String(payload.payoutFreq || 'MONTHLY').toUpperCase() as AnnuityPayoutFreq);

      const prodRes = await connection.execute<AnnuityProductRecord>(
        `SELECT * FROM MTBL_ANNUITY_PRODUCT WHERE PROD_CODE = :prodCode AND IS_ACTIVE = 'Y'`,
        { prodCode },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const prod = prodRes.rows?.[0];
      if (!prod) throw new Error(`Annuity product '${prodCode}' not found or inactive.`);

      if (age < prod.MIN_ENTRY_AGE || age > prod.MAX_ENTRY_AGE) {
        throw new Error(`Entry age must be between ${prod.MIN_ENTRY_AGE} and ${prod.MAX_ENTRY_AGE} years for ${prod.PROD_NAME}.`);
      }
      if (purchasePrice < prod.MIN_PURCHASE_PRICE || purchasePrice > prod.MAX_PURCHASE_PRICE) {
        throw new Error(
          `Purchase price must be between ${Number(prod.MIN_PURCHASE_PRICE).toLocaleString()} and ${Number(prod.MAX_PURCHASE_PRICE).toLocaleString()}.`
        );
      }
      if (defermentYears < prod.MIN_DEFERMENT_YRS || defermentYears > prod.MAX_DEFERMENT_YRS) {
        throw new Error(`Deferment period must be between ${prod.MIN_DEFERMENT_YRS} and ${prod.MAX_DEFERMENT_YRS} years.`);
      }

      const procRes = await connection.execute<any>(
        `BEGIN
           PKG_ANNUITY_ENGINE.SP_CALC_ANNUITY_QUOTE(
             p_prod_code          => :prodCode,
             p_purchase_price     => :purchasePrice,
             p_age                => :age,
             p_deferment_years    => :defermentYears,
             p_payout_freq        => :payoutFreq,
             p_effective_rate_pct => :effectiveRatePct,
             p_annual_annuity     => :annualAnnuity,
             p_installment_payout => :installmentPayout,
             p_death_benefit      => :deathBenefit,
             p_vesting_date       => :vestingDate
           );
         END;`,
        {
          prodCode,
          purchasePrice,
          age,
          defermentYears,
          payoutFreq,
          effectiveRatePct: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          annualAnnuity: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          installmentPayout: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          deathBenefit: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
          vestingDate: { dir: oracledb.BIND_OUT, type: oracledb.DATE }
        }
      );

      const out = procRes.outBinds || {};
      const vDate = out.vestingDate instanceof Date ? out.vestingDate.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);

      return {
        prodCode: prod.PROD_CODE,
        prodName: prod.PROD_NAME,
        annuityType: prod.ANNUITY_TYPE,
        purchasePrice,
        age,
        defermentYears,
        payoutFreq,
        effectiveRatePct: Number(out.effectiveRatePct || 0),
        annualAnnuityAmt: Number(out.annualAnnuity || 0),
        installmentPayoutAmt: Number(out.installmentPayout || 0),
        deathBenefitAmt: Number(out.deathBenefit || 0),
        vestingDate: vDate,
        guaranteePeriodYrs: Number(prod.GUARANTEE_PERIOD_YRS || 0),
        escalationRatePct: Number(prod.ESCALATION_RATE_PCT || 0)
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 3. ANNUITY TRANSACTIONS (Contracts + Payout Schedule + Disbursement + GL)
  // =========================================================================

  async getContracts(filters?: {
    status?: string;
    search?: string;
    custAuthId?: number;
    orgId?: number;
  }): Promise<AnnuityContractRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          CONTRACT_ID, CONTRACT_NO, PROD_CODE, PROD_NAME, ANNUITY_TYPE,
          SOURCE_CHANNEL, CUST_AUTH_ID, ORG_ID,
          ANNUITANT_NAME, TO_CHAR(ANNUITANT_DOB, 'YYYY-MM-DD') AS ANNUITANT_DOB,
          ANNUITANT_AGE, ANNUITANT_GENDER, JOINT_ANNUITANT_NAME, JOINT_ANNUITANT_AGE,
          NOMINEE_NAME, NOMINEE_RELATION, PURCHASE_PRICE, DEFERMENT_YEARS,
          TO_CHAR(VESTING_DATE, 'YYYY-MM-DD') AS VESTING_DATE,
          PAYOUT_FREQ, EFFECTIVE_RATE_PCT, ANNUAL_ANNUITY_AMT, INSTALLMENT_PAYOUT_AMT,
          GUARANTEE_PERIOD_YRS, ESCALATION_RATE_PCT, DEATH_BENEFIT_AMT,
          TOTAL_PAYOUTS_PAID, TO_CHAR(NEXT_PAYOUT_DATE, 'YYYY-MM-DD') AS NEXT_PAYOUT_DATE,
          BANK_NAME, IBAN, CONTRACT_STATUS, GL_PURCHASE_VOUCHER_NO, REMARKS,
          CREATED_BY, TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
        FROM T_ANNUITY_CONTRACT
        WHERE IS_ACTIVE = 'Y'
      `;
      const binds: Record<string, any> = {};

      if (filters?.custAuthId != null) {
        sql += ` AND CUST_AUTH_ID = :custAuthId`;
        binds.custAuthId = filters.custAuthId;
      }
      if (filters?.orgId != null) {
        sql += ` AND ORG_ID = :orgId`;
        binds.orgId = filters.orgId;
      }
      if (filters?.status && filters.status !== 'ALL') {
        sql += ` AND CONTRACT_STATUS = :status`;
        binds.status = filters.status;
      }
      if (filters?.search && filters.search.trim()) {
        sql += ` AND (
          UPPER(CONTRACT_NO) LIKE UPPER(:search) OR
          UPPER(ANNUITANT_NAME) LIKE UPPER(:search) OR
          UPPER(PROD_CODE) LIKE UPPER(:search) OR
          UPPER(PROD_NAME) LIKE UPPER(:search)
        )`;
        binds.search = `%${filters.search.trim()}%`;
      }

      sql += ` ORDER BY CONTRACT_ID DESC`;
      const res = await connection.execute<AnnuityContractRecord>(sql, binds, {
        outFormat: oracledb.OUT_FORMAT_OBJECT
      });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async createContract(
    payload: {
      prodCode: string;
      annuitantName: string;
      annuitantDob?: string;
      annuitantAge: number;
      annuitantGender?: 'M' | 'F' | 'O';
      jointAnnuitantName?: string;
      jointAnnuitantAge?: number;
      nomineeName?: string;
      nomineeRelation?: string;
      purchasePrice: number;
      defermentYears?: number;
      payoutFreq?: AnnuityPayoutFreq;
      bankName?: string;
      iban?: string;
      remarks?: string;
      sourceChannel?: 'CORE' | 'B2B' | 'B2C';
      custAuthId?: number | null;
      orgId?: number | null;
    },
    appUser: string = 'ADMIN'
  ): Promise<{ contract: AnnuityContractRecord; glVoucherNo: string }> {
    // 1. Validate & calculate quote via PL/SQL SP_CALC_ANNUITY_QUOTE
    const quote = await this.calculateQuote({
      prodCode: payload.prodCode,
      purchasePrice: Number(payload.purchasePrice),
      age: Number(payload.annuitantAge),
      defermentYears: Number(payload.defermentYears ?? 0),
      payoutFreq: payload.payoutFreq || 'MONTHLY'
    });

    if (!payload.annuitantName || !String(payload.annuitantName).trim()) {
      throw new Error('Annuitant Name is required.');
    }

    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const seqRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_ANN_CONT_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const contractId = Number(seqRes.rows?.[0]?.NEXTVAL || 10001);
      const d = new Date();
      const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
      const contractNo = `ANN-${ym}-${String(contractId).padStart(5, '0')}`;
      const glVoucherNo = await nextVoucherNo(connection, 'ANQ');
      const status: AnnuityContractStatus = quote.defermentYears > 0 ? 'DEFERRED' : 'IN_PAYOUT';

      await connection.execute(
        `INSERT INTO T_ANNUITY_CONTRACT (
           CONTRACT_ID, CONTRACT_NO, PROD_CODE, PROD_NAME, ANNUITY_TYPE,
           SOURCE_CHANNEL, CUST_AUTH_ID, ORG_ID,
           ANNUITANT_NAME, ANNUITANT_DOB, ANNUITANT_AGE, ANNUITANT_GENDER,
           JOINT_ANNUITANT_NAME, JOINT_ANNUITANT_AGE, NOMINEE_NAME, NOMINEE_RELATION,
           PURCHASE_PRICE, DEFERMENT_YEARS, VESTING_DATE, PAYOUT_FREQ,
           EFFECTIVE_RATE_PCT, ANNUAL_ANNUITY_AMT, INSTALLMENT_PAYOUT_AMT,
           GUARANTEE_PERIOD_YRS, ESCALATION_RATE_PCT, DEATH_BENEFIT_AMT,
           TOTAL_PAYOUTS_PAID, BANK_NAME, IBAN, CONTRACT_STATUS,
           GL_PURCHASE_VOUCHER_NO, REMARKS, IS_ACTIVE, CREATED_BY, CREATED_ON
         ) VALUES (
           :contractId, :contractNo, :prodCode, :prodName, :annuityType,
           :sourceChannel, :custAuthId, :orgId,
           :annuitantName, CASE WHEN :annuitantDob IS NOT NULL THEN TO_DATE(:annuitantDob, 'YYYY-MM-DD') ELSE NULL END,
           :annuitantAge, :annuitantGender,
           :jointName, :jointAge, :nomineeName, :nomineeRelation,
           :purchasePrice, :defermentYears, TO_DATE(:vestingDate, 'YYYY-MM-DD'), :payoutFreq,
           :effectiveRatePct, :annualAnnuityAmt, :installmentPayoutAmt,
           :guaranteePeriodYrs, :escalationRatePct, :deathBenefitAmt,
           0, :bankName, :iban, :status,
           :glVoucherNo, :remarks, 'Y', :appUser, SYSDATE
         )`,
        {
          contractId,
          contractNo,
          prodCode: quote.prodCode,
          prodName: quote.prodName,
          annuityType: quote.annuityType,
          sourceChannel: payload.sourceChannel || 'CORE',
          custAuthId: payload.custAuthId ?? null,
          orgId: payload.orgId ?? null,
          annuitantName: String(payload.annuitantName).trim(),
          annuitantDob: payload.annuitantDob ? payload.annuitantDob.slice(0, 10) : null,
          annuitantAge: quote.age,
          annuitantGender: payload.annuitantGender || 'M',
          jointName: payload.jointAnnuitantName?.trim() || null,
          jointAge: payload.jointAnnuitantAge ? Number(payload.jointAnnuitantAge) : null,
          nomineeName: payload.nomineeName?.trim() || null,
          nomineeRelation: payload.nomineeRelation?.trim() || null,
          purchasePrice: quote.purchasePrice,
          defermentYears: quote.defermentYears,
          vestingDate: quote.vestingDate,
          payoutFreq: quote.payoutFreq,
          effectiveRatePct: quote.effectiveRatePct,
          annualAnnuityAmt: quote.annualAnnuityAmt,
          installmentPayoutAmt: quote.installmentPayoutAmt,
          guaranteePeriodYrs: quote.guaranteePeriodYrs,
          escalationRatePct: quote.escalationRatePct,
          deathBenefitAmt: quote.deathBenefitAmt,
          bankName: payload.bankName?.trim() || null,
          iban: payload.iban?.trim() || null,
          status,
          glVoucherNo,
          remarks: payload.remarks?.trim() || null,
          appUser
        },
        { autoCommit: false }
      );

      // 2. Post balanced GL Purchase Consideration Entry
      await postAnnuityGlPair(
        connection,
        glVoucherNo,
        'ANNUITY_PURCHASE',
        contractNo,
        '1101-BANK-CLEARING',
        'Cash / Bank Collections Clearing Account',
        '4105-ANNUITY-CONSIDERATION',
        'Annuity Purchase Consideration Received',
        quote.purchasePrice,
        `Annuity purchase consideration for ${contractNo} (${payload.annuitantName})`,
        appUser
      );

      // 3. Generate scheduled payouts via PL/SQL SP_GENERATE_PAYOUT_SCHEDULE
      await connection.execute(
        `BEGIN PKG_ANNUITY_ENGINE.SP_GENERATE_PAYOUT_SCHEDULE(:contractId, :appUser); END;`,
        { contractId, appUser },
        { autoCommit: false }
      );

      await connection.commit();

      const list = await this.getContracts({ search: contractNo });
      return { contract: list.find((c) => c.CONTRACT_NO === contractNo)!, glVoucherNo };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getContractPayouts(contractNo: string): Promise<AnnuityPayoutRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<AnnuityPayoutRecord>(
        `SELECT
           PAYOUT_ID, PAYOUT_NO, CONTRACT_ID, CONTRACT_NO, INSTALLMENT_NO,
           TO_CHAR(DUE_DATE, 'YYYY-MM-DD') AS DUE_DATE,
           TO_CHAR(PAID_DATE, 'YYYY-MM-DD') AS PAID_DATE,
           GROSS_PAYOUT_AMT, TAX_DEDUCTED_AMT, NET_PAYOUT_AMT,
           PAY_MODE, PAYMENT_REF_NO, GL_VOUCHER_NO, PAYOUT_STATUS
         FROM T_ANNUITY_PAYOUT
         WHERE CONTRACT_NO = :contractNo
         ORDER BY INSTALLMENT_NO ASC`,
        { contractNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async disbursePayout(
    payoutId: number,
    payload: { payMode?: string; paymentRefNo?: string; taxDeductedAmt?: number },
    appUser: string = 'ADMIN'
  ): Promise<{ payout: AnnuityPayoutRecord; glVoucherNo: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const pRes = await connection.execute<any>(
        `SELECT p.PAYOUT_ID, p.PAYOUT_NO, p.CONTRACT_ID, p.CONTRACT_NO, p.GROSS_PAYOUT_AMT, p.PAYOUT_STATUS,
                c.ANNUITANT_NAME, c.CONTRACT_STATUS
         FROM T_ANNUITY_PAYOUT p
         INNER JOIN T_ANNUITY_CONTRACT c ON c.CONTRACT_ID = p.CONTRACT_ID
         WHERE p.PAYOUT_ID = :payoutId`,
        { payoutId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const row = pRes.rows?.[0];
      if (!row) throw new Error('Annuity payout installment not found.');
      if (row.PAYOUT_STATUS === 'PAID') throw new Error(`Payout ${row.PAYOUT_NO} has already been disbursed.`);
      if (!['IN_PAYOUT', 'DEFERRED'].includes(row.CONTRACT_STATUS)) {
        throw new Error(`Cannot disburse payout for contract in '${row.CONTRACT_STATUS}' status.`);
      }

      const gross = Number(row.GROSS_PAYOUT_AMT || 0);
      const tax = Math.max(0, Math.min(gross, Number(payload.taxDeductedAmt || 0)));
      const net = Math.round((gross - tax) * 100) / 100;
      const glVoucherNo = await nextVoucherNo(connection, 'ANP');
      const payMode = String(payload.payMode || 'BANK_TRANSFER').trim();
      const payRef = payload.paymentRefNo?.trim() || glVoucherNo;

      await connection.execute(
        `UPDATE T_ANNUITY_PAYOUT
         SET PAYOUT_STATUS    = 'PAID',
             PAID_DATE        = SYSDATE,
             TAX_DEDUCTED_AMT = :tax,
             NET_PAYOUT_AMT   = :net,
             PAY_MODE         = :payMode,
             PAYMENT_REF_NO   = :payRef,
             GL_VOUCHER_NO    = :glVoucherNo
         WHERE PAYOUT_ID = :payoutId`,
        { tax, net, payMode, payRef, glVoucherNo, payoutId },
        { autoCommit: false }
      );

      // Update contract totals & next payout date
      await connection.execute(
        `UPDATE T_ANNUITY_CONTRACT
         SET TOTAL_PAYOUTS_PAID = NVL(TOTAL_PAYOUTS_PAID, 0) + :gross,
             CONTRACT_STATUS    = 'IN_PAYOUT',
             NEXT_PAYOUT_DATE   = (SELECT MIN(DUE_DATE) FROM T_ANNUITY_PAYOUT WHERE CONTRACT_ID = :contractId AND PAYOUT_STATUS = 'DUE'),
             MODIFIED_BY        = :appUser,
             MODIFIED_ON        = SYSDATE
         WHERE CONTRACT_ID = :contractId`,
        { gross, contractId: row.CONTRACT_ID, appUser },
        { autoCommit: false }
      );

      // Post balanced GL payout disbursement entry
      await postAnnuityGlPair(
        connection,
        glVoucherNo,
        'ANNUITY_PAYOUT',
        row.PAYOUT_NO,
        '5105-ANNUITY-BENEFIT-PAYOUT',
        'Annuity Benefit Payout Expense',
        '1101-BANK-CLEARING',
        'Cash / Bank Disbursement Account',
        net,
        `Annuity payout ${row.PAYOUT_NO} for ${row.CONTRACT_NO} (${row.ANNUITANT_NAME})`,
        appUser
      );

      await connection.commit();
      const payouts = await this.getContractPayouts(row.CONTRACT_NO);
      return { payout: payouts.find((x) => x.PAYOUT_ID === payoutId)!, glVoucherNo };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async updateContractStatus(
    contractNo: string,
    status: AnnuityContractStatus,
    remarks: string,
    appUser: string = 'ADMIN'
  ): Promise<AnnuityContractRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `UPDATE T_ANNUITY_CONTRACT
         SET CONTRACT_STATUS = :status,
             REMARKS = NVL(:remarks, REMARKS),
             MODIFIED_BY = :appUser,
             MODIFIED_ON = SYSDATE
         WHERE CONTRACT_NO = :contractNo AND IS_ACTIVE = 'Y'`,
        { status, remarks: remarks?.trim() || null, appUser, contractNo },
        { autoCommit: true }
      );
      const list = await this.getContracts({ search: contractNo });
      const found = list.find((c) => c.CONTRACT_NO === contractNo);
      if (!found) throw new Error(`Contract '${contractNo}' not found.`);
      return found;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 4. ACTUARIAL VALUATION REPORTS (Calls PL/SQL PKG_ANNUITY_ENGINE.SP_RUN_ANNUITY_VALUATION)
  // =========================================================================

  async runValuation(
    payload: {
      valuationDate?: string;
      discountRatePct?: number;
      mortalityBasis?: string;
      inflationRatePct?: number;
    },
    appUser: string = 'ADMIN'
  ): Promise<{ run: AnnuityValuationRunRecord; details: AnnuityValuationDetailRecord[] }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const valDate = payload.valuationDate ? payload.valuationDate.slice(0, 10) : new Date().toISOString().slice(0, 10);
      const discountRatePct = Number(payload.discountRatePct ?? 5.5);
      const mortalityBasis = String(payload.mortalityBasis || 'IALM_2012_14_ANNUITANT').trim();
      const inflationRatePct = Number(payload.inflationRatePct ?? 0);

      const procRes = await connection.execute<any>(
        `BEGIN
           PKG_ANNUITY_ENGINE.SP_RUN_ANNUITY_VALUATION(
             p_val_date           => TO_DATE(:valDate, 'YYYY-MM-DD'),
             p_discount_rate_pct  => :discountRatePct,
             p_mortality_basis    => :mortalityBasis,
             p_inflation_rate_pct => :inflationRatePct,
             p_app_user           => :appUser,
             p_val_run_id         => :valRunId
           );
         END;`,
        {
          valDate,
          discountRatePct,
          mortalityBasis,
          inflationRatePct,
          appUser,
          valRunId: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        },
        { autoCommit: true }
      );

      const valRunId = Number(procRes.outBinds?.valRunId);
      return await this.getValuationById(valRunId);
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getValuationRuns(): Promise<AnnuityValuationRunRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<AnnuityValuationRunRecord>(
        `SELECT
           VAL_RUN_ID, VAL_RUN_NO, TO_CHAR(VALUATION_DATE, 'YYYY-MM-DD') AS VALUATION_DATE,
           DISCOUNT_RATE_PCT, MORTALITY_BASIS, INFLATION_RATE_PCT,
           TOTAL_CONTRACTS, TOTAL_PURCHASE_CORPUS, TOTAL_ANNUAL_LIABILITY,
           MATHEMATICAL_RESERVE, STATUTORY_RESERVE, SOLVENCY_MARGIN,
           RUN_BY, TO_CHAR(RUN_ON, 'YYYY-MM-DD HH24:MI:SS') AS RUN_ON
         FROM T_ANNUITY_VALUATION_RUN
         ORDER BY VAL_RUN_ID DESC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getValuationById(valRunId: number): Promise<{
    run: AnnuityValuationRunRecord;
    details: AnnuityValuationDetailRecord[];
  }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const runRes = await connection.execute<AnnuityValuationRunRecord>(
        `SELECT
           VAL_RUN_ID, VAL_RUN_NO, TO_CHAR(VALUATION_DATE, 'YYYY-MM-DD') AS VALUATION_DATE,
           DISCOUNT_RATE_PCT, MORTALITY_BASIS, INFLATION_RATE_PCT,
           TOTAL_CONTRACTS, TOTAL_PURCHASE_CORPUS, TOTAL_ANNUAL_LIABILITY,
           MATHEMATICAL_RESERVE, STATUTORY_RESERVE, SOLVENCY_MARGIN,
           RUN_BY, TO_CHAR(RUN_ON, 'YYYY-MM-DD HH24:MI:SS') AS RUN_ON
         FROM T_ANNUITY_VALUATION_RUN
         WHERE VAL_RUN_ID = :valRunId`,
        { valRunId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const run = runRes.rows?.[0];
      if (!run) throw new Error(`Valuation run #${valRunId} not found.`);

      const dtlRes = await connection.execute<AnnuityValuationDetailRecord>(
        `SELECT
           VAL_DTL_ID, VAL_RUN_ID, CONTRACT_ID, CONTRACT_NO, ANNUITANT_NAME,
           PROD_CODE, ANNUITY_TYPE, CURRENT_AGE, REMAINING_LIFE_EXP_YRS,
           ANNUAL_ANNUITY_AMT, PV_FUTURE_PAYOUTS, PV_DEATH_BENEFIT,
           MATHEMATICAL_RESERVE, STATUTORY_RESERVE
         FROM T_ANNUITY_VALUATION_DETAIL
         WHERE VAL_RUN_ID = :valRunId
         ORDER BY CONTRACT_ID ASC`,
        { valRunId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      return { run, details: dtlRes.rows || [] };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  }
};
