import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';
import { annuityRepository } from './annuityRepository';

async function nextSeqCode(connection: oracledb.Connection, seqName: string, prefix: string): Promise<{ id: number; code: string }> {
  const res = await connection.execute<{ NEXTVAL: number }>(
    `SELECT ${seqName}.NEXTVAL AS NEXTVAL FROM DUAL`,
    {},
    { outFormat: oracledb.OUT_FORMAT_OBJECT }
  );
  const id = Number(res.rows?.[0]?.NEXTVAL || 10001);
  const d = new Date();
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
  return { id, code: `${prefix}-${ym}-${String(id).padStart(5, '0')}` };
}

export const annuityLifecycleRepository = {
  // =========================================================================
  // 1. CUSTOMER REGISTRATION (T_ANNUITY_CUSTOMER)
  // =========================================================================
  async getCustomers(search?: string): Promise<any[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          CUST_ID, CUSTOMER_CODE, FULL_NAME,
          TO_CHAR(DOB, 'YYYY-MM-DD') AS DOB,
          AGE, GENDER, NATIONAL_ID, MOBILE, EMAIL,
          ADDRESS, CITY, BANK_NAME, IBAN, KYC_STATUS,
          CREATED_BY, TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
        FROM T_ANNUITY_CUSTOMER
        WHERE IS_ACTIVE = 'Y'
      `;
      const binds: Record<string, any> = {};
      if (search && search.trim()) {
        sql += ` AND (UPPER(CUSTOMER_CODE) LIKE UPPER(:s) OR UPPER(FULL_NAME) LIKE UPPER(:s) OR UPPER(NATIONAL_ID) LIKE UPPER(:s))`;
        binds.s = `%${search.trim()}%`;
      }
      sql += ` ORDER BY CUST_ID DESC`;
      const res = await connection.execute(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async createCustomer(payload: any, appUser: string = 'ADMIN'): Promise<any> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const fullName = String(payload.fullName || '').trim();
      const dob = String(payload.dob || '').slice(0, 10);
      const address = String(payload.address || '').trim();
      if (!fullName) throw new Error('Customer Full Name is required.');
      if (!dob) throw new Error('Date of Birth is required.');
      if (!address) throw new Error('Address is required.');

      const birthYear = new Date(dob).getFullYear();
      const age = Math.max(18, Math.min(95, new Date().getFullYear() - birthYear));
      const { id: custId } = await nextSeqCode(connection, 'SEQ_ANN_CUST_ID', 'ACUST');
      const customerCode = String(payload.customerCode || '').trim().toUpperCase() || `ACUST-${String(custId).padStart(5, '0')}`;

      await connection.execute(
        `INSERT INTO T_ANNUITY_CUSTOMER (
           CUST_ID, CUSTOMER_CODE, FULL_NAME, DOB, AGE, GENDER, NATIONAL_ID,
           MOBILE, EMAIL, ADDRESS, CITY, BANK_NAME, IBAN, KYC_STATUS, IS_ACTIVE, CREATED_BY, CREATED_ON
         ) VALUES (
           :custId, :customerCode, :fullName, TO_DATE(:dob, 'YYYY-MM-DD'), :age, :gender, :nationalId,
           :mobile, :email, :address, :city, :bankName, :iban, 'VERIFIED', 'Y', :appUser, SYSDATE
         )`,
        {
          custId,
          customerCode,
          fullName,
          dob,
          age,
          gender: payload.gender || 'M',
          nationalId: payload.nationalId?.trim() || null,
          mobile: payload.mobile?.trim() || null,
          email: payload.email?.trim() || null,
          address,
          city: payload.city?.trim() || null,
          bankName: payload.bankName?.trim() || null,
          iban: payload.iban?.trim() || null,
          appUser
        },
        { autoCommit: true }
      );

      const list = await this.getCustomers(customerCode);
      return list.find((c) => c.CUSTOMER_CODE === customerCode)!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 2, 3, 4. ANNUITY PROPOSAL + ANNUITY OPTIONS + QUOTATION (T_ANNUITY_PROPOSAL)
  // =========================================================================
  async getProposals(status?: string): Promise<any[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          ANN_PROP_ID, ANN_PROP_NO, CUST_ID, CUSTOMER_CODE, CUSTOMER_NAME,
          PROD_CODE, PROD_NAME, ANNUITY_TYPE, ANNUITY_OPTION,
          PURCHASE_PRICE, DEFERMENT_YEARS, PAYOUT_FREQ,
          JOINT_ANNUITANT_NAME, TO_CHAR(JOINT_ANNUITANT_DOB, 'YYYY-MM-DD') AS JOINT_ANNUITANT_DOB,
          JOINT_ANNUITANT_AGE, GUARANTEE_PERIOD_YRS, ROP_PCT,
          QUOTATION_NO, ANNUITY_RATE_PCT, ANNUAL_INCOME_AMT, MONTHLY_INCOME_AMT,
          INSTALLMENT_AMT, DEATH_BENEFIT_AMT, TO_CHAR(VESTING_DATE, 'YYYY-MM-DD') AS VESTING_DATE,
          PAYMENT_STATUS, PAYMENT_METHOD, TRANSACTION_REF,
          TO_CHAR(PAYMENT_DATE, 'YYYY-MM-DD') AS PAYMENT_DATE, RECEIPT_NO, GL_RECEIPT_VOUCHER_NO,
          PROPOSAL_STATUS, ISSUED_CONTRACT_NO, TO_CHAR(COMMENCEMENT_DATE, 'YYYY-MM-DD') AS COMMENCEMENT_DATE,
          CREATED_BY, TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
        FROM T_ANNUITY_PROPOSAL
        WHERE IS_ACTIVE = 'Y'
      `;
      const binds: Record<string, any> = {};
      if (status && status !== 'ALL') {
        sql += ` AND PROPOSAL_STATUS = :status`;
        binds.status = status;
      }
      sql += ` ORDER BY ANN_PROP_ID DESC`;
      const res = await connection.execute(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async createProposalWithQuote(payload: any, appUser: string = 'ADMIN'): Promise<any> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const custId = Number(payload.custId);
      if (!custId) throw new Error('Registered Customer is required.');

      const custRes = await connection.execute<any>(
        `SELECT CUST_ID, CUSTOMER_CODE, FULL_NAME, AGE, GENDER FROM T_ANNUITY_CUSTOMER WHERE CUST_ID = :custId AND IS_ACTIVE = 'Y'`,
        { custId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const cust = custRes.rows?.[0];
      if (!cust) throw new Error('Selected customer not found.');

      const prodCode = String(payload.prodCode || '').trim().toUpperCase();
      const purchasePrice = Number(payload.purchasePrice || 0);
      const defermentYears = Number(payload.defermentYears ?? 0);
      const payoutFreq = (String(payload.payoutFreq || 'MONTHLY').toUpperCase() as any);
      const annuityOption = String(payload.annuityOption || 'LIFE_ONLY').trim().toUpperCase();

      // Calculate authoritative quotation via PL/SQL SP_CALC_ANNUITY_QUOTE
      const quote = await annuityRepository.calculateQuote({
        prodCode,
        purchasePrice,
        age: Number(cust.AGE),
        defermentYears,
        payoutFreq
      });

      // Option-based adjustments (Life Only vs Joint Life vs ROP vs Period Certain)
      let ropPct = 0;
      let deathBenefit = 0;
      let guaranteeYrs = Number(payload.guaranteePeriodYrs ?? quote.guaranteePeriodYrs ?? 0);
      let optionFactor = 1.0;

      if (annuityOption === 'RETURN_OF_PURCHASE_PRICE') {
        ropPct = 100;
        deathBenefit = purchasePrice;
        optionFactor = 0.92;
      } else if (annuityOption === 'JOINT_LIFE') {
        ropPct = Number(payload.ropPct ?? 100);
        deathBenefit = Math.round(purchasePrice * (ropPct / 100) * 100) / 100;
        optionFactor = 0.90;
      } else if (annuityOption === 'PERIOD_CERTAIN') {
        guaranteeYrs = Math.max(5, guaranteeYrs || 10);
        deathBenefit = 0;
        optionFactor = 0.96;
      } else {
        // LIFE_ONLY
        ropPct = 0;
        deathBenefit = 0;
        optionFactor = 1.0;
      }

      const annuityRatePct = Math.round(quote.effectiveRatePct * optionFactor * 1000) / 1000;
      const annualIncome = Math.round(purchasePrice * (annuityRatePct / 100) * 100) / 100;
      const monthlyIncome = Math.round((annualIncome * 0.98) / 12 * 100) / 100;
      const modalDiv = payoutFreq === 'ANNUAL' ? 1 : payoutFreq === 'SEMI_ANNUAL' ? 2 : payoutFreq === 'QUARTERLY' ? 4 : 12;
      const modalFactor = payoutFreq === 'ANNUAL' ? 1 : payoutFreq === 'SEMI_ANNUAL' ? 0.99 : payoutFreq === 'QUARTERLY' ? 0.985 : 0.98;
      const installmentAmt = Math.round(((annualIncome * modalFactor) / modalDiv) * 100) / 100;

      const { id: propId, code: propNo } = await nextSeqCode(connection, 'SEQ_ANN_PROP_ID', 'ANPR');
      const quotationNo = `ANQT-${propNo.slice(5)}`;

      await connection.execute(
        `INSERT INTO T_ANNUITY_PROPOSAL (
           ANN_PROP_ID, ANN_PROP_NO, CUST_ID, CUSTOMER_CODE, CUSTOMER_NAME,
           PROD_CODE, PROD_NAME, ANNUITY_TYPE, ANNUITY_OPTION,
           PURCHASE_PRICE, DEFERMENT_YEARS, PAYOUT_FREQ,
           JOINT_ANNUITANT_NAME, JOINT_ANNUITANT_AGE, GUARANTEE_PERIOD_YRS, ROP_PCT,
           QUOTATION_NO, ANNUITY_RATE_PCT, ANNUAL_INCOME_AMT, MONTHLY_INCOME_AMT,
           INSTALLMENT_AMT, DEATH_BENEFIT_AMT, VESTING_DATE,
           PAYMENT_STATUS, PROPOSAL_STATUS, IS_ACTIVE, CREATED_BY, CREATED_ON
         ) VALUES (
           :propId, :propNo, :custId, :customerCode, :customerName,
           :prodCode, :prodName, :annuityType, :annuityOption,
           :purchasePrice, :defermentYears, :payoutFreq,
           :jointName, :jointAge, :guaranteeYrs, :ropPct,
           :quotationNo, :annuityRatePct, :annualIncome, :monthlyIncome,
           :installmentAmt, :deathBenefit, TO_DATE(:vestingDate, 'YYYY-MM-DD'),
           'PENDING', 'QUOTED', 'Y', :appUser, SYSDATE
         )`,
        {
          propId,
          propNo,
          custId,
          customerCode: cust.CUSTOMER_CODE,
          customerName: cust.FULL_NAME,
          prodCode: quote.prodCode,
          prodName: quote.prodName,
          annuityType: quote.annuityType,
          annuityOption,
          purchasePrice,
          defermentYears,
          payoutFreq,
          jointName: payload.jointAnnuitantName?.trim() || null,
          jointAge: payload.jointAnnuitantAge ? Number(payload.jointAnnuitantAge) : null,
          guaranteeYrs,
          ropPct,
          quotationNo,
          annuityRatePct,
          annualIncome,
          monthlyIncome,
          installmentAmt,
          deathBenefit,
          vestingDate: quote.vestingDate,
          appUser
        },
        { autoCommit: true }
      );

      const list = await this.getProposals();
      return list.find((p) => p.ANN_PROP_NO === propNo)!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 5. PAYMENT COLLECTION (Method, Transaction Ref, Receipt + GL)
  // =========================================================================
  async collectProposalPayment(
    propNo: string,
    payload: { paymentMethod: string; transactionRef: string; paymentDate?: string },
    appUser: string = 'ADMIN'
  ): Promise<any> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const pRes = await connection.execute<any>(
        `SELECT * FROM T_ANNUITY_PROPOSAL WHERE ANN_PROP_NO = :propNo AND IS_ACTIVE = 'Y'`,
        { propNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const prop = pRes.rows?.[0];
      if (!prop) throw new Error(`Annuity Proposal '${propNo}' not found.`);
      if (prop.PAYMENT_STATUS === 'COLLECTED') throw new Error(`Payment already collected for '${propNo}'.`);

      const method = String(payload.paymentMethod || 'BANK_TRANSFER').trim();
      const txnRef = String(payload.transactionRef || '').trim();
      if (!txnRef) throw new Error('Transaction Reference is required.');
      const payDate = payload.paymentDate ? payload.paymentDate.slice(0, 10) : new Date().toISOString().slice(0, 10);

      const { code: receiptNo } = await nextSeqCode(connection, 'SEQ_RECEIPT_ID', 'ANR');
      const { code: glVoucherNo } = await nextSeqCode(connection, 'SEQ_VOUCHER_ID', 'ANQ');

      await connection.execute(
        `UPDATE T_ANNUITY_PROPOSAL
         SET PAYMENT_STATUS        = 'COLLECTED',
             PAYMENT_METHOD        = :method,
             TRANSACTION_REF       = :txnRef,
             PAYMENT_DATE          = TO_DATE(:payDate, 'YYYY-MM-DD'),
             RECEIPT_NO            = :receiptNo,
             GL_RECEIPT_VOUCHER_NO = :glVoucherNo,
             PROPOSAL_STATUS       = 'PAYMENT_COLLECTED'
         WHERE ANN_PROP_NO = :propNo`,
        { method, txnRef, payDate, receiptNo, glVoucherNo, propNo },
        { autoCommit: false }
      );

      // Post balanced GL Purchase Consideration entries
      const amt = Math.round(Number(prop.PURCHASE_PRICE || 0) * 100) / 100;
      const glSql = `
        INSERT INTO T_GL_JOURNAL_ENTRY (
          ENTRY_ID, JOURNAL_VOUCHER_NO, VOUCHER_DATE, TXN_SOURCE, SOURCE_REF_NO,
          GL_ACCOUNT_CODE, GL_ACCOUNT_NAME, DR_CR_FLAG, AMOUNT, NARRATION, CREATED_BY, CREATED_ON
        ) VALUES (
          SEQ_VOUCHER_ID.NEXTVAL, :vNo, SYSDATE, 'ANNUITY_PURCHASE', :refNo,
          :code, :name, :dc, :amt, :narr, :u, SYSDATE
        )
      `;
      const narr = `Annuity Purchase Receipt ${receiptNo} for ${propNo} (${prop.CUSTOMER_NAME}) Ref: ${txnRef}`;
      await connection.execute(glSql, { vNo: glVoucherNo, refNo: receiptNo, code: '1101-BANK-CLEARING', name: 'Cash / Bank Collections Clearing Account', dc: 'D', amt, narr, u: appUser }, { autoCommit: false });
      await connection.execute(glSql, { vNo: glVoucherNo, refNo: receiptNo, code: '4105-ANNUITY-CONSIDERATION', name: 'Annuity Purchase Consideration Received', dc: 'C', amt, narr, u: appUser }, { autoCommit: false });

      await connection.commit();
      const list = await this.getProposals();
      return list.find((p) => p.ANN_PROP_NO === propNo)!;
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 6. POLICY ISSUANCE (Policy Number, Commencement Date -> T_ANNUITY_CONTRACT + Schedule)
  // =========================================================================
  async issuePolicyFromProposal(
    propNo: string,
    payload: { commencementDate?: string },
    appUser: string = 'ADMIN'
  ): Promise<{ proposal: any; contractNo: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const pRes = await connection.execute<any>(
        `SELECT p.*, c.DOB, c.AGE, c.GENDER, c.BANK_NAME, c.IBAN
         FROM T_ANNUITY_PROPOSAL p
         INNER JOIN T_ANNUITY_CUSTOMER c ON c.CUST_ID = p.CUST_ID
         WHERE p.ANN_PROP_NO = :propNo AND p.IS_ACTIVE = 'Y'`,
        { propNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const prop = pRes.rows?.[0];
      if (!prop) throw new Error(`Annuity Proposal '${propNo}' not found.`);
      if (prop.PROPOSAL_STATUS === 'ISSUED') throw new Error(`Policy '${prop.ISSUED_CONTRACT_NO}' already issued for '${propNo}'.`);
      if (prop.PAYMENT_STATUS !== 'COLLECTED') throw new Error('Purchase price payment must be collected before Policy Issuance.');

      const commencementDate = payload.commencementDate ? payload.commencementDate.slice(0, 10) : new Date().toISOString().slice(0, 10);
      const { id: contractId, code: contractNo } = await nextSeqCode(connection, 'SEQ_ANN_CONT_ID', 'ANN');
      const status = Number(prop.DEFERMENT_YEARS || 0) > 0 ? 'DEFERRED' : 'IN_PAYOUT';

      await connection.execute(
        `INSERT INTO T_ANNUITY_CONTRACT (
           CONTRACT_ID, CONTRACT_NO, PROD_CODE, PROD_NAME, ANNUITY_TYPE, ANNUITY_OPTION,
           SOURCE_CHANNEL, ANNUITANT_NAME, ANNUITANT_DOB, ANNUITANT_AGE, ANNUITANT_GENDER,
           JOINT_ANNUITANT_NAME, JOINT_ANNUITANT_AGE, PURCHASE_PRICE, DEFERMENT_YEARS,
           VESTING_DATE, COMMENCEMENT_DATE, PAYOUT_FREQ, EFFECTIVE_RATE_PCT,
           ANNUAL_ANNUITY_AMT, INSTALLMENT_PAYOUT_AMT, GUARANTEE_PERIOD_YRS,
           ESCALATION_RATE_PCT, DEATH_BENEFIT_AMT, TOTAL_PAYOUTS_PAID,
           BANK_NAME, IBAN, CONTRACT_STATUS, GL_PURCHASE_VOUCHER_NO,
           IS_ACTIVE, CREATED_BY, CREATED_ON
         ) VALUES (
           :contractId, :contractNo, :prodCode, :prodName, :annuityType, :annuityOption,
           'CORE', :annuitantName, :dob, :age, :gender,
           :jointName, :jointAge, :purchasePrice, :defermentYears,
           NVL(:vestingDate, TO_DATE(:commencementDate, 'YYYY-MM-DD')),
           TO_DATE(:commencementDate, 'YYYY-MM-DD'), :payoutFreq, :ratePct,
           :annualAmt, :installmentAmt, :guaranteeYrs,
           0, :deathBenefitAmt, 0,
           :bankName, :iban, :status, :glVoucherNo,
           'Y', :appUser, SYSDATE
         )`,
        {
          contractId,
          contractNo,
          prodCode: prop.PROD_CODE,
          prodName: prop.PROD_NAME,
          annuityType: prop.ANNUITY_TYPE,
          annuityOption: prop.ANNUITY_OPTION,
          annuitantName: prop.CUSTOMER_NAME,
          dob: prop.DOB || null,
          age: Number(prop.AGE),
          gender: prop.GENDER || 'M',
          jointName: prop.JOINT_ANNUITANT_NAME || null,
          jointAge: prop.JOINT_ANNUITANT_AGE || null,
          purchasePrice: Number(prop.PURCHASE_PRICE),
          defermentYears: Number(prop.DEFERMENT_YEARS || 0),
          vestingDate: prop.VESTING_DATE || null,
          commencementDate,
          payoutFreq: prop.PAYOUT_FREQ,
          ratePct: Number(prop.ANNUITY_RATE_PCT),
          annualAmt: Number(prop.ANNUAL_INCOME_AMT),
          installmentAmt: Number(prop.INSTALLMENT_AMT),
          guaranteeYrs: Number(prop.GUARANTEE_PERIOD_YRS || 0),
          deathBenefitAmt: Number(prop.DEATH_BENEFIT_AMT || 0),
          bankName: prop.BANK_NAME || null,
          iban: prop.IBAN || null,
          status,
          glVoucherNo: prop.GL_RECEIPT_VOUCHER_NO || null,
          appUser
        },
        { autoCommit: false }
      );

      // Link any proposal beneficiaries to the newly issued policy
      await connection.execute(
        `UPDATE T_ANNUITY_BENEFICIARY SET CONTRACT_NO = :contractNo WHERE ANN_PROP_NO = :propNo`,
        { contractNo, propNo },
        { autoCommit: false }
      );

      // Mark proposal ISSUED
      await connection.execute(
        `UPDATE T_ANNUITY_PROPOSAL
         SET PROPOSAL_STATUS    = 'ISSUED',
             ISSUED_CONTRACT_NO = :contractNo,
             COMMENCEMENT_DATE  = TO_DATE(:commencementDate, 'YYYY-MM-DD'),
             ISSUED_BY          = :appUser,
             ISSUED_ON          = SYSDATE
         WHERE ANN_PROP_NO = :propNo`,
        { contractNo, commencementDate, appUser, propNo },
        { autoCommit: false }
      );

      // Generate Payout Schedule via PL/SQL SP_GENERATE_PAYOUT_SCHEDULE
      await connection.execute(
        `BEGIN PKG_ANNUITY_ENGINE.SP_GENERATE_PAYOUT_SCHEDULE(:contractId, :appUser); END;`,
        { contractId, appUser },
        { autoCommit: false }
      );

      await connection.commit();
      const list = await this.getProposals();
      return { proposal: list.find((p) => p.ANN_PROP_NO === propNo)!, contractNo };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 8. BENEFICIARY DETAILS (T_ANNUITY_BENEFICIARY)
  // =========================================================================
  async getBeneficiaries(contractNo?: string, propNo?: string): Promise<any[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT BENEF_ID, ANN_PROP_NO, CONTRACT_NO, NOMINEE_NAME, RELATIONSHIP,
               SHARE_PCT, CONTACT_NO, ID_NO, CREATED_BY, TO_CHAR(CREATED_ON, 'YYYY-MM-DD') AS CREATED_ON
        FROM T_ANNUITY_BENEFICIARY
        WHERE IS_ACTIVE = 'Y'
      `;
      const binds: Record<string, any> = {};
      if (contractNo) {
        sql += ` AND CONTRACT_NO = :contractNo`;
        binds.contractNo = contractNo;
      }
      if (propNo) {
        sql += ` AND ANN_PROP_NO = :propNo`;
        binds.propNo = propNo;
      }
      sql += ` ORDER BY BENEF_ID DESC`;
      const res = await connection.execute(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async addBeneficiary(payload: any, appUser: string = 'ADMIN'): Promise<any> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const contractNo = payload.contractNo?.trim() || null;
      const annPropNo = payload.annPropNo?.trim() || null;
      const nomineeName = String(payload.nomineeName || '').trim();
      const relationship = String(payload.relationship || '').trim();
      const sharePct = Number(payload.sharePct || 0);

      if (!contractNo && !annPropNo) throw new Error('Policy Number or Proposal Number is required.');
      if (!nomineeName) throw new Error('Nominee Name is required.');
      if (!relationship) throw new Error('Relationship is required.');
      if (sharePct <= 0 || sharePct > 100) throw new Error('Share % must be between 1 and 100.');

      // Enforce total share <= 100%
      const sumRes = await connection.execute<{ TOT: number }>(
        contractNo
          ? `SELECT NVL(SUM(SHARE_PCT), 0) AS TOT FROM T_ANNUITY_BENEFICIARY WHERE CONTRACT_NO = :ref AND IS_ACTIVE = 'Y'`
          : `SELECT NVL(SUM(SHARE_PCT), 0) AS TOT FROM T_ANNUITY_BENEFICIARY WHERE ANN_PROP_NO = :ref AND IS_ACTIVE = 'Y'`,
        { ref: contractNo || annPropNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const currentTotal = Number(sumRes.rows?.[0]?.TOT || 0);
      if (currentTotal + sharePct > 100.01) {
        throw new Error(`Total beneficiary share cannot exceed 100% (currently ${currentTotal}%, remaining ${100 - currentTotal}%).`);
      }

      const { id: benefId } = await nextSeqCode(connection, 'SEQ_ANN_BENEF_ID', 'BEN');
      await connection.execute(
        `INSERT INTO T_ANNUITY_BENEFICIARY (
           BENEF_ID, ANN_PROP_NO, CONTRACT_NO, NOMINEE_NAME, RELATIONSHIP,
           SHARE_PCT, CONTACT_NO, ID_NO, IS_ACTIVE, CREATED_BY, CREATED_ON
         ) VALUES (
           :benefId, :annPropNo, :contractNo, :nomineeName, :relationship,
           :sharePct, :contactNo, :idNo, 'Y', :appUser, SYSDATE
         )`,
        {
          benefId,
          annPropNo,
          contractNo,
          nomineeName,
          relationship,
          sharePct,
          contactNo: payload.contactNo?.trim() || null,
          idNo: payload.idNo?.trim() || null,
          appUser
        },
        { autoCommit: true }
      );

      const list = await this.getBeneficiaries(contractNo || undefined, annPropNo || undefined);
      return list.find((b) => b.BENEF_ID === benefId)!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async deleteBeneficiary(benefId: number): Promise<void> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      await connection.execute(
        `UPDATE T_ANNUITY_BENEFICIARY SET IS_ACTIVE = 'N' WHERE BENEF_ID = :benefId`,
        { benefId },
        { autoCommit: true }
      );
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 9. SURVIVAL VERIFICATION (T_ANNUITY_SURVIVAL_VERIF)
  // =========================================================================
  async getSurvivalVerifications(contractNo?: string): Promise<any[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          SURV_ID, SURV_REF_NO, CONTRACT_ID, CONTRACT_NO, ANNUITANT_NAME,
          TO_CHAR(VERIFICATION_DATE, 'YYYY-MM-DD') AS VERIFICATION_DATE,
          VERIFICATION_METHOD, CERTIFICATE_REF, VERIFICATION_STATUS,
          TO_CHAR(VALID_UNTIL_DATE, 'YYYY-MM-DD') AS VALID_UNTIL_DATE,
          VERIFIED_BY, REMARKS
        FROM T_ANNUITY_SURVIVAL_VERIF
        WHERE 1=1
      `;
      const binds: Record<string, any> = {};
      if (contractNo) {
        sql += ` AND CONTRACT_NO = :contractNo`;
        binds.contractNo = contractNo;
      }
      sql += ` ORDER BY SURV_ID DESC`;
      const res = await connection.execute(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async recordSurvivalVerification(payload: any, appUser: string = 'ADMIN'): Promise<any> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const contractNo = String(payload.contractNo || '').trim();
      if (!contractNo) throw new Error('Policy / Contract Number is required.');

      const cRes = await connection.execute<any>(
        `SELECT CONTRACT_ID, CONTRACT_NO, ANNUITANT_NAME FROM T_ANNUITY_CONTRACT WHERE CONTRACT_NO = :contractNo AND IS_ACTIVE = 'Y'`,
        { contractNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const cont = cRes.rows?.[0];
      if (!cont) throw new Error(`Annuity Policy '${contractNo}' not found.`);

      const verifDate = payload.verificationDate ? payload.verificationDate.slice(0, 10) : new Date().toISOString().slice(0, 10);
      const validUntil =
        payload.validUntilDate
          ? payload.validUntilDate.slice(0, 10)
          : new Date(new Date(verifDate).setFullYear(new Date(verifDate).getFullYear() + 1)).toISOString().slice(0, 10);

      const { id: survId, code: survRefNo } = await nextSeqCode(connection, 'SEQ_ANN_SURV_ID', 'ASRV');
      await connection.execute(
        `INSERT INTO T_ANNUITY_SURVIVAL_VERIF (
           SURV_ID, SURV_REF_NO, CONTRACT_ID, CONTRACT_NO, ANNUITANT_NAME,
           VERIFICATION_DATE, VERIFICATION_METHOD, CERTIFICATE_REF,
           VERIFICATION_STATUS, VALID_UNTIL_DATE, VERIFIED_BY, REMARKS, CREATED_ON
         ) VALUES (
           :survId, :survRefNo, :contractId, :contractNo, :annuitantName,
           TO_DATE(:verifDate, 'YYYY-MM-DD'), :method, :certRef,
           :status, TO_DATE(:validUntil, 'YYYY-MM-DD'), :appUser, :remarks, SYSDATE
         )`,
        {
          survId,
          survRefNo,
          contractId: cont.CONTRACT_ID,
          contractNo: cont.CONTRACT_NO,
          annuitantName: cont.ANNUITANT_NAME,
          verifDate,
          method: payload.verificationMethod || 'LIFE_CERTIFICATE',
          certRef: payload.certificateRef?.trim() || null,
          status: payload.verificationStatus || 'VERIFIED',
          validUntil,
          appUser,
          remarks: payload.remarks?.trim() || null
        },
        { autoCommit: true }
      );

      const list = await this.getSurvivalVerifications(contractNo);
      return list.find((s) => s.SURV_ID === survId)!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 10. DEATH PROCESSING (T_ANNUITY_DEATH_CLAIM)
  // =========================================================================
  async getDeathClaims(): Promise<any[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute(
        `SELECT
           DEATH_CLAIM_ID, DEATH_CLAIM_NO, CONTRACT_ID, CONTRACT_NO, ANNUITANT_NAME,
           ANNUITY_OPTION, TO_CHAR(DATE_OF_DEATH, 'YYYY-MM-DD') AS DATE_OF_DEATH,
           TO_CHAR(INTIMATION_DATE, 'YYYY-MM-DD') AS INTIMATION_DATE,
           CAUSE_OF_DEATH, APPLICABLE_BENEFIT_TYPE, APPLICABLE_BENEFIT_AMT,
           PAYEE_NAME, CLAIM_STATUS, GL_VOUCHER_NO,
           TO_CHAR(SETTLED_ON, 'YYYY-MM-DD') AS SETTLED_ON, REMARKS
         FROM T_ANNUITY_DEATH_CLAIM
         ORDER BY DEATH_CLAIM_ID DESC`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async processDeathClaim(
    payload: { contractNo: string; dateOfDeath: string; causeOfDeath?: string; payeeName?: string; remarks?: string },
    appUser: string = 'ADMIN'
  ): Promise<any> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const contractNo = String(payload.contractNo || '').trim();
      const dateOfDeath = String(payload.dateOfDeath || '').slice(0, 10);
      if (!contractNo || !dateOfDeath) throw new Error('Policy Number and Date of Death are required.');

      const cRes = await connection.execute<any>(
        `SELECT * FROM T_ANNUITY_CONTRACT WHERE CONTRACT_NO = :contractNo AND IS_ACTIVE = 'Y'`,
        { contractNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const cont = cRes.rows?.[0];
      if (!cont) throw new Error(`Annuity Policy '${contractNo}' not found.`);
      if (cont.CONTRACT_STATUS === 'TERMINATED_DEATH') throw new Error(`Policy '${contractNo}' is already terminated due to death.`);

      const option = String(cont.ANNUITY_OPTION || cont.ANNUITY_TYPE || 'LIFE_ONLY').toUpperCase();
      let benefitType = 'LIFE_ONLY_NO_BENEFIT';
      let benefitAmt = 0;
      let nextContractStatus = 'TERMINATED_DEATH';

      if (option === 'RETURN_OF_PURCHASE_PRICE' || option === 'RETURN_OF_CORPUS' || Number(cont.DEATH_BENEFIT_AMT || 0) > 0) {
        benefitType = 'RETURN_OF_PURCHASE_PRICE';
        benefitAmt = Number(cont.DEATH_BENEFIT_AMT || cont.PURCHASE_PRICE || 0);
      } else if (option === 'JOINT_LIFE') {
        benefitType = 'JOINT_LIFE_CONTINUATION';
        benefitAmt = 0;
        nextContractStatus = 'IN_PAYOUT'; // Continues to Joint Survivor!
      } else if (option === 'PERIOD_CERTAIN' && Number(cont.GUARANTEE_PERIOD_YRS || 0) > 0) {
        benefitType = 'GUARANTEE_PERIOD_BALANCE';
        const guarTotal = Number(cont.ANNUAL_ANNUITY_AMT || 0) * Number(cont.GUARANTEE_PERIOD_YRS || 0);
        benefitAmt = Math.max(0, Math.round((guarTotal - Number(cont.TOTAL_PAYOUTS_PAID || 0)) * 100) / 100);
      }

      const { id: deathId, code: deathClaimNo } = await nextSeqCode(connection, 'SEQ_ANN_DEATH_ID', 'ANDC');
      let glVoucherNo: string | null = null;

      if (benefitAmt > 0) {
        const v = await nextSeqCode(connection, 'SEQ_VOUCHER_ID', 'AND');
        glVoucherNo = v.code;
        const glSql = `
          INSERT INTO T_GL_JOURNAL_ENTRY (
            ENTRY_ID, JOURNAL_VOUCHER_NO, VOUCHER_DATE, TXN_SOURCE, SOURCE_REF_NO,
            GL_ACCOUNT_CODE, GL_ACCOUNT_NAME, DR_CR_FLAG, AMOUNT, NARRATION, CREATED_BY, CREATED_ON
          ) VALUES (
            SEQ_VOUCHER_ID.NEXTVAL, :vNo, SYSDATE, 'ANNUITY_DEATH_BENEFIT', :refNo,
            :code, :name, :dc, :amt, :narr, :u, SYSDATE
          )
        `;
        const narr = `Annuity Death Benefit (${benefitType}) for ${contractNo} (${deathClaimNo})`;
        await connection.execute(glSql, { vNo: glVoucherNo, refNo: deathClaimNo, code: '5106-ANNUITY-DEATH-BENEFIT', name: 'Annuity Return of Corpus / Death Benefit Expense', dc: 'D', amt: benefitAmt, narr, u: appUser }, { autoCommit: false });
        await connection.execute(glSql, { vNo: glVoucherNo, refNo: deathClaimNo, code: '1101-BANK-CLEARING', name: 'Cash / Bank Disbursement Account', dc: 'C', amt: benefitAmt, narr, u: appUser }, { autoCommit: false });
      }

      await connection.execute(
        `INSERT INTO T_ANNUITY_DEATH_CLAIM (
           DEATH_CLAIM_ID, DEATH_CLAIM_NO, CONTRACT_ID, CONTRACT_NO, ANNUITANT_NAME,
           ANNUITY_OPTION, DATE_OF_DEATH, INTIMATION_DATE, CAUSE_OF_DEATH,
           APPLICABLE_BENEFIT_TYPE, APPLICABLE_BENEFIT_AMT, PAYEE_NAME,
           CLAIM_STATUS, GL_VOUCHER_NO, SETTLED_ON, REMARKS, CREATED_BY, CREATED_ON
         ) VALUES (
           :deathId, :deathClaimNo, :contractId, :contractNo, :annuitantName,
           :annuityOption, TO_DATE(:dateOfDeath, 'YYYY-MM-DD'), SYSDATE, :causeOfDeath,
           :benefitType, :benefitAmt, :payeeName,
           'SETTLED', :glVoucherNo, SYSDATE, :remarks, :appUser, SYSDATE
         )`,
        {
          deathId,
          deathClaimNo,
          contractId: cont.CONTRACT_ID,
          contractNo: cont.CONTRACT_NO,
          annuitantName: cont.ANNUITANT_NAME,
          annuityOption: option,
          dateOfDeath,
          causeOfDeath: payload.causeOfDeath?.trim() || null,
          benefitType,
          benefitAmt,
          payeeName: payload.payeeName?.trim() || cont.NOMINEE_NAME || cont.JOINT_ANNUITANT_NAME || 'Beneficiary',
          glVoucherNo,
          remarks: payload.remarks?.trim() || null,
          appUser
        },
        { autoCommit: false }
      );

      if (nextContractStatus === 'TERMINATED_DEATH') {
        await connection.execute(
          `UPDATE T_ANNUITY_CONTRACT SET CONTRACT_STATUS = 'TERMINATED_DEATH', MODIFIED_BY = :appUser, MODIFIED_ON = SYSDATE WHERE CONTRACT_ID = :cid`,
          { appUser, cid: cont.CONTRACT_ID },
          { autoCommit: false }
        );
        await connection.execute(
          `UPDATE T_ANNUITY_PAYOUT SET PAYOUT_STATUS = 'HOLD' WHERE CONTRACT_ID = :cid AND PAYOUT_STATUS = 'DUE'`,
          { cid: cont.CONTRACT_ID },
          { autoCommit: false }
        );
      }

      await connection.commit();
      const list = await this.getDeathClaims();
      return list.find((d) => d.DEATH_CLAIM_ID === deathId)!;
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // =========================================================================
  // 11. 10-STEP ANNUITY PAYOUT ENGINE & PAYMENT HISTORY / ADVICE
  // =========================================================================
  async executePayoutEngine(
    payoutId: number,
    payload: { gatewayChannel?: string; bankReference?: string; taxDeducted?: number },
    appUser: string = 'ADMIN'
  ): Promise<{ adviceNo: string; glVoucherNo: string; nextDueDate: string; netPaidAmt: number; audit: any }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const res = await connection.execute<any>(
        `BEGIN
           PKG_ANNUITY_ENGINE.SP_EXECUTE_PAYOUT_ENGINE(
             p_payout_id       => :payoutId,
             p_gateway_channel => :gatewayChannel,
             p_bank_reference  => :bankReference,
             p_tax_deducted    => :taxDeducted,
             p_app_user        => :appUser,
             p_advice_no       => :adviceNo,
             p_gl_voucher_no   => :glVoucherNo,
             p_next_due_date   => :nextDueDate,
             p_net_paid_amt    => :netPaidAmt
           );
         END;`,
        {
          payoutId,
          gatewayChannel: payload.gatewayChannel || 'BANK_EFT_GATEWAY',
          bankReference: payload.bankReference || null,
          taxDeducted: Number(payload.taxDeducted || 0),
          appUser,
          adviceNo: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 40 },
          glVoucherNo: { dir: oracledb.BIND_OUT, type: oracledb.STRING, maxSize: 40 },
          nextDueDate: { dir: oracledb.BIND_OUT, type: oracledb.DATE },
          netPaidAmt: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        },
        { autoCommit: true }
      );

      const out = res.outBinds || {};
      const adviceNo = String(out.adviceNo || '');
      const auditRes = await connection.execute<any>(
        `SELECT
           AUDIT_ID, ADVICE_NO, PAYOUT_ID, PAYOUT_NO, CONTRACT_NO, ANNUITANT_NAME,
           ANNUITY_OPTION, APPROVED_AMOUNT, PAYOUT_FREQ,
           TO_CHAR(NEXT_DUE_DATE, 'YYYY-MM-DD') AS NEXT_DUE_DATE,
           ELIGIBILITY_STATUS, SURVIVAL_VERIF_STATUS, GATEWAY_CHANNEL, BANK_REFERENCE,
           PAYMENT_STATUS, GL_VOUCHER_NO, AUDIT_SUMMARY, GENERATED_BY,
           TO_CHAR(GENERATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS GENERATED_ON
         FROM T_ANNUITY_PAYOUT_AUDIT
         WHERE ADVICE_NO = :adviceNo`,
        { adviceNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      return {
        adviceNo,
        glVoucherNo: String(out.glVoucherNo || ''),
        nextDueDate: out.nextDueDate instanceof Date ? out.nextDueDate.toISOString().slice(0, 10) : '',
        netPaidAmt: Number(out.netPaidAmt || 0),
        audit: auditRes.rows?.[0] || null
      };
    } catch (err: any) {
      // Surface clean business rule message from ORA-2040x
      const msg = String(err?.message || '');
      const clean = msg.replace(/^ORA-\d+:\s*/, '').split('\n')[0];
      throw new Error(clean || 'Annuity Payout Engine execution failed');
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  async getPaymentHistory(contractNo?: string): Promise<any[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          p.PAYOUT_ID, p.PAYOUT_NO, p.CONTRACT_NO, c.ANNUITANT_NAME,
          p.INSTALLMENT_NO,
          TO_CHAR(p.DUE_DATE, 'YYYY-MM-DD') AS DUE_DATE,
          TO_CHAR(p.PAID_DATE, 'YYYY-MM-DD') AS PAYMENT_DATE,
          p.GROSS_PAYOUT_AMT, p.TAX_DEDUCTED_AMT, p.NET_PAYOUT_AMT AS AMOUNT,
          p.PAYOUT_STATUS AS STATUS, p.PAY_MODE, p.PAYMENT_REF_NO AS BANK_REFERENCE,
          p.GL_VOUCHER_NO,
          a.ADVICE_NO, a.SURVIVAL_VERIF_STATUS, a.ELIGIBILITY_STATUS, a.AUDIT_SUMMARY
        FROM T_ANNUITY_PAYOUT p
        INNER JOIN T_ANNUITY_CONTRACT c ON c.CONTRACT_ID = p.CONTRACT_ID
        LEFT JOIN T_ANNUITY_PAYOUT_AUDIT a ON a.PAYOUT_ID = p.PAYOUT_ID
        WHERE p.PAYOUT_STATUS = 'PAID'
      `;
      const binds: Record<string, any> = {};
      if (contractNo) {
        sql += ` AND p.CONTRACT_NO = :contractNo`;
        binds.contractNo = contractNo;
      }
      sql += ` ORDER BY p.PAID_DATE DESC, p.PAYOUT_ID DESC`;
      const res = await connection.execute(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  }
};
