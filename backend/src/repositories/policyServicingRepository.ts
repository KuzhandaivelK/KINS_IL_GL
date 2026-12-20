import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';
import { numberGenRepository } from './numberGenRepository';
import { bonusRepository } from './bonusRepository';
import { getCachedCurrencyCode } from '../config/currency';
import { agencyRepository } from './agencyRepository';
import { unitLinkedRepository } from './unitLinkedRepository';
import { reinsuranceRepository } from './reinsuranceRepository';
import {
  PremiumReceiptRecord,
  GLJournalEntryRecord,
  PolicySurrenderRecord,
  PolicyMaturityRecord,
  PolicyLoanRecord,
  PolicyLoanRepaymentRecord,
  RecordFPRPayload,
  RecordRPRPayload,
  AutoLapseScanResult,
  ReinstatementCalculationResult,
  SurrenderValuationResult,
  LoanEligibilityResult,
  TxnSource,
  PayMode,
  PayrollCodeSummary,
  PayrollDuePolicyRow,
  PayrollBulkRowInput,
  PayrollBulkValidationRow,
  PayrollBulkBatchRecord,
  PayrollBulkItemRecord,
  ManualLapsePreviewResult,
  PolicyLapseRecord,
  MaturityPreviewResult,
  PaidUpCalculationResult,
  PolicyPaidUpRecord
} from '../types/policyServicing';

export const policyServicingRepository = {
  /**
   * Helper: Generate next sequence-based Number
   */
  async generateNumber(
    connection: oracledb.Connection,
    seqName: string,
    prefix: string
  ): Promise<string> {
    const res = await connection.execute<{ NEXTVAL: number }>(
      `SELECT ${seqName}.NEXTVAL AS NEXTVAL FROM DUAL`
    );
    const nextVal = res.rows?.[0]?.NEXTVAL || 10001;
    const d = new Date();
    const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
    return `${prefix}-${ym}-${String(nextVal).padStart(5, '0')}`;
  },

  /**
   * Helper: Post balanced General Ledger Journal Entries
   */
  async postGLJournalEntries(
    connection: oracledb.Connection,
    voucherNo: string,
    txnSource: TxnSource,
    sourceRefNo: string,
    entries: Array<{ code: string; name: string; drCr: 'D' | 'C'; amount: number; narration?: string }>,
    appUser: string = 'SYSTEM'
  ): Promise<void> {
    const totalDr = entries
      .filter((e) => e.drCr === 'D')
      .reduce((sum, e) => sum + e.amount, 0);
    const totalCr = entries
      .filter((e) => e.drCr === 'C')
      .reduce((sum, e) => sum + e.amount, 0);

    // Verify debit/credit balance (within 2 decimal cents)
    if (Math.abs(totalDr - totalCr) > 0.05) {
      throw new Error(
        `Accounting Journal Imbalance for Voucher ${voucherNo}: Total Debits (${totalDr.toFixed(
          2
        )}) != Total Credits (${totalCr.toFixed(2)})`
      );
    }

    const insertSql = `
      INSERT INTO T_GL_JOURNAL_ENTRY (
        ENTRY_ID,
        JOURNAL_VOUCHER_NO,
        VOUCHER_DATE,
        TXN_SOURCE,
        SOURCE_REF_NO,
        GL_ACCOUNT_CODE,
        GL_ACCOUNT_NAME,
        DR_CR_FLAG,
        AMOUNT,
        NARRATION,
        CREATED_BY,
        CREATED_ON
      ) VALUES (
        SEQ_VOUCHER_ID.NEXTVAL,
        :voucherNo,
        SYSDATE,
        :txnSource,
        :sourceRefNo,
        :glCode,
        :glName,
        :drCr,
        :amount,
        :narration,
        :appUser,
        SYSDATE
      )
    `;

    for (const e of entries) {
      if (e.amount > 0) {
        await connection.execute(
          insertSql,
          {
            voucherNo,
            txnSource,
            sourceRefNo,
            glCode: e.code,
            glName: e.name,
            drCr: e.drCr,
            amount: Math.round(e.amount * 100) / 100,
            narration: e.narration || `${txnSource} on ${sourceRefNo}`,
            appUser
          },
          { autoCommit: false }
        );
      }
    }
  },

  // ===========================================================================
  // 1. FIRST PREMIUM RECEIPT (FPR) & RENEWAL PREMIUM RECEIPT (RPR)
  // ===========================================================================

  /**
   * Record First Premium Receipt (FPR) for a Proposal
   * Unlocks Proposal Approval and Policy Conversion!
   */
  async recordFirstPremium(
    payload: RecordFPRPayload,
    appUser: string = 'ADMIN'
  ): Promise<{ receipt: PremiumReceiptRecord; voucherNo: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const propNo = payload.propNo.trim();

      // 1. Fetch Proposal (including RI Treaty & RI Approval Status for mandatory pre-FPR gate)
      const propSql = `
        SELECT 
          p.PROP_NO,
          p.PROP_STATUS,
          p.FPR_STATUS,
          p.RI_TREATY_ID,
          p.RI_TREATY_CODE,
          NVL(p.RI_APPROVAL_STATUS, 'NOT_REQUIRED') AS RI_APPROVAL_STATUS,
          s.PPS_INSTALLMENT_PREM,
          s.PPS_TOTAL_PAYABLE,
          a.PAS_NAME
        FROM T_PROPOSAL_INFO p
        LEFT JOIN T_PROPOSAL_PREMIUM_SUMMARY s ON s.PROP_NO = p.PROP_NO
        LEFT JOIN T_PROPOSAL_ASSURED a ON a.PROP_NO = p.PROP_NO
        WHERE p.PROP_NO = :propNo
      `;
      const propRes = await connection.execute<any>(propSql, { propNo });
      if (!propRes.rows || propRes.rows.length === 0) {
        throw new Error(`Proposal '${propNo}' not found.`);
      }

      const prop = propRes.rows[0];
      if (prop.FPR_STATUS === 'COLLECTED') {
        throw new Error(`First Premium Receipt (FPR) has already been collected for Proposal '${propNo}'.`);
      }

      // Mandatory Pre-FPR Reinsurance Approval Gate:
      // If an RI Treaty was selected in Proposal stage, RI Approval MUST be completed before collecting FPR.
      if (prop.RI_TREATY_CODE && prop.RI_APPROVAL_STATUS !== 'APPROVED') {
        throw new Error(
          `Reinsurance (RI) Approval Required: Proposal '${propNo}' has RI Treaty '${prop.RI_TREATY_CODE}' selected (Current RI Status: ${prop.RI_APPROVAL_STATUS}). Please complete RI Approval in the Proposal screen before collecting the First Premium Receipt (FPR).`
        );
      }

      const premAmount = Number(prop.PPS_INSTALLMENT_PREM || prop.PPS_TOTAL_PAYABLE || 500);
      const totalPaid = premAmount;

      const receiptNo = await this.generateNumber(connection, 'SEQ_RECEIPT_ID', 'RCP');
      const voucherNo = await this.generateNumber(connection, 'SEQ_VOUCHER_ID', 'JV');

      const todayStr = new Date().toISOString().slice(0, 10);
      const scheduledDate = payload.scheduledDate || todayStr;
      const paidDate = payload.paidDate || todayStr;

      // 2. Insert Premium Receipt (with Scheduled Date -> DUE_DATE, Paid Date -> RECEIPT_DATE, PAYMENT_STATUS & ACTION_STATUS)
      const recSql = `
        INSERT INTO T_POLICY_PREMIUM_RECEIPT (
          RECEIPT_ID,
          RECEIPT_NO,
          RECEIPT_TYPE,
          PROP_NO,
          RECEIPT_DATE,
          DUE_DATE,
          PREMIUM_AMOUNT,
          TOTAL_PAID,
          PAY_MODE,
          TRANSACTION_REF,
          COLLECTED_BY,
          GL_VOUCHER_NO,
          GL_POSTED_YN,
          STATUS,
          PAYMENT_STATUS,
          ACTION_STATUS,
          REMARKS,
          IS_ACTIVE,
          CREATED_BY,
          CREATED_ON
        ) VALUES (
          SEQ_RECEIPT_ID.NEXTVAL,
          :receiptNo,
          'FPR',
          :propNo,
          TO_DATE(:paidDate, 'YYYY-MM-DD'),
          TO_DATE(:scheduledDate, 'YYYY-MM-DD'),
          :premAmount,
          :totalPaid,
          :payMode,
          :txnRef,
          :appUser,
          :voucherNo,
          'Y',
          'ACTIVE',
          'PAID',
          'SETTLED',
          :remarks,
          'Y',
          :appUser,
          SYSDATE
        )
      `;

      await connection.execute(
        recSql,
        {
          receiptNo,
          propNo,
          paidDate,
          scheduledDate,
          premAmount,
          totalPaid,
          payMode: payload.payMode || 'CASH',
          txnRef: payload.transactionRef || null,
          voucherNo,
          remarks: payload.remarks || 'First Premium Collection on Proposal Submission',
          appUser
        },
        { autoCommit: false }
      );

      // 3. Post General Ledger Accounting Entries
      // DR: Bank / Cash Clearing
      // CR: Life Insurance Premium Income (FPR)
      await this.postGLJournalEntries(
        connection,
        voucherNo,
        'FPR',
        receiptNo,
        [
          {
            code: '1101-BANK-CLEARING',
            name: 'Cash / Bank Collections Clearing Account',
            drCr: 'D',
            amount: totalPaid,
            narration: `First Premium received for Proposal ${propNo} (${prop.PAS_NAME || 'Assured'})`
          },
          {
            code: '4101-PREM-INCOME-IL',
            name: 'Individual Life Premium Income - First Year',
            drCr: 'C',
            amount: totalPaid,
            narration: `FPR Recognition on Proposal ${propNo}`
          }
        ],
        appUser
      );

      // 4. Update Proposal with FPR details
      const updatePropSql = `
        UPDATE T_PROPOSAL_INFO
        SET 
          FPR_STATUS = 'COLLECTED',
          FPR_RECEIPT_NO = :receiptNo,
          FPR_AMOUNT = :premAmount,
          FPR_DATE = TO_DATE(:paidDate, 'YYYY-MM-DD'),
          MODIFIED_BY = :appUser,
          MODIFIED_ON = SYSDATE
        WHERE PROP_NO = :propNo
      `;
      await connection.execute(
        updatePropSql,
        {
          receiptNo,
          premAmount,
          paidDate,
          appUser,
          propNo
        },
        { autoCommit: false }
      );

      await connection.commit();

      const receiptRes = await this.getReceiptByNo(receiptNo);
      return { receipt: receiptRes!, voucherNo };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Record Renewal Premium Receipt (RPR) for an In-Force Policy
   */
  async recordRenewalPremium(
    payload: RecordRPRPayload,
    appUser: string = 'ADMIN'
  ): Promise<{ receipt: PremiumReceiptRecord; voucherNo: string; autoCommission?: any }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const polNo = payload.polNo.trim();

      // 1. Fetch Policy (with authoritative Next Due Date)
      const polSql = `
        SELECT 
          p.POL_NO,
          p.POL_STATUS,
          p.POL_PAY_FREQ,
          p.POL_INSTALLMENT_PREM,
          p.POL_TOTAL_PREM_PAID,
          TO_CHAR(
            NVL(
              p.POL_NEXT_DUE_DATE,
              ADD_MONTHS(
                NVL(p.POL_INCEPTION_DATE, p.POL_DATE),
                CASE p.POL_PAY_FREQ
                  WHEN 'MONTHLY' THEN 1
                  WHEN 'QUARTERLY' THEN 3
                  WHEN 'SEMI_ANNUAL' THEN 6
                  ELSE 12
                END
              )
            ),
            'YYYY-MM-DD'
          ) AS POL_NEXT_DUE_DATE,
          s.PPS_INSTALLMENT_PREM,
          a.PAS_NAME,
          a.PAS_PAYROLL_CODE
        FROM T_POLICY_INFO p
        LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
        WHERE p.POL_NO = :polNo
      `;
      const polRes = await connection.execute<any>(polSql, { polNo });
      if (!polRes.rows || polRes.rows.length === 0) {
        throw new Error(`Policy '${polNo}' not found.`);
      }

      const pol = polRes.rows[0];
      const premAmount = Number(pol.POL_INSTALLMENT_PREM || pol.PPS_INSTALLMENT_PREM || 300);
      const totalPaid = premAmount;

      const receiptNo = await this.generateNumber(connection, 'SEQ_RECEIPT_ID', 'RCP');
      const voucherNo = await this.generateNumber(connection, 'SEQ_VOUCHER_ID', 'JV');
      const todayStr = new Date().toISOString().slice(0, 10);
      const expectedNextDueDate: string = pol.POL_NEXT_DUE_DATE || todayStr;
      const scheduledDate = payload.scheduledDate ? payload.scheduledDate.slice(0, 10) : expectedNextDueDate;
      const paidDate = payload.paidDate ? payload.paidDate.slice(0, 10) : todayStr;

      // 1a. Prevent duplicate renewal collection for the same Scheduled Date
      const dupRes = await connection.execute<{ CNT: number }>(
        `SELECT COUNT(1) AS CNT
         FROM T_POLICY_PREMIUM_RECEIPT
         WHERE POL_NO = :polNo
           AND RECEIPT_TYPE = 'RPR'
           AND STATUS = 'ACTIVE'
           AND IS_ACTIVE = 'Y'
           AND TRUNC(DUE_DATE) = TO_DATE(:scheduledDate, 'YYYY-MM-DD')`,
        { polNo, scheduledDate },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (Number(dupRes.rows?.[0]?.CNT || 0) > 0) {
        throw new Error(
          `Renewal premium for Policy '${polNo}' has already been collected for scheduled date ${scheduledDate}. Next due date is ${expectedNextDueDate}.`
        );
      }

      // 1b. Enforce collecting strictly for the policy's current Next Due Date
      if (scheduledDate !== expectedNextDueDate) {
        throw new Error(
          `Renewal premium for Policy '${polNo}' must be collected for the next scheduled due date (${expectedNextDueDate}), not ${scheduledDate}.`
        );
      }

      // 2. Insert Premium Receipt (Scheduled Date -> DUE_DATE, Paid Date -> RECEIPT_DATE, PAYMENT_STATUS & ACTION_STATUS)
      const recSql = `
        INSERT INTO T_POLICY_PREMIUM_RECEIPT (
          RECEIPT_ID,
          RECEIPT_NO,
          RECEIPT_TYPE,
          POL_NO,
          RECEIPT_DATE,
          DUE_DATE,
          PREMIUM_AMOUNT,
          TOTAL_PAID,
          PAY_MODE,
          TRANSACTION_REF,
          COLLECTED_BY,
          GL_VOUCHER_NO,
          GL_POSTED_YN,
          STATUS,
          PAYMENT_STATUS,
          ACTION_STATUS,
          PAYROLL_CODE,
          BULK_BATCH_NO,
          REMARKS,
          IS_ACTIVE,
          CREATED_BY,
          CREATED_ON
        ) VALUES (
          SEQ_RECEIPT_ID.NEXTVAL,
          :receiptNo,
          'RPR',
          :polNo,
          TO_DATE(:paidDate, 'YYYY-MM-DD'),
          TO_DATE(:scheduledDate, 'YYYY-MM-DD'),
          :premAmount,
          :totalPaid,
          :payMode,
          :txnRef,
          :appUser,
          :voucherNo,
          'Y',
          'ACTIVE',
          'PAID',
          'SETTLED',
          :payrollCode,
          :bulkBatchNo,
          :remarks,
          'Y',
          :appUser,
          SYSDATE
        )
      `;

      await connection.execute(
        recSql,
        {
          receiptNo,
          polNo,
          paidDate,
          scheduledDate,
          premAmount,
          totalPaid,
          payMode: payload.payMode || 'CASH',
          txnRef: payload.transactionRef || null,
          voucherNo,
          payrollCode: (payload.payrollCode || pol.PAS_PAYROLL_CODE || null),
          bulkBatchNo: payload.bulkBatchNo || null,
          remarks: payload.remarks || 'Renewal Premium Collection',
          appUser
        },
        { autoCommit: false }
      );

      // 3. Post General Ledger Accounting Entries
      // DR: Bank / Cash Clearing
      // CR: Renewal Premium Income
      await this.postGLJournalEntries(
        connection,
        voucherNo,
        'RPR',
        receiptNo,
        [
          {
            code: '1101-BANK-CLEARING',
            name: 'Cash / Bank Collections Clearing Account',
            drCr: 'D',
            amount: totalPaid,
            narration: `Renewal Premium received for Policy ${polNo} (${pol.PAS_NAME || 'Assured'})`
          },
          {
            code: '4102-PREM-RENEWAL-IL',
            name: 'Individual Life Premium Income - Renewal',
            drCr: 'C',
            amount: totalPaid,
            narration: `Renewal Premium recognition for Policy ${polNo}`
          }
        ],
        appUser
      );

      // 4. Advance Next Due Date and Total Premiums Paid on Policy
      const monthsToAdd =
        pol.POL_PAY_FREQ === 'MONTHLY'
          ? 1
          : pol.POL_PAY_FREQ === 'QUARTERLY'
          ? 3
          : pol.POL_PAY_FREQ === 'SEMI_ANNUAL'
          ? 6
          : 12;

      const updatePolSql = `
        UPDATE T_POLICY_INFO
        SET 
          POL_NEXT_DUE_DATE = ADD_MONTHS(TO_DATE(:scheduledDate, 'YYYY-MM-DD'), :monthsToAdd),
          POL_PAID_TO_DATE = ADD_MONTHS(TO_DATE(:scheduledDate, 'YYYY-MM-DD'), :monthsToAdd),
          POL_LAST_PREM_DATE = TO_DATE(:paidDate, 'YYYY-MM-DD'),
          POL_TOTAL_PREM_PAID = NVL(POL_TOTAL_PREM_PAID, 0) + :premAmount,
          POL_STATUS = CASE WHEN POL_STATUS = 'LAPSED' THEN 'IN_FORCE' ELSE POL_STATUS END,
          MODIFIED_BY = :appUser,
          MODIFIED_ON = SYSDATE
        WHERE POL_NO = :polNo
      `;

      await connection.execute(
        updatePolSql,
        {
          scheduledDate,
          paidDate,
          monthsToAdd,
          premAmount,
          appUser,
          polNo
        },
        { autoCommit: false }
      );

      await connection.commit();

      // 4b. Persist updated Paid/Unpaid & Action statuses into T_POLICY_PREMIUM_SCHEDULE
      try {
        await this.getPolicyPremiumSchedule(polNo, appUser);
      } catch (schedErr: any) {
        console.error(`[RPR Schedule Sync] Warning for ${polNo}:`, schedErr?.message);
      }

      // 4c. Auto-allocate paid RPR premium into Unit Linked funds (for VUL / ULIP policies)
      try {
        await unitLinkedRepository.syncUnallocatedReceiptsForPolicy(polNo, appUser);
      } catch (ulipErr: any) {
        console.error(`[RPR ULIP Allocation] Warning for ${polNo}:`, ulipErr?.message);
      }

      // 4d. Auto-allocate collected RPR premium across the Policy's RI Treaty layers
      try {
        await reinsuranceRepository.allocatePremiumRi(
          {
            polNo,
            receiptNo,
            receiptType: 'RPR',
            receiptDate: paidDate,
            collectedPremium: premAmount
          },
          appUser
        );
      } catch (riPremErr: any) {
        console.error(`[RPR RI Premium Allocation] Warning for ${polNo}:`, riPremErr?.message);
      }

      // 5. Auto-calculate & Post Renewal Commission (RN) via PKG_AGENCY_COMMISSION using policy's assigned agent/hierarchy
      let autoCommission: any = null;
      try {
        const agyRes = await connection.execute<{ AGENCY_ID: number }>(
          `SELECT AGENCY_ID FROM (
             SELECT AGENCY_ID FROM T_POLICY_AGENCY_COMM WHERE POL_NO = :polNo AND IS_ACTIVE = 'Y' ORDER BY POL_COMM_ID DESC
           ) WHERE ROWNUM = 1`,
          { polNo },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        const agencyId = agyRes.rows?.[0]?.AGENCY_ID;
        if (agencyId) {
          autoCommission = await agencyRepository.savePolicyCommission(
            { polNo, agencyId, premType: 'RN', remarks: `Auto Renewal Commission on Receipt ${receiptNo}` },
            appUser
          );
        }
      } catch (commErr: any) {
        console.log(`[RPR Auto-Commission] Skipped for ${polNo}:`, commErr?.message);
      }

      const receiptRes = await this.getReceiptByNo(receiptNo);
      return { receipt: receiptRes!, voucherNo, autoCommission };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Generate full Policy Premium Dues Schedule (all installments across Premium Paying Term)
   * with PAID / NEXT_DUE / OVERDUE / UNPAID status mapped against T_POLICY_PREMIUM_RECEIPT.
   */
  async getPolicyPremiumSchedule(polNoInput: string, appUser: string = 'SYSTEM'): Promise<{
    policy: {
      polNo: string;
      propNo: string;
      insuredName: string;
      prodCode: string;
      prodName: string;
      inceptionDate: string;
      maturityDate: string | null;
      payFreq: string;
      policyTerm: number;
      premPayTerm: number;
      installmentPrem: number;
      totalInstallments: number;
      paidCount: number;
      unpaidCount: number;
      totalPaidAmount: number;
      totalRemainingAmount: number;
      nextDueDate: string | null;
      status: string;
    };
    dues: Array<{
      installmentNo: number;
      totalInstallments: number;
      dueType: 'FPR' | 'RPR';
      scheduledDate: string;
      paidDate: string | null;
      amount: number;
      status: 'PAID' | 'NEXT_DUE' | 'OVERDUE' | 'UNPAID';
      receiptNo: string | null;
      payMode: string | null;
      glVoucherNo: string | null;
      canCollect: boolean;
    }>;
  }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const polNo = polNoInput.trim();

      const polRes = await connection.execute<any>(
        `SELECT
           p.POL_NO,
           p.PROP_NO,
           p.POL_PROD_CODE,
           NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
           TO_CHAR(NVL(p.POL_INCEPTION_DATE, p.POL_DATE), 'YYYY-MM-DD') AS INCEPTION_DATE,
           TO_CHAR(p.POL_MATURITY_DATE, 'YYYY-MM-DD') AS MATURITY_DATE,
           TO_CHAR(p.POL_NEXT_DUE_DATE, 'YYYY-MM-DD') AS POL_NEXT_DUE_DATE,
           NVL(p.POL_PAY_FREQ, 'ANNUAL') AS POL_PAY_FREQ,
           NVL(p.POL_TERM, 1) AS POL_TERM,
           NVL(p.POL_PREM_PAY_TERM, NVL(p.POL_TERM, 1)) AS POL_PREM_PAY_TERM,
           NVL(p.POL_INSTALLMENT_PREM, NVL(s.PPS_INSTALLMENT_PREM, NVL(s.PPS_TOTAL_PAYABLE, 0))) AS INSTALLMENT_PREM,
           NVL(p.POL_TOTAL_PREM_PAID, 0) AS TOTAL_PREM_PAID,
           p.POL_STATUS,
           NVL(a.PAS_NAME, p.POL_NO) AS INSURED_NAME
         FROM T_POLICY_INFO p
         LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
         LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO AND s.IS_ACTIVE = 'Y'
         LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO AND a.IS_ACTIVE = 'Y'
         WHERE p.POL_NO = :polNo AND ROWNUM = 1`,
        { polNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      if (!polRes.rows || polRes.rows.length === 0) {
        throw new Error(`Policy '${polNo}' not found.`);
      }

      const pol = polRes.rows[0];
      const payFreq = String(pol.POL_PAY_FREQ || 'ANNUAL').toUpperCase();
      const premPayTerm = Math.max(1, Number(pol.POL_PREM_PAY_TERM || pol.POL_TERM || 1));
      const monthsStep =
        payFreq === 'MONTHLY'
          ? 1
          : payFreq === 'QUARTERLY'
          ? 3
          : payFreq === 'SEMI_ANNUAL'
          ? 6
          : 12;
      const installmentsPerYear = payFreq === 'SINGLE' ? 1 : Math.round(12 / monthsStep);
      const totalInstallments = payFreq === 'SINGLE' ? 1 : premPayTerm * installmentsPerYear;
      const installmentPrem = Number(pol.INSTALLMENT_PREM || 0);

      // Fetch all active receipts for this policy (including Proposal FPR)
      const recRes = await connection.execute<any>(
        `SELECT
           RECEIPT_ID,
           RECEIPT_NO,
           RECEIPT_TYPE,
           TO_CHAR(DUE_DATE, 'YYYY-MM-DD') AS DUE_DATE,
           TO_CHAR(RECEIPT_DATE, 'YYYY-MM-DD') AS PAID_DATE,
           NVL(TOTAL_PAID, 0) AS TOTAL_PAID,
           PAY_MODE,
           GL_VOUCHER_NO
         FROM T_POLICY_PREMIUM_RECEIPT
         WHERE IS_ACTIVE = 'Y'
           AND STATUS = 'ACTIVE'
           AND (POL_NO = :polNo OR (:propNo IS NOT NULL AND PROP_NO = :propNo))
         ORDER BY RECEIPT_ID ASC`,
        { polNo, propNo: pol.PROP_NO || null },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const allReceipts = recRes.rows || [];
      const fprReceipt = allReceipts.find((r) => r.RECEIPT_TYPE === 'FPR') || null;
      const rprReceipts = allReceipts.filter((r) => r.RECEIPT_TYPE === 'RPR');
      const usedReceiptIds = new Set<number>();
      if (fprReceipt) usedReceiptIds.add(Number(fprReceipt.RECEIPT_ID));

      const rprByDueDate = new Map<string, any>();
      for (const r of rprReceipts) {
        if (r.DUE_DATE && !rprByDueDate.has(r.DUE_DATE)) {
          rprByDueDate.set(r.DUE_DATE, r);
        }
      }

      // Helper to add months cleanly keeping day-of-month
      const addMonthsIso = (isoDate: string, months: number): string => {
        const [y, m, d] = isoDate.split('-').map(Number);
        const dt = new Date(Date.UTC(y, m - 1 + months, d));
        // Handle month-end overflow (e.g., Jan 31 + 1 month -> Feb 28)
        const targetMonth = (m - 1 + months) % 12;
        if (dt.getUTCMonth() !== (targetMonth + 12) % 12) {
          dt.setUTCDate(0);
        }
        return dt.toISOString().slice(0, 10);
      };

      const inceptionDate = pol.INCEPTION_DATE || new Date().toISOString().slice(0, 10);
      const todayStr = new Date().toISOString().slice(0, 10);

      // Build all scheduled installments
      const rawDues: Array<{
        installmentNo: number;
        totalInstallments: number;
        dueType: 'FPR' | 'RPR';
        scheduledDate: string;
        paidDate: string | null;
        amount: number;
        status: 'PAID' | 'NEXT_DUE' | 'OVERDUE' | 'UNPAID';
        receiptNo: string | null;
        payMode: string | null;
        glVoucherNo: string | null;
        canCollect: boolean;
      }> = [];

      for (let i = 0; i < totalInstallments; i++) {
        const instNo = i + 1;
        const schedDate = addMonthsIso(inceptionDate, i * monthsStep);
        const dueType: 'FPR' | 'RPR' = instNo === 1 ? 'FPR' : 'RPR';

        let matchedReceipt: any = null;
        if (instNo === 1) {
          matchedReceipt = fprReceipt;
        } else {
          const exact = rprByDueDate.get(schedDate);
          if (exact && !usedReceiptIds.has(Number(exact.RECEIPT_ID))) {
            matchedReceipt = exact;
            usedReceiptIds.add(Number(exact.RECEIPT_ID));
          }
        }

        rawDues.push({
          installmentNo: instNo,
          totalInstallments,
          dueType,
          scheduledDate: schedDate,
          paidDate: matchedReceipt?.PAID_DATE || null,
          amount: matchedReceipt ? Number(matchedReceipt.TOTAL_PAID) : installmentPrem,
          status: matchedReceipt ? 'PAID' : 'UNPAID',
          receiptNo: matchedReceipt?.RECEIPT_NO || null,
          payMode: matchedReceipt?.PAY_MODE || null,
          glVoucherNo: matchedReceipt?.GL_VOUCHER_NO || null,
          canCollect: false
        });
      }

      // Assign any remaining unmatched RPR receipts sequentially to the earliest unpaid RPR slot
      const unmatchedRprs = rprReceipts.filter((r) => !usedReceiptIds.has(Number(r.RECEIPT_ID)));
      for (const r of unmatchedRprs) {
        const slot = rawDues.find((d) => d.installmentNo > 1 && d.status !== 'PAID');
        if (slot) {
          slot.status = 'PAID';
          slot.paidDate = r.PAID_DATE || null;
          slot.amount = Number(r.TOTAL_PAID || installmentPrem);
          slot.receiptNo = r.RECEIPT_NO;
          slot.payMode = r.PAY_MODE;
          slot.glVoucherNo = r.GL_VOUCHER_NO;
        }
      }

      // Mark the very first unpaid installment as NEXT_DUE (or OVERDUE if past today) and collectible
      let nextDueDate: string | null = null;
      const firstUnpaid = rawDues.find((d) => d.status !== 'PAID');
      if (firstUnpaid) {
        firstUnpaid.status = firstUnpaid.scheduledDate < todayStr ? 'OVERDUE' : 'NEXT_DUE';
        firstUnpaid.canCollect = firstUnpaid.dueType === 'RPR' && ['IN_FORCE', 'APPROVED', 'LAPSED'].includes(String(pol.POL_STATUS));
        nextDueDate = firstUnpaid.scheduledDate;
      }

      // Persist / synchronize every installment row (Paid/Unpaid status + Action status) in Oracle T_POLICY_PREMIUM_SCHEDULE
      for (const d of rawDues) {
        const actionStatus =
          d.status === 'PAID'
            ? 'SETTLED'
            : d.canCollect
            ? 'COLLECT_DUE'
            : 'FUTURE_DUE';

        await connection.execute(
          `MERGE INTO T_POLICY_PREMIUM_SCHEDULE tgt
           USING (SELECT :polNo AS POL_NO, :instNo AS INSTALLMENT_NO FROM DUAL) src
           ON (tgt.POL_NO = src.POL_NO AND tgt.INSTALLMENT_NO = src.INSTALLMENT_NO)
           WHEN MATCHED THEN
             UPDATE SET
               TOTAL_INSTALLMENTS = :totInst,
               DUE_TYPE           = :dueType,
               SCHEDULED_DATE     = TO_DATE(:schedDate, 'YYYY-MM-DD'),
               PAID_DATE          = CASE WHEN :paidDate IS NOT NULL THEN TO_DATE(:paidDate, 'YYYY-MM-DD') ELSE NULL END,
               INSTALLMENT_AMOUNT = :instAmt,
               PAID_AMOUNT        = :paidAmt,
               PAYMENT_STATUS     = :paySt,
               ACTION_STATUS      = :actSt,
               RECEIPT_NO         = :recNo,
               PAY_MODE           = :payMode,
               GL_VOUCHER_NO      = :glVch,
               MODIFIED_BY        = :usr,
               MODIFIED_ON        = SYSDATE
           WHEN NOT MATCHED THEN
             INSERT (
               SCHEDULE_ID, POL_NO, INSTALLMENT_NO, TOTAL_INSTALLMENTS, DUE_TYPE,
               SCHEDULED_DATE, PAID_DATE, INSTALLMENT_AMOUNT, PAID_AMOUNT,
               PAYMENT_STATUS, ACTION_STATUS, RECEIPT_NO, PAY_MODE, GL_VOUCHER_NO,
               IS_ACTIVE, CREATED_BY, CREATED_ON
             ) VALUES (
               SEQ_PREM_SCHED_ID.NEXTVAL, :polNo, :instNo, :totInst, :dueType,
               TO_DATE(:schedDate, 'YYYY-MM-DD'),
               CASE WHEN :paidDate IS NOT NULL THEN TO_DATE(:paidDate, 'YYYY-MM-DD') ELSE NULL END,
               :instAmt, :paidAmt,
               :paySt, :actSt, :recNo, :payMode, :glVch,
               'Y', :usr, SYSDATE
             )`,
          {
            polNo,
            instNo: d.installmentNo,
            totInst: d.totalInstallments,
            dueType: d.dueType,
            schedDate: d.scheduledDate,
            paidDate: d.paidDate,
            instAmt: d.amount,
            paidAmt: d.status === 'PAID' ? d.amount : 0,
            paySt: d.status,
            actSt: actionStatus,
            recNo: d.receiptNo,
            payMode: d.payMode,
            glVch: d.glVoucherNo,
            usr: appUser
          },
          { autoCommit: false }
        );
      }
      await connection.commit();

      const paidCount = rawDues.filter((d) => d.status === 'PAID').length;
      const unpaidCount = rawDues.length - paidCount;
      const totalPaidAmount = rawDues.filter((d) => d.status === 'PAID').reduce((s, d) => s + d.amount, 0);
      const totalRemainingAmount = rawDues.filter((d) => d.status !== 'PAID').reduce((s, d) => s + d.amount, 0);

      return {
        policy: {
          polNo: pol.POL_NO,
          propNo: pol.PROP_NO,
          insuredName: pol.INSURED_NAME,
          prodCode: pol.POL_PROD_CODE,
          prodName: pol.PROD_NAME,
          inceptionDate,
          maturityDate: pol.MATURITY_DATE || null,
          payFreq,
          policyTerm: Number(pol.POL_TERM || premPayTerm),
          premPayTerm,
          installmentPrem,
          totalInstallments,
          paidCount,
          unpaidCount,
          totalPaidAmount,
          totalRemainingAmount,
          nextDueDate,
          status: pol.POL_STATUS
        },
        dues: rawDues
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Fetch single receipt
   */
  async getReceiptByNo(receiptNo: string): Promise<PremiumReceiptRecord | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const sql = `
        SELECT 
          r.RECEIPT_ID,
          r.RECEIPT_NO,
          r.RECEIPT_TYPE,
          r.PROP_NO,
          r.POL_NO,
          TO_CHAR(r.RECEIPT_DATE, 'YYYY-MM-DD HH24:MI:SS') AS RECEIPT_DATE,
          TO_CHAR(r.DUE_DATE, 'YYYY-MM-DD') AS DUE_DATE,
          r.PREMIUM_AMOUNT,
          r.TAX_AMOUNT,
          r.INTEREST_AMOUNT,
          r.TOTAL_PAID,
          r.PAY_MODE,
          r.TRANSACTION_REF,
          r.COLLECTED_BY,
          r.GL_VOUCHER_NO,
          r.GL_POSTED_YN,
          r.STATUS,
          r.REVERSED_BY,
          TO_CHAR(r.REVERSED_ON, 'YYYY-MM-DD HH24:MI:SS') AS REVERSED_ON,
          r.REVERSAL_REASON,
          r.REVERSAL_VOUCHER_NO,
          CASE
            WHEN r.STATUS = 'ACTIVE'
             AND r.RECEIPT_ID = (
               SELECT MAX(r2.RECEIPT_ID)
               FROM T_POLICY_PREMIUM_RECEIPT r2
               WHERE r2.IS_ACTIVE = 'Y'
                 AND r2.STATUS = 'ACTIVE'
                 AND (
                   (r.POL_NO IS NOT NULL AND r2.POL_NO = r.POL_NO)
                   OR (r.POL_NO IS NULL AND r.PROP_NO IS NOT NULL AND r2.POL_NO IS NULL AND r2.PROP_NO = r.PROP_NO)
                 )
             )
            THEN 'Y'
            ELSE 'N'
          END AS IS_LATEST_RECEIPT,
          r.PAYROLL_CODE,
          r.BULK_BATCH_NO,
          r.REMARKS,
          r.IS_ACTIVE,
          r.CREATED_BY,
          TO_CHAR(r.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
          NVL(pa.PAS_NAME, prass.PAS_NAME) AS CUSTOMER_NAME,
          NVL(pr.PROD_NAME, pr2.PROD_NAME) AS PROD_NAME
        FROM T_POLICY_PREMIUM_RECEIPT r
        LEFT JOIN T_POLICY_INFO pol ON pol.POL_NO = r.POL_NO
        LEFT JOIN T_POLICY_ASSURED pa ON pa.POL_NO = pol.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = pol.POL_PROD_CODE
        LEFT JOIN T_PROPOSAL_INFO prop ON prop.PROP_NO = r.PROP_NO
        LEFT JOIN T_PROPOSAL_ASSURED prass ON prass.PROP_NO = prop.PROP_NO
        LEFT JOIN MTBL_PRODUCT pr2 ON pr2.PROD_CODE = prop.PROP_PROD_CODE
        WHERE r.RECEIPT_NO = :receiptNo
      `;
      const res = await connection.execute<PremiumReceiptRecord>(sql, { receiptNo });
      return res.rows?.[0] || null;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * List all receipts
   */
  async getAllReceipts(search?: string, polNo?: string, propNo?: string): Promise<PremiumReceiptRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT 
          r.RECEIPT_ID,
          r.RECEIPT_NO,
          r.RECEIPT_TYPE,
          r.PROP_NO,
          r.POL_NO,
          TO_CHAR(r.RECEIPT_DATE, 'YYYY-MM-DD HH24:MI:SS') AS RECEIPT_DATE,
          TO_CHAR(r.DUE_DATE, 'YYYY-MM-DD') AS DUE_DATE,
          r.PREMIUM_AMOUNT,
          r.TAX_AMOUNT,
          r.INTEREST_AMOUNT,
          r.TOTAL_PAID,
          r.PAY_MODE,
          r.TRANSACTION_REF,
          r.COLLECTED_BY,
          r.GL_VOUCHER_NO,
          r.GL_POSTED_YN,
          r.STATUS,
          r.REVERSED_BY,
          TO_CHAR(r.REVERSED_ON, 'YYYY-MM-DD HH24:MI:SS') AS REVERSED_ON,
          r.REVERSAL_REASON,
          r.REVERSAL_VOUCHER_NO,
          CASE
            WHEN r.STATUS = 'ACTIVE'
             AND r.RECEIPT_ID = (
               SELECT MAX(r2.RECEIPT_ID)
               FROM T_POLICY_PREMIUM_RECEIPT r2
               WHERE r2.IS_ACTIVE = 'Y'
                 AND r2.STATUS = 'ACTIVE'
                 AND (
                   (r.POL_NO IS NOT NULL AND r2.POL_NO = r.POL_NO)
                   OR (r.POL_NO IS NULL AND r.PROP_NO IS NOT NULL AND r2.POL_NO IS NULL AND r2.PROP_NO = r.PROP_NO)
                 )
             )
            THEN 'Y'
            ELSE 'N'
          END AS IS_LATEST_RECEIPT,
          r.PAYROLL_CODE,
          r.BULK_BATCH_NO,
          r.REMARKS,
          r.IS_ACTIVE,
          r.CREATED_BY,
          TO_CHAR(r.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
          NVL(pa.PAS_NAME, prass.PAS_NAME) AS CUSTOMER_NAME,
          NVL(pr.PROD_NAME, pr2.PROD_NAME) AS PROD_NAME
        FROM T_POLICY_PREMIUM_RECEIPT r
        LEFT JOIN T_POLICY_INFO pol ON pol.POL_NO = r.POL_NO
        LEFT JOIN T_POLICY_ASSURED pa ON pa.POL_NO = pol.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = pol.POL_PROD_CODE
        LEFT JOIN T_PROPOSAL_INFO prop ON prop.PROP_NO = r.PROP_NO
        LEFT JOIN T_PROPOSAL_ASSURED prass ON prass.PROP_NO = prop.PROP_NO
        LEFT JOIN MTBL_PRODUCT pr2 ON pr2.PROD_CODE = prop.PROP_PROD_CODE
        WHERE r.IS_ACTIVE = 'Y'
      `;
      const binds: any = {};
      if (polNo && polNo.trim()) {
        sql += ` AND r.POL_NO = :polNo`;
        binds.polNo = polNo.trim();
      }
      if (propNo && propNo.trim()) {
        sql += ` AND r.PROP_NO = :propNo`;
        binds.propNo = propNo.trim();
      }
      if (search && search.trim()) {
        sql += ` AND (
          UPPER(r.RECEIPT_NO) LIKE UPPER(:search) OR
          UPPER(r.POL_NO) LIKE UPPER(:search) OR
          UPPER(r.PROP_NO) LIKE UPPER(:search) OR
          UPPER(pa.PAS_NAME) LIKE UPPER(:search) OR
          UPPER(prass.PAS_NAME) LIKE UPPER(:search)
        )`;
        binds.search = `%${search.trim()}%`;
      }
      sql += ` ORDER BY r.RECEIPT_ID DESC`;

      const res = await connection.execute<PremiumReceiptRecord>(sql, binds);
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Reverse a Premium Receipt (Strictly LIFO — only the latest active receipt of a Proposal or Policy)
   */
  async reverseReceipt(
    receiptNoInput: string,
    reasonInput: string,
    appUser: string = 'ADMIN'
  ): Promise<{
    receipt: PremiumReceiptRecord;
    reversalVoucherNo: string;
    reversedAmount: number;
    contraEntriesCount: number;
  }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const receiptNo = String(receiptNoInput || '').trim();
      const reason = String(reasonInput || '').trim();

      if (!receiptNo) {
        throw new Error('Receipt Number is required.');
      }
      if (!reason || reason.length < 3) {
        throw new Error('A valid Reversal Reason (minimum 3 characters) is required.');
      }

      // 1. Load target receipt
      const recRes = await connection.execute<any>(
        `SELECT
           RECEIPT_ID,
           RECEIPT_NO,
           RECEIPT_TYPE,
           PROP_NO,
           POL_NO,
           TO_CHAR(RECEIPT_DATE, 'YYYY-MM-DD') AS RECEIPT_DATE,
           TO_CHAR(DUE_DATE, 'YYYY-MM-DD') AS DUE_DATE,
           PREMIUM_AMOUNT,
           TAX_AMOUNT,
           INTEREST_AMOUNT,
           TOTAL_PAID,
           GL_VOUCHER_NO,
           STATUS,
           IS_ACTIVE
         FROM T_POLICY_PREMIUM_RECEIPT
         WHERE RECEIPT_NO = :receiptNo`,
        { receiptNo },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      if (!recRes.rows || recRes.rows.length === 0) {
        throw new Error(`Receipt '${receiptNo}' not found.`);
      }

      const rec = recRes.rows[0];
      if (rec.IS_ACTIVE !== 'Y') {
        throw new Error(`Receipt '${receiptNo}' is inactive and cannot be reversed.`);
      }
      if (rec.STATUS === 'REVERSED') {
        throw new Error(`Receipt '${receiptNo}' has already been reversed.`);
      }
      if (rec.STATUS !== 'ACTIVE') {
        throw new Error(`Receipt '${receiptNo}' is in '${rec.STATUS}' status and cannot be reversed.`);
      }

      const polNo: string | null = rec.POL_NO ? String(rec.POL_NO).trim() : null;
      const propNo: string | null = rec.PROP_NO ? String(rec.PROP_NO).trim() : null;

      // 2. Enforce strict LIFO: only the latest ACTIVE receipt for this Policy or Proposal can be reversed
      let latestSql = '';
      const latestBinds: Record<string, any> = {};
      let entityLabel = '';

      if (polNo) {
        entityLabel = `Policy '${polNo}'`;
        latestSql = `
          SELECT RECEIPT_ID, RECEIPT_NO
          FROM (
            SELECT RECEIPT_ID, RECEIPT_NO
            FROM T_POLICY_PREMIUM_RECEIPT
            WHERE POL_NO = :polNo
              AND IS_ACTIVE = 'Y'
              AND STATUS = 'ACTIVE'
            ORDER BY RECEIPT_ID DESC
          )
          WHERE ROWNUM = 1
        `;
        latestBinds.polNo = polNo;
      } else if (propNo) {
        entityLabel = `Proposal '${propNo}'`;
        latestSql = `
          SELECT RECEIPT_ID, RECEIPT_NO
          FROM (
            SELECT RECEIPT_ID, RECEIPT_NO
            FROM T_POLICY_PREMIUM_RECEIPT
            WHERE PROP_NO = :propNo
              AND POL_NO IS NULL
              AND IS_ACTIVE = 'Y'
              AND STATUS = 'ACTIVE'
            ORDER BY RECEIPT_ID DESC
          )
          WHERE ROWNUM = 1
        `;
        latestBinds.propNo = propNo;
      } else {
        throw new Error(`Receipt '${receiptNo}' is not linked to a Policy or Proposal.`);
      }

      const latestRes = await connection.execute<{ RECEIPT_ID: number; RECEIPT_NO: string }>(
        latestSql,
        latestBinds,
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const latest = latestRes.rows?.[0];
      if (!latest || Number(latest.RECEIPT_ID) !== Number(rec.RECEIPT_ID)) {
        throw new Error(
          `Only the latest active receipt can be reversed. Receipt '${receiptNo}' is not the latest receipt for ${entityLabel}; please reverse '${latest?.RECEIPT_NO || 'the latest receipt'}' first.`
        );
      }

      // 3. Guard against reversing Proposal FPR after Policy conversion, or terminated Policies
      if (rec.RECEIPT_TYPE === 'FPR' && propNo) {
        const propCheck = await connection.execute<{ PROP_STATUS: string; POL_NO: string | null }>(
          `SELECT p.PROP_STATUS,
                  (SELECT pol.POL_NO FROM T_POLICY_INFO pol WHERE pol.PROP_NO = p.PROP_NO AND ROWNUM = 1) AS POL_NO
           FROM T_PROPOSAL_INFO p
           WHERE p.PROP_NO = :propNo`,
          { propNo },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        const propRow = propCheck.rows?.[0];
        if (propRow && (propRow.PROP_STATUS === 'CONVERTED' || propRow.POL_NO)) {
          throw new Error(
            `Cannot reverse First Premium Receipt '${receiptNo}': Proposal '${propNo}' has already been converted to Policy '${propRow.POL_NO || ''}'.`
          );
        }
      }

      if (polNo) {
        const polCheck = await connection.execute<{ POL_STATUS: string }>(
          `SELECT POL_STATUS FROM T_POLICY_INFO WHERE POL_NO = :polNo`,
          { polNo },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        const polStatus = polCheck.rows?.[0]?.POL_STATUS;
        if (polStatus && ['SURRENDERED', 'MATURED', 'DEATH_CLAIM', 'CANCELLED'].includes(polStatus)) {
          throw new Error(
            `Cannot reverse Receipt '${receiptNo}': Policy '${polNo}' is in '${polStatus}' status.`
          );
        }
      }

      // 4. Generate Reversal Contra GL Voucher and post mirror entries
      const reversalVoucherNo = await this.generateNumber(connection, 'SEQ_VOUCHER_ID', 'RV');
      const totalPaid = Number(rec.TOTAL_PAID || rec.PREMIUM_AMOUNT || 0);
      const premAmount = Number(rec.PREMIUM_AMOUNT || totalPaid);

      const contraEntries: Array<{ code: string; name: string; drCr: 'D' | 'C'; amount: number; narration: string }> = [];

      if (rec.GL_VOUCHER_NO) {
        const origGlRes = await connection.execute<{
          GL_ACCOUNT_CODE: string;
          GL_ACCOUNT_NAME: string;
          DR_CR_FLAG: 'D' | 'C';
          AMOUNT: number;
        }>(
          `SELECT GL_ACCOUNT_CODE, GL_ACCOUNT_NAME, DR_CR_FLAG, AMOUNT
           FROM T_GL_JOURNAL_ENTRY
           WHERE JOURNAL_VOUCHER_NO = :origVoucherNo
           ORDER BY ENTRY_ID ASC`,
          { origVoucherNo: rec.GL_VOUCHER_NO },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        for (const row of origGlRes.rows || []) {
          contraEntries.push({
            code: row.GL_ACCOUNT_CODE,
            name: row.GL_ACCOUNT_NAME,
            drCr: row.DR_CR_FLAG === 'D' ? 'C' : 'D',
            amount: Number(row.AMOUNT || 0),
            narration: `Reversal of ${receiptNo} (${rec.GL_VOUCHER_NO}): ${reason}`
          });
        }
      }

      // Fallback if original voucher had no GL lines
      if (contraEntries.length === 0 && totalPaid > 0) {
        const incomeCode = rec.RECEIPT_TYPE === 'FPR' ? '4101-PREM-INCOME-IL' : '4102-PREM-RENEWAL-IL';
        const incomeName =
          rec.RECEIPT_TYPE === 'FPR'
            ? 'Individual Life Premium Income - First Year'
            : 'Individual Life Premium Income - Renewal';
        contraEntries.push(
          {
            code: incomeCode,
            name: incomeName,
            drCr: 'D',
            amount: totalPaid,
            narration: `Reversal of ${receiptNo}: ${reason}`
          },
          {
            code: '1101-BANK-CLEARING',
            name: 'Cash / Bank Collections Clearing Account',
            drCr: 'C',
            amount: totalPaid,
            narration: `Reversal of ${receiptNo}: ${reason}`
          }
        );
      }

      if (contraEntries.length > 0) {
        await this.postGLJournalEntries(
          connection,
          reversalVoucherNo,
          'RECEIPT_REVERSAL',
          receiptNo,
          contraEntries,
          appUser
        );
      }

      // 5. Mark Receipt as REVERSED
      await connection.execute(
        `UPDATE T_POLICY_PREMIUM_RECEIPT
         SET STATUS = 'REVERSED',
             PAYMENT_STATUS = 'REVERSED',
             ACTION_STATUS = 'REVERSED',
             REVERSED_BY = :appUser,
             REVERSED_ON = SYSDATE,
             REVERSAL_REASON = :reason,
             REVERSAL_VOUCHER_NO = :reversalVoucherNo
         WHERE RECEIPT_NO = :receiptNo`,
        {
          appUser,
          reason,
          reversalVoucherNo,
          receiptNo
        },
        { autoCommit: false }
      );

      // 6. Revert Proposal FPR or Policy financial state
      if (propNo && !polNo) {
        await connection.execute(
          `UPDATE T_PROPOSAL_INFO
           SET FPR_STATUS = 'PENDING',
               FPR_RECEIPT_NO = NULL,
               FPR_AMOUNT = NULL,
               FPR_DATE = NULL,
               MODIFIED_BY = :appUser,
               MODIFIED_ON = SYSDATE
           WHERE PROP_NO = :propNo
             AND FPR_RECEIPT_NO = :receiptNo`,
          { appUser, propNo, receiptNo },
          { autoCommit: false }
        );
      } else if (polNo) {
        // Find previous active receipt date for POL_LAST_PREM_DATE
        const prevRecRes = await connection.execute<{ LAST_PAID: string | null }>(
          `SELECT TO_CHAR(MAX(RECEIPT_DATE), 'YYYY-MM-DD') AS LAST_PAID
           FROM T_POLICY_PREMIUM_RECEIPT
           WHERE POL_NO = :polNo
             AND IS_ACTIVE = 'Y'
             AND STATUS = 'ACTIVE'`,
          { polNo },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        const prevPaidDate = prevRecRes.rows?.[0]?.LAST_PAID || null;

        if (rec.RECEIPT_TYPE === 'RPR' && rec.DUE_DATE) {
          await connection.execute(
            `UPDATE T_POLICY_INFO
             SET POL_NEXT_DUE_DATE = TO_DATE(:dueDate, 'YYYY-MM-DD'),
                 POL_PAID_TO_DATE = TO_DATE(:dueDate, 'YYYY-MM-DD'),
                 POL_LAST_PREM_DATE = CASE
                   WHEN :prevPaidDate IS NOT NULL THEN TO_DATE(:prevPaidDate, 'YYYY-MM-DD')
                   ELSE NVL(POL_INCEPTION_DATE, POL_DATE)
                 END,
                 POL_TOTAL_PREM_PAID = GREATEST(0, NVL(POL_TOTAL_PREM_PAID, 0) - :premAmount),
                 MODIFIED_BY = :appUser,
                 MODIFIED_ON = SYSDATE
             WHERE POL_NO = :polNo`,
            {
              dueDate: rec.DUE_DATE,
              prevPaidDate,
              premAmount,
              appUser,
              polNo
            },
            { autoCommit: false }
          );
        } else {
          await connection.execute(
            `UPDATE T_POLICY_INFO
             SET POL_LAST_PREM_DATE = CASE
                   WHEN :prevPaidDate IS NOT NULL THEN TO_DATE(:prevPaidDate, 'YYYY-MM-DD')
                   ELSE NVL(POL_INCEPTION_DATE, POL_DATE)
                 END,
                 POL_TOTAL_PREM_PAID = GREATEST(0, NVL(POL_TOTAL_PREM_PAID, 0) - :premAmount),
                 MODIFIED_BY = :appUser,
                 MODIFIED_ON = SYSDATE
             WHERE POL_NO = :polNo`,
            {
              prevPaidDate,
              premAmount,
              appUser,
              polNo
            },
            { autoCommit: false }
          );
        }

        // Deactivate any unpaid auto-posted renewal commission tied to this receipt
        try {
          await connection.execute(
            `UPDATE T_POLICY_AGENCY_COMM
             SET IS_ACTIVE = 'N',
                 REMARKS = SUBSTR(NVL(REMARKS, '') || ' [Reversed via ' || :reversalVoucherNo || ']', 1, 400),
                 MODIFIED_BY = :appUser,
                 MODIFIED_ON = SYSDATE
             WHERE POL_NO = :polNo
               AND PREM_TYPE = 'RN'
               AND IS_ACTIVE = 'Y'
               AND REMARKS LIKE :recPattern`,
            {
              reversalVoucherNo,
              appUser,
              polNo,
              recPattern: `%${receiptNo}%`
            },
            { autoCommit: false }
          );
        } catch (commErr: any) {
          console.log(`[Receipt Reversal Commission Cleanup] Note for ${receiptNo}:`, commErr?.message);
        }
      }

      await connection.commit();

      // 7. Re-sync T_POLICY_PREMIUM_SCHEDULE so reversed installment flips back to NEXT_DUE / OVERDUE
      if (polNo) {
        try {
          await this.getPolicyPremiumSchedule(polNo, appUser);
        } catch (schedErr: any) {
          console.error(`[Receipt Reversal Schedule Sync] Warning for ${polNo}:`, schedErr?.message);
        }
      }

      const updatedReceipt = await this.getReceiptByNo(receiptNo);
      return {
        receipt: updatedReceipt!,
        reversalVoucherNo,
        reversedAmount: totalPaid,
        contraEntriesCount: contraEntries.length
      };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 2. AUTO-LAPSE PROCESS & REINSTATEMENT
  // ===========================================================================

  /**
   * Run Auto-Lapse Scan
   * Identifies in-force policies where grace period expired without premium payment
   */
  async runAutoLapseScan(appUser: string = 'SYSTEM'): Promise<AutoLapseScanResult> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();

      // Grace period: Monthly = 15 days, others = 30 days
      const scanSql = `
        SELECT 
          p.POL_NO,
          a.PAS_NAME,
          TO_CHAR(p.POL_NEXT_DUE_DATE, 'YYYY-MM-DD') AS DUE_DATE,
          TO_CHAR(
            p.POL_NEXT_DUE_DATE + CASE p.POL_PAY_FREQ WHEN 'MONTHLY' THEN 15 ELSE 30 END,
            'YYYY-MM-DD'
          ) AS GRACE_EXPIRY_DATE,
          NVL(p.POL_INSTALLMENT_PREM, s.PPS_INSTALLMENT_PREM) AS UNPAID_INSTALLMENT
        FROM T_POLICY_INFO p
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
        LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
        WHERE p.POL_STATUS = 'IN_FORCE'
          AND p.POL_NEXT_DUE_DATE IS NOT NULL
          AND SYSDATE > (p.POL_NEXT_DUE_DATE + CASE p.POL_PAY_FREQ WHEN 'MONTHLY' THEN 15 ELSE 30 END)
      `;

      const scanRes = await connection.execute<any>(scanSql);
      const eligible = scanRes.rows || [];

      // Update to LAPSED
      if (eligible.length > 0) {
        const polNos = eligible.map((e) => e.POL_NO);
        for (const pNo of polNos) {
          await connection.execute(
            `UPDATE T_POLICY_INFO 
             SET POL_STATUS = 'LAPSED', MODIFIED_BY = :appUser, MODIFIED_ON = SYSDATE 
             WHERE POL_NO = :pNo`,
            { appUser, pNo },
            { autoCommit: false }
          );
        }
        await connection.commit();
      }

      return {
        totalScanned: eligible.length,
        lapsedCount: eligible.length,
        lapsedPolicies: eligible.map((e) => ({
          polNo: e.POL_NO,
          customerName: e.PAS_NAME || 'Unknown',
          dueDate: e.DUE_DATE,
          graceExpiryDate: e.GRACE_EXPIRY_DATE,
          unpaidInstallment: Number(e.UNPAID_INSTALLMENT || 0)
        }))
      };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Calculate Reinstatement amount (Overdue installments + penalty interest)
   */
  async calculateReinstatement(polNo: string): Promise<ReinstatementCalculationResult> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();

      const sql = `
        SELECT 
          p.POL_NO,
          p.POL_STATUS,
          p.POL_PAY_FREQ,
          p.POL_INSTALLMENT_PREM,
          TO_CHAR(p.POL_NEXT_DUE_DATE, 'YYYY-MM-DD') AS POL_NEXT_DUE_DATE,
          a.PAS_NAME,
          s.PPS_INSTALLMENT_PREM
        FROM T_POLICY_INFO p
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
        LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
        WHERE p.POL_NO = :code
      `;

      const res = await connection.execute<any>(sql, { code });
      if (!res.rows || res.rows.length === 0) {
        throw new Error(`Policy '${code}' not found.`);
      }

      const pol = res.rows[0];
      const installment = Number(pol.POL_INSTALLMENT_PREM || pol.PPS_INSTALLMENT_PREM || 300);

      const dueDate = pol.POL_NEXT_DUE_DATE ? new Date(pol.POL_NEXT_DUE_DATE) : new Date();
      const now = new Date();
      const diffMs = Math.max(0, now.getTime() - dueDate.getTime());
      const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      const diffMonths = Math.max(1, Math.ceil(diffDays / 30));

      const freqMonths =
        pol.POL_PAY_FREQ === 'MONTHLY'
          ? 1
          : pol.POL_PAY_FREQ === 'QUARTERLY'
          ? 3
          : pol.POL_PAY_FREQ === 'SEMI_ANNUAL'
          ? 6
          : 12;

      const overdueCount = Math.max(1, Math.ceil(diffMonths / freqMonths));
      const overduePremiumTotal = Math.round(overdueCount * installment * 100) / 100;
      // 8% per annum penalty interest
      const penaltyInterest = Math.round((overduePremiumTotal * 0.08 * (diffDays / 365)) * 100) / 100;
      const totalPayableToReinstate = Math.round((overduePremiumTotal + penaltyInterest) * 100) / 100;

      return {
        polNo: pol.POL_NO,
        customerName: pol.PAS_NAME || 'Assured',
        overdueInstallmentsCount: overdueCount,
        overduePremiumTotal,
        penaltyInterest,
        totalPayableToReinstate
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Reinstate a lapsed policy upon payment
   */
  async reinstatePolicy(
    polNo: string,
    payMode: any = 'CASH',
    txnRef?: string,
    appUser: string = 'ADMIN'
  ): Promise<{ receipt: PremiumReceiptRecord; voucherNo: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();

      const calc = await this.calculateReinstatement(code);
      const receiptNo = await this.generateNumber(connection, 'SEQ_RECEIPT_ID', 'RCP');
      const voucherNo = await this.generateNumber(connection, 'SEQ_VOUCHER_ID', 'JV');

      // 1. Insert Receipt
      const recSql = `
        INSERT INTO T_POLICY_PREMIUM_RECEIPT (
          RECEIPT_ID,
          RECEIPT_NO,
          RECEIPT_TYPE,
          POL_NO,
          RECEIPT_DATE,
          PREMIUM_AMOUNT,
          INTEREST_AMOUNT,
          TOTAL_PAID,
          PAY_MODE,
          TRANSACTION_REF,
          COLLECTED_BY,
          GL_VOUCHER_NO,
          GL_POSTED_YN,
          STATUS,
          REMARKS,
          IS_ACTIVE,
          CREATED_BY,
          CREATED_ON
        ) VALUES (
          SEQ_RECEIPT_ID.NEXTVAL,
          :receiptNo,
          'REINSTATE',
          :code,
          SYSDATE,
          :premAmount,
          :interestAmount,
          :totalPaid,
          :payMode,
          :txnRef,
          :appUser,
          :voucherNo,
          'Y',
          'ACTIVE',
          'Policy Reinstatement & Revival Collection',
          'Y',
          :appUser,
          SYSDATE
        )
      `;

      await connection.execute(
        recSql,
        {
          receiptNo,
          code,
          premAmount: calc.overduePremiumTotal,
          interestAmount: calc.penaltyInterest,
          totalPaid: calc.totalPayableToReinstate,
          payMode: payMode || 'CASH',
          txnRef: txnRef || null,
          voucherNo,
          appUser
        },
        { autoCommit: false }
      );

      // 2. Post GL Entries
      // DR: Bank
      // CR: Renewal Premium Income
      // CR: Policy Revival Penalty Interest Income
      await this.postGLJournalEntries(
        connection,
        voucherNo,
        'REINSTATE',
        receiptNo,
        [
          {
            code: '1101-BANK-CLEARING',
            name: 'Cash / Bank Collections Clearing Account',
            drCr: 'D',
            amount: calc.totalPayableToReinstate,
            narration: `Reinstatement payment for Policy ${code}`
          },
          {
            code: '4102-PREM-RENEWAL-IL',
            name: 'Individual Life Premium Income - Renewal',
            drCr: 'C',
            amount: calc.overduePremiumTotal,
            narration: `Overdue premiums recovered on revival of Policy ${code}`
          },
          {
            code: '4202-REVIVAL-PENALTY-INC',
            name: 'Policy Revival Penalty Interest Income',
            drCr: 'C',
            amount: calc.penaltyInterest,
            narration: `Late interest fee for Policy ${code}`
          }
        ],
        appUser
      );

      // 3. Reset policy status to IN_FORCE and advance due date
      await connection.execute(
        `UPDATE T_POLICY_INFO
         SET 
           POL_STATUS = 'IN_FORCE',
           POL_NEXT_DUE_DATE = ADD_MONTHS(SYSDATE, 12),
           POL_PAID_TO_DATE = ADD_MONTHS(SYSDATE, 12),
           POL_LAST_PREM_DATE = SYSDATE,
           POL_TOTAL_PREM_PAID = NVL(POL_TOTAL_PREM_PAID, 0) + :premAmount,
           MODIFIED_BY = :appUser,
           MODIFIED_ON = SYSDATE
         WHERE POL_NO = :code`,
        { premAmount: calc.overduePremiumTotal, appUser, code },
        { autoCommit: false }
      );

      // 3b. Mark any active T_POLICY_LAPSE records as REINSTATED
      await connection.execute(
        `UPDATE T_POLICY_LAPSE
         SET REINSTATED_YN = 'Y', REINSTATED_ON = SYSDATE, STATUS = 'REINSTATED'
         WHERE POL_NO = :code AND REINSTATED_YN = 'N' AND IS_ACTIVE = 'Y'`,
        { code },
        { autoCommit: false }
      );

      await connection.commit();

      // Auto-allocate reinstatement premium across the Policy's RI Treaty layers
      try {
        await reinsuranceRepository.allocatePremiumRi(
          {
            polNo: code,
            receiptNo,
            receiptType: 'REINSTATE',
            collectedPremium: calc.overduePremiumTotal
          },
          appUser
        );
      } catch (riReinErr: any) {
        console.error(`[Reinstatement RI Premium Allocation] Warning for ${code}:`, riReinErr?.message);
      }

      const receipt = await this.getReceiptByNo(receiptNo);
      return { receipt: receipt!, voucherNo };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 3. SURRENDER SERVICING & VALUATION
  // ===========================================================================

  /**
   * Check Surrender Eligibility & calculate Cash Value
   */
  async checkSurrenderEligibility(polNo: string, overrideMinYears: boolean = false): Promise<SurrenderValuationResult> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();

      const sql = `
        SELECT 
          p.POL_NO,
          p.POL_PROD_CODE,
          p.POL_STATUS,
          p.POL_PLAN_TYPE,
          p.POL_TERM,
          p.POL_PREM_PAY_TERM,
          p.POL_PAY_FREQ,
          p.POL_SUM_ASSURED,
          p.POL_PAIDUP_SA,
          p.POL_TOTAL_PREM_PAID,
          p.POL_INSTALLMENT_PREM,
          TO_CHAR(p.POL_INCEPTION_DATE, 'YYYY-MM-DD') AS INCEPTION_DATE,
          s.PPS_BASIC_PREMIUM,
          s.PPS_NET_ANNUAL_PREM,
          a.PAS_NAME,
          (
            SELECT COUNT(1) FROM T_POLICY_PREMIUM_RECEIPT r
            WHERE (r.POL_NO = p.POL_NO OR r.PROP_NO = p.PROP_NO)
              AND r.STATUS = 'ACTIVE' AND r.IS_ACTIVE = 'Y'
          ) AS PAID_RECEIPT_COUNT
        FROM T_POLICY_INFO p
        LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
        WHERE p.POL_NO = :code
      `;

      const res = await connection.execute<any>(sql, { code }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      if (!res.rows || res.rows.length === 0) {
        throw new Error(`Policy '${code}' not found.`);
      }

      const pol = res.rows[0];
      const annualPrem = Number(pol.PPS_NET_ANNUAL_PREM || pol.PPS_BASIC_PREMIUM || pol.POL_INSTALLMENT_PREM || 1000);
      const totalPaid = Number(pol.POL_TOTAL_PREM_PAID || annualPrem);

      const inceptionDate = pol.INCEPTION_DATE ? new Date(pol.INCEPTION_DATE) : new Date();
      const now = new Date();
      const elapsedYears = Math.max(0.5, (now.getTime() - inceptionDate.getTime()) / (1000 * 60 * 60 * 24 * 365.25));
      const freqPerYear =
        pol.POL_PAY_FREQ === 'MONTHLY' ? 12 :
        pol.POL_PAY_FREQ === 'QUARTERLY' ? 4 :
        pol.POL_PAY_FREQ === 'SEMI_ANNUAL' ? 2 : 1;
      const receiptYears = Number(pol.PAID_RECEIPT_COUNT || 0) / freqPerYear;
      const paidByAmtYears = annualPrem > 0 ? totalPaid / annualPrem : 0;
      const paidYears = Math.round(Math.max(elapsedYears, receiptYears, paidByAmtYears) * 10) / 10;

      const statusAllowed = ['IN_FORCE', 'APPROVED', 'LAPSED', 'PAID_UP'].includes(pol.POL_STATUS);
      const isEligible = statusAllowed && (paidYears >= 2 || overrideMinYears);
      const ineligibilityReason =
        !statusAllowed
          ? `Policy status is '${pol.POL_STATUS}', which cannot be surrendered.`
          : paidYears < 2 && !overrideMinYears
          ? `Policy has not yet reached 2 full paid years (currently ${paidYears} yrs). Enable Early Surrender Override to compute special cash value.`
          : undefined;

      // Guaranteed Surrender Value (GSV): 30% for 2-3 yrs, 50% for 4-7 yrs, 70% for 8+ yrs (25% if early override)
      let gsvFactor = 0;
      if (paidYears >= 7) gsvFactor = 0.70;
      else if (paidYears >= 4) gsvFactor = 0.50;
      else if (paidYears >= 2) gsvFactor = 0.30;
      else if (overrideMinYears) gsvFactor = 0.25;

      const guaranteedSV = Math.round(totalPaid * gsvFactor * 100) / 100;

      // Special Surrender Value (SSV): PaidUp SA * SSV Factor + Pro-Rata Accrued Bonus (MONTHLY / DAILY)
      const effectiveSA = pol.POL_STATUS === 'PAID_UP' && pol.POL_PAIDUP_SA ? Number(pol.POL_PAIDUP_SA) : Number(pol.POL_SUM_ASSURED);
      const paidUpRatio = pol.POL_STATUS === 'PAID_UP' ? 1 : Math.min(1, paidYears / (pol.POL_PREM_PAY_TERM || 10));
      const paidUpSA = Math.round(effectiveSA * paidUpRatio);
      const ssvFactor = Math.min(0.65, 0.25 + (paidYears * 0.03));
      const surrBonus = await bonusRepository.calculateProRataBonus(connection, {
        prodCode: pol.POL_PROD_CODE,
        sumAssured: effectiveSA,
        inceptionDate: pol.INCEPTION_DATE,
        eventDate: new Date().toISOString().slice(0, 10),
        policyTerm: Number(pol.POL_TERM || 10),
        eventType: 'SURRENDER'
      });
      const accruedSurrenderBonus = surrBonus.hasConfig ? surrBonus.totalBonus : 0;
      const specialSV = Math.round((paidUpSA * ssvFactor + accruedSurrenderBonus) * 100) / 100;

      const grossSV = isEligible ? Math.max(guaranteedSV + accruedSurrenderBonus, specialSV) : 0;

      // Check active loans
      const loanSql = `
        SELECT 
          NVL(SUM(OUTSTANDING_PRINCIPAL), 0) AS LOAN_PRINCIPAL,
          NVL(SUM(ACCRUED_INTEREST), 0) AS LOAN_INTEREST
        FROM T_POLICY_LOAN
        WHERE POL_NO = :code AND STATUS = 'ACTIVE'
      `;
      const loanRes = await connection.execute<any>(loanSql, { code });
      const loanPrincipal = Number(loanRes.rows?.[0]?.LOAN_PRINCIPAL || 0);
      const loanInterest = Number(loanRes.rows?.[0]?.LOAN_INTEREST || 0);

      const netPayableSV = Math.max(0, Math.round((grossSV - loanPrincipal - loanInterest) * 100) / 100);

      return {
        polNo: pol.POL_NO,
        customerName: pol.PAS_NAME || 'Assured',
        paidYears,
        totalPremiumsPaid: totalPaid,
        isEligible,
        ineligibilityReason,
        guaranteedSV,
        specialSV,
        grossSV,
        outstandingLoanPrincipal: loanPrincipal,
        accruedLoanInterest: loanInterest,
        netPayableSV,
        bonusCalcMethod: surrBonus.calcMethod,
        bonusElapsedUnits: surrBonus.elapsedUnits,
        reversionaryBonus: surrBonus.reversionaryBonus,
        terminalBonus: surrBonus.terminalBonus,
        totalAccruedBonus: accruedSurrenderBonus,
        hasBonusConfig: surrBonus.hasConfig
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Create Surrender Request
   */
  async createSurrenderRequest(
    polNo: string,
    appUser: string = 'ADMIN',
    overrideMinYears: boolean = false
  ): Promise<PolicySurrenderRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();

      const valuation = await this.checkSurrenderEligibility(code, overrideMinYears);
      if (!valuation.isEligible) {
        throw new Error(valuation.ineligibilityReason || 'Policy is not eligible for cash surrender.');
      }

      const surrenderNo = await numberGenRepository.generateNextNumber(connection, 'SURRENDER');

      const sql = `
        INSERT INTO T_POLICY_SURRENDER (
          SURRENDER_ID,
          SURRENDER_NO,
          POL_NO,
          REQUEST_DATE,
          PAID_PREMIUM_YEARS,
          TOTAL_PREMIUM_PAID,
          GUARANTEED_SV,
          SPECIAL_SV,
          BONUS_CALC_METHOD,
          BONUS_ELAPSED_UNITS,
          REVERSIONARY_BONUS,
          TERMINAL_BONUS,
          TOTAL_ACCRUED_BONUS,
          GROSS_SURRENDER_VALUE,
          LOAN_DEDUCTION,
          INTEREST_DEDUCTION,
          NET_PAYABLE_AMOUNT,
          STATUS,
          IS_ACTIVE,
          CREATED_BY,
          CREATED_ON
        ) VALUES (
          SEQ_SURRENDER_ID.NEXTVAL,
          :surrenderNo,
          :code,
          SYSDATE,
          :paidYears,
          :totalPaid,
          :gsv,
          :ssv,
          :bonusCalcMethod,
          :bonusElapsedUnits,
          :revBonus,
          :termBonus,
          :totalBonus,
          :grossSv,
          :loanDed,
          :intDed,
          :netPay,
          'REQUESTED',
          'Y',
          :appUser,
          SYSDATE
        )
      `;

      await connection.execute(
        sql,
        {
          surrenderNo,
          code,
          paidYears: valuation.paidYears,
          totalPaid: valuation.totalPremiumsPaid,
          gsv: valuation.guaranteedSV,
          ssv: valuation.specialSV,
          bonusCalcMethod: valuation.bonusCalcMethod || 'MONTHLY',
          bonusElapsedUnits: valuation.bonusElapsedUnits || 0,
          revBonus: valuation.reversionaryBonus || 0,
          termBonus: valuation.terminalBonus || 0,
          totalBonus: valuation.totalAccruedBonus || 0,
          grossSv: valuation.grossSV,
          loanDed: valuation.outstandingLoanPrincipal,
          intDed: valuation.accruedLoanInterest,
          netPay: valuation.netPayableSV,
          appUser
        },
        { autoCommit: false }
      );

      await connection.commit();

      const detail = await this.getSurrenderByNo(surrenderNo);
      return detail!;
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Approve & Settle Surrender Request (Posts GL entries and terminates policy)
   */
  async approveSurrender(
    surrenderNo: string,
    remarks?: string,
    appUser: string = 'POLICY_ADMIN'
  ): Promise<{ surrender: PolicySurrenderRecord; voucherNo: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = surrenderNo.trim();

      const surr = await this.getSurrenderByNo(code);
      if (!surr) {
        throw new Error(`Surrender Request '${code}' not found.`);
      }
      if (surr.STATUS === 'SETTLED') {
        throw new Error(`Surrender Request '${code}' has already been settled.`);
      }

      const voucherNo = await this.generateNumber(connection, 'SEQ_VOUCHER_ID', 'JV');

      // 1. Post GL Accounting Entries:
      // DR: Surrenders Incurred Expense (Gross SV)
      // CR: Policy Loan Asset Recovery (if any)
      // CR: Policy Loan Interest Recovery (if any)
      // CR: Bank Settlement (Net Payable)
      const glEntries: Array<{ code: string; name: string; drCr: 'D' | 'C'; amount: number; narration?: string }> = [
        {
          code: '5102-SURR-CLAIMS-EXP',
          name: 'Surrender & Cash Value Claims Incurred',
          drCr: 'D',
          amount: surr.GROSS_SURRENDER_VALUE,
          narration: `Surrender claim for Policy ${surr.POL_NO} (${code})`
        }
      ];

      if (surr.LOAN_DEDUCTION > 0) {
        glEntries.push({
          code: '1301-POL-LOAN-ASSET',
          name: 'Policy Loans Outstanding Asset',
          drCr: 'C',
          amount: surr.LOAN_DEDUCTION,
          narration: `Principal loan deduction on surrender of Policy ${surr.POL_NO}`
        });
      }

      if (surr.INTEREST_DEDUCTION > 0) {
        glEntries.push({
          code: '4201-LOAN-INT-INC',
          name: 'Policy Loan Interest Income',
          drCr: 'C',
          amount: surr.INTEREST_DEDUCTION,
          narration: `Interest deduction on surrender of Policy ${surr.POL_NO}`
        });
      }

      glEntries.push({
        code: '1101-BANK-CLEARING',
        name: 'Cash / Bank Settlement Account',
        drCr: 'C',
        amount: surr.NET_PAYABLE_AMOUNT,
        narration: `Net surrender settlement payout for Policy ${surr.POL_NO}`
      });

      await this.postGLJournalEntries(
        connection,
        voucherNo,
        'SURRENDER',
        code,
        glEntries,
        appUser
      );

      // 2. Update Surrender Table
      await connection.execute(
        `UPDATE T_POLICY_SURRENDER
         SET 
           STATUS = 'SETTLED',
           APPROVED_BY = :appUser,
           APPROVED_ON = SYSDATE,
           SETTLED_ON = SYSDATE,
           APPROVAL_REMARKS = :remarks,
           GL_VOUCHER_NO = :voucherNo
         WHERE SURRENDER_NO = :code`,
        { appUser, remarks: remarks || 'Surrender authorized and settled', voucherNo, code },
        { autoCommit: false }
      );

      // 3. Update Policy Status to SURRENDERED
      await connection.execute(
        `UPDATE T_POLICY_INFO
         SET POL_STATUS = 'SURRENDERED', MODIFIED_BY = :appUser, MODIFIED_ON = SYSDATE
         WHERE POL_NO = :polNo`,
        { appUser, polNo: surr.POL_NO },
        { autoCommit: false }
      );

      // 4. Close any active loans
      if (surr.LOAN_DEDUCTION > 0) {
        await connection.execute(
          `UPDATE T_POLICY_LOAN
           SET STATUS = 'REPAID', OUTSTANDING_PRINCIPAL = 0, ACCRUED_INTEREST = 0
           WHERE POL_NO = :polNo AND STATUS = 'ACTIVE'`,
          { polNo: surr.POL_NO },
          { autoCommit: false }
        );
      }

      await connection.commit();

      const updated = await this.getSurrenderByNo(code);
      return { surrender: updated!, voucherNo };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Fetch single surrender
   */
  async getSurrenderByNo(surrenderNo: string): Promise<PolicySurrenderRecord | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const sql = `
        SELECT 
          s.SURRENDER_ID,
          s.SURRENDER_NO,
          s.POL_NO,
          TO_CHAR(s.REQUEST_DATE, 'YYYY-MM-DD') AS REQUEST_DATE,
          s.PAID_PREMIUM_YEARS,
          s.TOTAL_PREMIUM_PAID,
          s.GUARANTEED_SV,
          s.SPECIAL_SV,
          s.BONUS_CALC_METHOD,
          NVL(s.BONUS_ELAPSED_UNITS, 0) AS BONUS_ELAPSED_UNITS,
          NVL(s.REVERSIONARY_BONUS, 0) AS REVERSIONARY_BONUS,
          NVL(s.TERMINAL_BONUS, 0) AS TERMINAL_BONUS,
          NVL(s.TOTAL_ACCRUED_BONUS, 0) AS TOTAL_ACCRUED_BONUS,
          s.GROSS_SURRENDER_VALUE,
          s.LOAN_DEDUCTION,
          s.INTEREST_DEDUCTION,
          s.NET_PAYABLE_AMOUNT,
          s.GL_VOUCHER_NO,
          s.STATUS,
          s.APPROVED_BY,
          TO_CHAR(s.APPROVED_ON, 'YYYY-MM-DD HH24:MI:SS') AS APPROVED_ON,
          s.APPROVAL_REMARKS,
          TO_CHAR(s.SETTLED_ON, 'YYYY-MM-DD') AS SETTLED_ON,
          s.IS_ACTIVE,
          s.CREATED_BY,
          TO_CHAR(s.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
          a.PAS_NAME AS CUSTOMER_NAME,
          pr.PROD_NAME,
          p.POL_SUM_ASSURED AS SUM_ASSURED
        FROM T_POLICY_SURRENDER s
        LEFT JOIN T_POLICY_INFO p ON p.POL_NO = s.POL_NO
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = s.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
        WHERE s.SURRENDER_NO = :surrenderNo
      `;
      const res = await connection.execute<PolicySurrenderRecord>(sql, { surrenderNo });
      return res.rows?.[0] || null;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * List all surrenders
   */
  async getAllSurrenders(status?: string, search?: string): Promise<PolicySurrenderRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT 
          s.SURRENDER_ID,
          s.SURRENDER_NO,
          s.POL_NO,
          TO_CHAR(s.REQUEST_DATE, 'YYYY-MM-DD') AS REQUEST_DATE,
          s.PAID_PREMIUM_YEARS,
          s.TOTAL_PREMIUM_PAID,
          s.GUARANTEED_SV,
          s.SPECIAL_SV,
          s.BONUS_CALC_METHOD,
          NVL(s.BONUS_ELAPSED_UNITS, 0) AS BONUS_ELAPSED_UNITS,
          NVL(s.REVERSIONARY_BONUS, 0) AS REVERSIONARY_BONUS,
          NVL(s.TERMINAL_BONUS, 0) AS TERMINAL_BONUS,
          NVL(s.TOTAL_ACCRUED_BONUS, 0) AS TOTAL_ACCRUED_BONUS,
          s.GROSS_SURRENDER_VALUE,
          s.LOAN_DEDUCTION,
          s.INTEREST_DEDUCTION,
          s.NET_PAYABLE_AMOUNT,
          s.GL_VOUCHER_NO,
          s.STATUS,
          s.APPROVED_BY,
          TO_CHAR(s.APPROVED_ON, 'YYYY-MM-DD HH24:MI:SS') AS APPROVED_ON,
          s.APPROVAL_REMARKS,
          TO_CHAR(s.SETTLED_ON, 'YYYY-MM-DD') AS SETTLED_ON,
          s.IS_ACTIVE,
          s.CREATED_BY,
          TO_CHAR(s.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
          a.PAS_NAME AS CUSTOMER_NAME,
          pr.PROD_NAME,
          p.POL_SUM_ASSURED AS SUM_ASSURED
        FROM T_POLICY_SURRENDER s
        LEFT JOIN T_POLICY_INFO p ON p.POL_NO = s.POL_NO
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = s.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
        WHERE s.IS_ACTIVE = 'Y'
      `;
      const binds: any = {};
      if (status && status !== 'ALL') {
        sql += ` AND s.STATUS = :status`;
        binds.status = status;
      }
      if (search && search.trim()) {
        sql += ` AND (
          UPPER(s.SURRENDER_NO) LIKE UPPER(:search) OR
          UPPER(s.POL_NO) LIKE UPPER(:search) OR
          UPPER(a.PAS_NAME) LIKE UPPER(:search)
        )`;
        binds.search = `%${search.trim()}%`;
      }
      sql += ` ORDER BY s.SURRENDER_ID DESC`;

      const res = await connection.execute<PolicySurrenderRecord>(sql, binds);
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 4. MATURITY PROCESSING & CLAIMS SETTLEMENT
  // ===========================================================================

  /**
   * Find Policies Due for Maturity
   */
  async checkMaturityDue(): Promise<any[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const sql = `
        SELECT 
          p.POL_NO,
          p.POL_STATUS,
          p.POL_SUM_ASSURED,
          TO_CHAR(p.POL_MATURITY_DATE, 'YYYY-MM-DD') AS MATURITY_DATE,
          a.PAS_NAME,
          pr.PROD_NAME
        FROM T_POLICY_INFO p
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
        WHERE p.POL_STATUS IN ('IN_FORCE', 'APPROVED')
          AND p.POL_MATURITY_DATE <= SYSDATE + 60
        ORDER BY p.POL_MATURITY_DATE ASC
      `;
      const res = await connection.execute<any>(sql);
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Process and Settle Maturity
   */
  async processMaturitySettlement(
    polNo: string,
    remarks?: string,
    appUser: string = 'POLICY_ADMIN',
    options?: { maturityDate?: string; vestedBonus?: number; terminalBonus?: number }
  ): Promise<{ maturity: PolicyMaturityRecord; voucherNo: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();

      const polSql = `
        SELECT 
          p.POL_NO,
          p.POL_STATUS,
          p.POL_TERM,
          p.POL_SUM_ASSURED,
          p.POL_PAIDUP_SA,
          TO_CHAR(p.POL_MATURITY_DATE, 'YYYY-MM-DD') AS MATURITY_DATE,
          a.PAS_NAME
        FROM T_POLICY_INFO p
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
        WHERE p.POL_NO = :code
      `;
      const polRes = await connection.execute<any>(polSql, { code }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      if (!polRes.rows || polRes.rows.length === 0) {
        throw new Error(`Policy '${code}' not found.`);
      }

      const pol = polRes.rows[0];
      if (!['IN_FORCE', 'APPROVED', 'PAID_UP'].includes(pol.POL_STATUS)) {
        throw new Error(`Policy '${code}' has status '${pol.POL_STATUS}' and cannot be settled for maturity.`);
      }

      const sa = pol.POL_STATUS === 'PAID_UP' && pol.POL_PAIDUP_SA ? Number(pol.POL_PAIDUP_SA) : Number(pol.POL_SUM_ASSURED);
      const matEventDate = options?.maturityDate || pol.POL_MATURITY_DATE || new Date();
      const bonusCalc = await bonusRepository.calculateProRataBonus(connection, {
        prodCode: pol.POL_PROD_CODE,
        sumAssured: sa,
        inceptionDate: pol.POL_INCEPTION_DATE,
        eventDate: matEventDate,
        policyTerm: Number(pol.POL_TERM || 10),
        eventType: 'MATURITY'
      });

      // Product & Year-wise Reversionary Bonus (MONTHLY/DAILY basis) from MTBL_BONUS_RATE
      const vestedBonus =
        options?.vestedBonus !== undefined && !isNaN(Number(options.vestedBonus))
          ? Math.round(Number(options.vestedBonus) * 100) / 100
          : bonusCalc.hasConfig
          ? bonusCalc.reversionaryBonus
          : Math.round(sa * 0.035 * (pol.POL_TERM || 10) * 100) / 100;
      // Product & Year-wise Terminal Bonus from MTBL_BONUS_RATE
      const terminalBonus =
        options?.terminalBonus !== undefined && !isNaN(Number(options.terminalBonus))
          ? Math.round(Number(options.terminalBonus) * 100) / 100
          : bonusCalc.hasConfig
          ? bonusCalc.terminalBonus
          : Math.round(sa * 0.02 * 100) / 100;
      const grossMaturity = Math.round((sa + vestedBonus + terminalBonus) * 100) / 100;

      // Check active loan
      const loanSql = `
        SELECT 
          NVL(SUM(OUTSTANDING_PRINCIPAL), 0) AS LOAN_PRINCIPAL,
          NVL(SUM(ACCRUED_INTEREST), 0) AS LOAN_INTEREST
        FROM T_POLICY_LOAN
        WHERE POL_NO = :code AND STATUS = 'ACTIVE'
      `;
      const loanRes = await connection.execute<any>(loanSql, { code });
      const loanDed = Number(loanRes.rows?.[0]?.LOAN_PRINCIPAL || 0);
      const intDed = Number(loanRes.rows?.[0]?.LOAN_INTEREST || 0);

      const netPayable = Math.max(0, Math.round((grossMaturity - loanDed - intDed) * 100) / 100);

      const maturityNo = await this.generateNumber(connection, 'SEQ_MATURITY_ID', 'MAT');
      const voucherNo = await this.generateNumber(connection, 'SEQ_VOUCHER_ID', 'JV');

      // 1. Insert Maturity Record
      const matSql = `
        INSERT INTO T_POLICY_MATURITY (
          MATURITY_ID,
          MATURITY_NO,
          POL_NO,
          MATURITY_DATE,
          BASIC_SUM_ASSURED,
          VESTED_BONUS_AMOUNT,
          TERMINAL_BONUS_AMOUNT,
          GROSS_MATURITY_AMOUNT,
          LOAN_DEDUCTION,
          INTEREST_DEDUCTION,
          NET_MATURITY_PAYABLE,
          GL_VOUCHER_NO,
          STATUS,
          APPROVED_BY,
          APPROVED_ON,
          APPROVAL_REMARKS,
          SETTLED_ON,
          IS_ACTIVE,
          CREATED_BY,
          CREATED_ON
        ) VALUES (
          SEQ_MATURITY_ID.NEXTVAL,
          :maturityNo,
          :code,
          TO_DATE(:matDate, 'YYYY-MM-DD'),
          :sa,
          :vestedBonus,
          :terminalBonus,
          :grossMaturity,
          :loanDed,
          :intDed,
          :netPayable,
          :voucherNo,
          'SETTLED',
          :appUser,
          SYSDATE,
          :remarks,
          SYSDATE,
          'Y',
          :appUser,
          SYSDATE
        )
      `;

      await connection.execute(
        matSql,
        {
          maturityNo,
          code,
          matDate: (options?.maturityDate && options.maturityDate.slice(0, 10)) || pol.MATURITY_DATE || new Date().toISOString().slice(0, 10),
          sa,
          vestedBonus,
          terminalBonus,
          grossMaturity,
          loanDed,
          intDed,
          netPayable,
          voucherNo,
          remarks: remarks || 'Full Maturity Benefit Settled',
          appUser
        },
        { autoCommit: false }
      );

      // 2. Post GL Entries
      // DR: Maturity Claims Incurred (Gross Maturity)
      // CR: Policy Loan Recovery (if any)
      // CR: Bank Settlement (Net Payable)
      const glEntries: Array<{ code: string; name: string; drCr: 'D' | 'C'; amount: number; narration?: string }> = [
        {
          code: '5101-MAT-CLAIMS-EXP',
          name: 'Policy Maturity Claims Incurred',
          drCr: 'D',
          amount: grossMaturity,
          narration: `Maturity claim for Policy ${code} (${pol.PAS_NAME || 'Assured'})`
        }
      ];

      if (loanDed > 0) {
        glEntries.push({
          code: '1301-POL-LOAN-ASSET',
          name: 'Policy Loans Outstanding Asset',
          drCr: 'C',
          amount: loanDed,
          narration: `Principal loan deduction on maturity of Policy ${code}`
        });
      }

      if (intDed > 0) {
        glEntries.push({
          code: '4201-LOAN-INT-INC',
          name: 'Policy Loan Interest Income',
          drCr: 'C',
          amount: intDed,
          narration: `Interest deduction on maturity of Policy ${code}`
        });
      }

      glEntries.push({
        code: '1101-BANK-CLEARING',
        name: 'Cash / Bank Settlement Account',
        drCr: 'C',
        amount: netPayable,
        narration: `Net maturity settlement for Policy ${code}`
      });

      await this.postGLJournalEntries(connection, voucherNo, 'MATURITY', maturityNo, glEntries, appUser);

      // 3. Update Policy Status to MATURED
      await connection.execute(
        `UPDATE T_POLICY_INFO 
         SET POL_STATUS = 'MATURED', MODIFIED_BY = :appUser, MODIFIED_ON = SYSDATE 
         WHERE POL_NO = :code`,
        { appUser, code },
        { autoCommit: false }
      );

      // 4. Close loans
      if (loanDed > 0) {
        await connection.execute(
          `UPDATE T_POLICY_LOAN
           SET STATUS = 'REPAID', OUTSTANDING_PRINCIPAL = 0, ACCRUED_INTEREST = 0
           WHERE POL_NO = :code AND STATUS = 'ACTIVE'`,
          { code },
          { autoCommit: false }
        );
      }

      await connection.commit();

      const matRecord = await this.getMaturityByNo(maturityNo);
      return { maturity: matRecord!, voucherNo };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Fetch single maturity record
   */
  async getMaturityByNo(maturityNo: string): Promise<PolicyMaturityRecord | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const sql = `
        SELECT 
          m.MATURITY_ID,
          m.MATURITY_NO,
          m.POL_NO,
          TO_CHAR(m.MATURITY_DATE, 'YYYY-MM-DD') AS MATURITY_DATE,
          m.BASIC_SUM_ASSURED,
          m.VESTED_BONUS_AMOUNT,
          m.TERMINAL_BONUS_AMOUNT,
          m.GROSS_MATURITY_AMOUNT,
          m.LOAN_DEDUCTION,
          m.INTEREST_DEDUCTION,
          m.NET_MATURITY_PAYABLE,
          m.GL_VOUCHER_NO,
          m.STATUS,
          m.APPROVED_BY,
          TO_CHAR(m.APPROVED_ON, 'YYYY-MM-DD HH24:MI:SS') AS APPROVED_ON,
          m.APPROVAL_REMARKS,
          TO_CHAR(m.SETTLED_ON, 'YYYY-MM-DD') AS SETTLED_ON,
          m.IS_ACTIVE,
          m.CREATED_BY,
          TO_CHAR(m.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
          a.PAS_NAME AS CUSTOMER_NAME,
          pr.PROD_NAME
        FROM T_POLICY_MATURITY m
        LEFT JOIN T_POLICY_INFO p ON p.POL_NO = m.POL_NO
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = m.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
        WHERE m.MATURITY_NO = :maturityNo
      `;
      const res = await connection.execute<PolicyMaturityRecord>(sql, { maturityNo });
      return res.rows?.[0] || null;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * List all maturities
   */
  async getAllMaturities(status?: string, search?: string): Promise<PolicyMaturityRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT 
          m.MATURITY_ID,
          m.MATURITY_NO,
          m.POL_NO,
          TO_CHAR(m.MATURITY_DATE, 'YYYY-MM-DD') AS MATURITY_DATE,
          m.BASIC_SUM_ASSURED,
          m.VESTED_BONUS_AMOUNT,
          m.TERMINAL_BONUS_AMOUNT,
          m.GROSS_MATURITY_AMOUNT,
          m.LOAN_DEDUCTION,
          m.INTEREST_DEDUCTION,
          m.NET_MATURITY_PAYABLE,
          m.GL_VOUCHER_NO,
          m.STATUS,
          m.APPROVED_BY,
          TO_CHAR(m.APPROVED_ON, 'YYYY-MM-DD HH24:MI:SS') AS APPROVED_ON,
          m.APPROVAL_REMARKS,
          TO_CHAR(m.SETTLED_ON, 'YYYY-MM-DD') AS SETTLED_ON,
          m.IS_ACTIVE,
          m.CREATED_BY,
          TO_CHAR(m.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
          a.PAS_NAME AS CUSTOMER_NAME,
          pr.PROD_NAME
        FROM T_POLICY_MATURITY m
        LEFT JOIN T_POLICY_INFO p ON p.POL_NO = m.POL_NO
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = m.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
        WHERE m.IS_ACTIVE = 'Y'
      `;
      const binds: any = {};
      if (status && status !== 'ALL') {
        sql += ` AND m.STATUS = :status`;
        binds.status = status;
      }
      if (search && search.trim()) {
        sql += ` AND (
          UPPER(m.MATURITY_NO) LIKE UPPER(:search) OR
          UPPER(m.POL_NO) LIKE UPPER(:search) OR
          UPPER(a.PAS_NAME) LIKE UPPER(:search)
        )`;
        binds.search = `%${search.trim()}%`;
      }
      sql += ` ORDER BY m.MATURITY_ID DESC`;

      const res = await connection.execute<PolicyMaturityRecord>(sql, binds);
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 5. POLICY LOANS & REPAYMENTS
  // ===========================================================================

  /**
   * Check Policy Loan Eligibility
   */
  async checkLoanEligibility(polNo: string, overrideMinYears: boolean = false): Promise<LoanEligibilityResult> {
    const valuation = await this.checkSurrenderEligibility(polNo, overrideMinYears);
    const maxPct = 80;
    const maxLoan = Math.round(valuation.grossSV * 0.80 * 100) / 100;
    const available = Math.max(0, Math.round((maxLoan - valuation.outstandingLoanPrincipal) * 100) / 100);

    const isEligible = valuation.isEligible && available >= 500;
    const ineligibilityReason = !valuation.isEligible
      ? valuation.ineligibilityReason
      : available < 500
      ? `Maximum loan capacity reached or below minimum borrowing threshold of ${getCachedCurrencyCode()} 500.`
      : undefined;

    return {
      polNo,
      customerName: valuation.customerName,
      planType: 'ENDOWMENT',
      isEligible,
      ineligibilityReason,
      currentSurrenderValue: valuation.grossSV,
      maxLoanPercentage: maxPct,
      maxEligibleLoanAmount: maxLoan,
      existingLoanPrincipal: valuation.outstandingLoanPrincipal,
      existingLoanInterest: valuation.accruedLoanInterest,
      netAvailableLoanAmount: available
    };
  },

  /**
   * Disburse Policy Loan
   */
  async disburseLoan(
    polNo: string,
    loanAmount: number,
    remarks?: string,
    appUser: string = 'POLICY_ADMIN',
    overrideMinYears: boolean = false
  ): Promise<{ loan: PolicyLoanRecord; voucherNo: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();

      const elig = await this.checkLoanEligibility(code, overrideMinYears);
      if (!elig.isEligible) {
        throw new Error(elig.ineligibilityReason || 'Policy is not eligible for a loan.');
      }
      if (loanAmount > elig.netAvailableLoanAmount) {
        throw new Error(
          `Requested loan amount (${getCachedCurrencyCode()} ${loanAmount}) exceeds net available borrowing limit of ${getCachedCurrencyCode()} ${elig.netAvailableLoanAmount}.`
        );
      }

      const loanNo = await this.generateNumber(connection, 'SEQ_LOAN_ID', 'LON');
      const voucherNo = await this.generateNumber(connection, 'SEQ_VOUCHER_ID', 'JV');

      // 1. Insert Policy Loan
      const loanSql = `
        INSERT INTO T_POLICY_LOAN (
          LOAN_ID,
          LOAN_NO,
          POL_NO,
          LOAN_DATE,
          SURRENDER_VALUE_AT_LOAN,
          MAX_ELIGIBLE_LOAN,
          DISBURSED_AMOUNT,
          INTEREST_RATE_PCT,
          OUTSTANDING_PRINCIPAL,
          ACCRUED_INTEREST,
          TOTAL_INTEREST_PAID,
          TOTAL_PRINCIPAL_REPAID,
          GL_VOUCHER_NO,
          STATUS,
          IS_ACTIVE,
          CREATED_BY,
          CREATED_ON
        ) VALUES (
          SEQ_LOAN_ID.NEXTVAL,
          :loanNo,
          :code,
          SYSDATE,
          :svAtLoan,
          :maxLoan,
          :disbursed,
          8.00,
          :disbursed,
          0,
          0,
          0,
          :voucherNo,
          'ACTIVE',
          'Y',
          :appUser,
          SYSDATE
        )
      `;

      await connection.execute(
        loanSql,
        {
          loanNo,
          code,
          svAtLoan: elig.currentSurrenderValue,
          maxLoan: elig.maxEligibleLoanAmount,
          disbursed: loanAmount,
          voucherNo,
          appUser
        },
        { autoCommit: false }
      );

      // 2. Post GL Entries
      // DR: Policy Loans Asset
      // CR: Bank Settlement Account
      await this.postGLJournalEntries(
        connection,
        voucherNo,
        'LOAN_DISBURSE',
        loanNo,
        [
          {
            code: '1301-POL-LOAN-ASSET',
            name: 'Policy Loans Outstanding Asset',
            drCr: 'D',
            amount: loanAmount,
            narration: `Policy Loan disbursement on Policy ${code} (${loanNo})`
          },
          {
            code: '1101-BANK-CLEARING',
            name: 'Cash / Bank Settlement Account',
            drCr: 'C',
            amount: loanAmount,
            narration: `Loan payout transfer for Policy ${code}`
          }
        ],
        appUser
      );

      await connection.commit();

      const loan = await this.getLoanByNo(loanNo);
      return { loan: loan!, voucherNo };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Record Policy Loan Repayment
   */
  async repayLoan(
    loanNo: string,
    principalPaid: number,
    interestPaid: number,
    payMode: any = 'CASH',
    transactionRef?: string,
    appUser: string = 'ADMIN'
  ): Promise<{ repayment: PolicyLoanRepaymentRecord; loan: PolicyLoanRecord; voucherNo: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = loanNo.trim();

      const loan = await this.getLoanByNo(code);
      if (!loan) {
        throw new Error(`Loan '${code}' not found.`);
      }
      if (loan.STATUS !== 'ACTIVE') {
        throw new Error(`Loan '${code}' is already fully repaid or closed.`);
      }

      const totalPaid = Math.round((principalPaid + interestPaid) * 100) / 100;
      if (totalPaid <= 0) {
        throw new Error(`Total repayment amount must be greater than zero.`);
      }

      const repaymentNo = await this.generateNumber(connection, 'SEQ_REPAYMENT_ID', 'LRP');
      const voucherNo = await this.generateNumber(connection, 'SEQ_VOUCHER_ID', 'JV');

      // 1. Insert Repayment Record
      const repSql = `
        INSERT INTO T_POLICY_LOAN_REPAYMENT (
          REPAYMENT_ID,
          REPAYMENT_NO,
          LOAN_NO,
          POL_NO,
          REPAYMENT_DATE,
          PRINCIPAL_PAID,
          INTEREST_PAID,
          TOTAL_PAID,
          PAY_MODE,
          TRANSACTION_REF,
          GL_VOUCHER_NO,
          RECEIVED_BY,
          CREATED_ON
        ) VALUES (
          SEQ_REPAYMENT_ID.NEXTVAL,
          :repaymentNo,
          :code,
          :polNo,
          SYSDATE,
          :principalPaid,
          :interestPaid,
          :totalPaid,
          :payMode,
          :transactionRef,
          :voucherNo,
          :appUser,
          SYSDATE
        )
      `;

      await connection.execute(
        repSql,
        {
          repaymentNo,
          code,
          polNo: loan.POL_NO,
          principalPaid,
          interestPaid,
          totalPaid,
          payMode: payMode || 'CASH',
          transactionRef: transactionRef || null,
          voucherNo,
          appUser
        },
        { autoCommit: false }
      );

      // 2. Post GL Entries
      // DR: Bank Clearing
      // CR: Policy Loans Asset (Principal)
      // CR: Policy Loan Interest Income (Interest)
      const glEntries: Array<{ code: string; name: string; drCr: 'D' | 'C'; amount: number; narration?: string }> = [
        {
          code: '1101-BANK-CLEARING',
          name: 'Cash / Bank Collections Clearing Account',
          drCr: 'D',
          amount: totalPaid,
          narration: `Loan repayment received for Loan ${code} (Policy ${loan.POL_NO})`
        }
      ];

      if (principalPaid > 0) {
        glEntries.push({
          code: '1301-POL-LOAN-ASSET',
          name: 'Policy Loans Outstanding Asset',
          drCr: 'C',
          amount: principalPaid,
          narration: `Principal recovery on Loan ${code}`
        });
      }

      if (interestPaid > 0) {
        glEntries.push({
          code: '4201-LOAN-INT-INC',
          name: 'Policy Loan Interest Income',
          drCr: 'C',
          amount: interestPaid,
          narration: `Interest payment on Loan ${code}`
        });
      }

      await this.postGLJournalEntries(connection, voucherNo, 'LOAN_REPAY', repaymentNo, glEntries, appUser);

      // 3. Update Loan Balance
      const newPrincipal = Math.max(0, loan.OUTSTANDING_PRINCIPAL - principalPaid);
      const isFullyRepaid = newPrincipal <= 0.05;

      await connection.execute(
        `UPDATE T_POLICY_LOAN
         SET 
           OUTSTANDING_PRINCIPAL = :newPrincipal,
           TOTAL_PRINCIPAL_REPAID = TOTAL_PRINCIPAL_REPAID + :principalPaid,
           TOTAL_INTEREST_PAID = TOTAL_INTEREST_PAID + :interestPaid,
           STATUS = CASE WHEN :isFullyRepaid = 'Y' THEN 'REPAID' ELSE STATUS END
         WHERE LOAN_NO = :code`,
        {
          newPrincipal,
          principalPaid,
          interestPaid,
          isFullyRepaid: isFullyRepaid ? 'Y' : 'N',
          code
        },
        { autoCommit: false }
      );

      await connection.commit();

      const updatedLoan = await this.getLoanByNo(code);
      const repRecord: PolicyLoanRepaymentRecord = {
        REPAYMENT_ID: 1,
        REPAYMENT_NO: repaymentNo,
        LOAN_NO: code,
        POL_NO: loan.POL_NO,
        REPAYMENT_DATE: new Date().toISOString().slice(0, 10),
        PRINCIPAL_PAID: principalPaid,
        INTEREST_PAID: interestPaid,
        TOTAL_PAID: totalPaid,
        PAY_MODE: payMode,
        TRANSACTION_REF: transactionRef || null,
        GL_VOUCHER_NO: voucherNo,
        RECEIVED_BY: appUser,
        CREATED_ON: new Date().toISOString()
      };

      return { repayment: repRecord, loan: updatedLoan!, voucherNo };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Fetch single loan
   */
  async getLoanByNo(loanNo: string): Promise<PolicyLoanRecord | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const sql = `
        SELECT 
          l.LOAN_ID,
          l.LOAN_NO,
          l.POL_NO,
          TO_CHAR(l.LOAN_DATE, 'YYYY-MM-DD') AS LOAN_DATE,
          l.SURRENDER_VALUE_AT_LOAN,
          l.MAX_ELIGIBLE_LOAN,
          l.DISBURSED_AMOUNT,
          l.INTEREST_RATE_PCT,
          l.OUTSTANDING_PRINCIPAL,
          l.ACCRUED_INTEREST,
          l.TOTAL_INTEREST_PAID,
          l.TOTAL_PRINCIPAL_REPAID,
          l.GL_VOUCHER_NO,
          l.STATUS,
          l.IS_ACTIVE,
          l.CREATED_BY,
          TO_CHAR(l.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
          a.PAS_NAME AS CUSTOMER_NAME,
          pr.PROD_NAME
        FROM T_POLICY_LOAN l
        LEFT JOIN T_POLICY_INFO p ON p.POL_NO = l.POL_NO
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = l.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
        WHERE l.LOAN_NO = :loanNo
      `;
      const res = await connection.execute<PolicyLoanRecord>(sql, { loanNo });
      return res.rows?.[0] || null;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * List all policy loans
   */
  async getAllLoans(status?: string, search?: string): Promise<PolicyLoanRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT 
          l.LOAN_ID,
          l.LOAN_NO,
          l.POL_NO,
          TO_CHAR(l.LOAN_DATE, 'YYYY-MM-DD') AS LOAN_DATE,
          l.SURRENDER_VALUE_AT_LOAN,
          l.MAX_ELIGIBLE_LOAN,
          l.DISBURSED_AMOUNT,
          l.INTEREST_RATE_PCT,
          l.OUTSTANDING_PRINCIPAL,
          l.ACCRUED_INTEREST,
          l.TOTAL_INTEREST_PAID,
          l.TOTAL_PRINCIPAL_REPAID,
          l.GL_VOUCHER_NO,
          l.STATUS,
          l.IS_ACTIVE,
          l.CREATED_BY,
          TO_CHAR(l.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
          a.PAS_NAME AS CUSTOMER_NAME,
          pr.PROD_NAME
        FROM T_POLICY_LOAN l
        LEFT JOIN T_POLICY_INFO p ON p.POL_NO = l.POL_NO
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = l.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
        WHERE l.IS_ACTIVE = 'Y'
      `;
      const binds: any = {};
      if (status && status !== 'ALL') {
        sql += ` AND l.STATUS = :status`;
        binds.status = status;
      }
      if (search && search.trim()) {
        sql += ` AND (
          UPPER(l.LOAN_NO) LIKE UPPER(:search) OR
          UPPER(l.POL_NO) LIKE UPPER(:search) OR
          UPPER(a.PAS_NAME) LIKE UPPER(:search)
        )`;
        binds.search = `%${search.trim()}%`;
      }
      sql += ` ORDER BY l.LOAN_ID DESC`;

      const res = await connection.execute<PolicyLoanRecord>(sql, binds);
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 6. GENERAL LEDGER (GL) ACCOUNTING ENTRIES QUERY
  // ===========================================================================

  /**
   * List all GL Journal entries
   */
  async getJournalEntries(
    voucherNo?: string,
    sourceRefNo?: string,
    txnSource?: string
  ): Promise<GLJournalEntryRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT 
          ENTRY_ID,
          JOURNAL_VOUCHER_NO,
          TO_CHAR(VOUCHER_DATE, 'YYYY-MM-DD HH24:MI:SS') AS VOUCHER_DATE,
          TXN_SOURCE,
          SOURCE_REF_NO,
          GL_ACCOUNT_CODE,
          GL_ACCOUNT_NAME,
          DR_CR_FLAG,
          AMOUNT,
          NARRATION,
          CREATED_BY,
          TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
        FROM T_GL_JOURNAL_ENTRY
        WHERE 1=1
      `;
      const binds: any = {};
      if (voucherNo && voucherNo.trim()) {
        sql += ` AND UPPER(JOURNAL_VOUCHER_NO) LIKE UPPER(:voucherNo)`;
        binds.voucherNo = `%${voucherNo.trim()}%`;
      }
      if (sourceRefNo && sourceRefNo.trim()) {
        sql += ` AND UPPER(SOURCE_REF_NO) LIKE UPPER(:sourceRefNo)`;
        binds.sourceRefNo = `%${sourceRefNo.trim()}%`;
      }
      if (txnSource && txnSource !== 'ALL') {
        sql += ` AND TXN_SOURCE = :txnSource`;
        binds.txnSource = txnSource;
      }
      sql += ` ORDER BY ENTRY_ID DESC`;

      const res = await connection.execute<GLJournalEntryRecord>(sql, binds);
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 7. PAYROLL BULK PREMIUM COLLECTION (IL MODULE)
  // ===========================================================================

  /**
   * List all distinct Payroll Codes configured across IL Policies & Proposals
   * with employee policy counts, sum assured, and installment totals.
   */
  async getPayrollCodes(): Promise<PayrollCodeSummary[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const sql = `
        WITH all_codes AS (
          SELECT UPPER(TRIM(PAS_PAYROLL_CODE)) AS PAYROLL_CODE
          FROM T_POLICY_ASSURED
          WHERE PAS_PAYROLL_CODE IS NOT NULL AND TRIM(PAS_PAYROLL_CODE) IS NOT NULL
          UNION
          SELECT UPPER(TRIM(PAS_PAYROLL_CODE)) AS PAYROLL_CODE
          FROM T_PROPOSAL_ASSURED
          WHERE PAS_PAYROLL_CODE IS NOT NULL AND TRIM(PAS_PAYROLL_CODE) IS NOT NULL
        ),
        pol_stats AS (
          SELECT
            UPPER(TRIM(a.PAS_PAYROLL_CODE)) AS PAYROLL_CODE,
            COUNT(p.POL_NO) AS POLICY_COUNT,
            SUM(CASE WHEN p.POL_STATUS IN ('IN_FORCE', 'APPROVED', 'LAPSED') THEN 1 ELSE 0 END) AS IN_FORCE_COUNT,
            SUM(NVL(p.POL_SUM_ASSURED, 0)) AS TOTAL_SUM_ASSURED,
            SUM(CASE WHEN p.POL_STATUS IN ('IN_FORCE', 'APPROVED', 'LAPSED')
                     THEN NVL(p.POL_INSTALLMENT_PREM, NVL(s.PPS_INSTALLMENT_PREM, 0))
                     ELSE 0 END) AS TOTAL_INSTALLMENT_PREM,
            SUM(CASE WHEN p.POL_STATUS IN ('IN_FORCE', 'APPROVED', 'LAPSED')
                     AND NOT EXISTS (
                       SELECT 1 FROM T_POLICY_PREMIUM_RECEIPT r
                       WHERE r.POL_NO = p.POL_NO
                         AND r.RECEIPT_TYPE = 'RPR'
                         AND r.STATUS = 'ACTIVE'
                         AND r.IS_ACTIVE = 'Y'
                         AND TRUNC(r.DUE_DATE) = TRUNC(NVL(
                           p.POL_NEXT_DUE_DATE,
                           ADD_MONTHS(NVL(p.POL_INCEPTION_DATE, p.POL_DATE),
                             CASE p.POL_PAY_FREQ WHEN 'MONTHLY' THEN 1 WHEN 'QUARTERLY' THEN 3 WHEN 'SEMI_ANNUAL' THEN 6 ELSE 12 END)
                         ))
                     ) THEN 1 ELSE 0 END) AS DUE_COUNT
          FROM T_POLICY_INFO p
          INNER JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
          LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
          WHERE a.PAS_PAYROLL_CODE IS NOT NULL AND TRIM(a.PAS_PAYROLL_CODE) IS NOT NULL
          GROUP BY UPPER(TRIM(a.PAS_PAYROLL_CODE))
        ),
        prop_stats AS (
          SELECT UPPER(TRIM(PAS_PAYROLL_CODE)) AS PAYROLL_CODE, COUNT(*) AS PROPOSAL_COUNT
          FROM T_PROPOSAL_ASSURED
          WHERE PAS_PAYROLL_CODE IS NOT NULL AND TRIM(PAS_PAYROLL_CODE) IS NOT NULL
          GROUP BY UPPER(TRIM(PAS_PAYROLL_CODE))
        )
        SELECT
          c.PAYROLL_CODE,
          NVL(ps.POLICY_COUNT, 0) AS POLICY_COUNT,
          NVL(ps.IN_FORCE_COUNT, 0) AS IN_FORCE_COUNT,
          NVL(prs.PROPOSAL_COUNT, 0) AS PROPOSAL_COUNT,
          NVL(ps.TOTAL_SUM_ASSURED, 0) AS TOTAL_SUM_ASSURED,
          NVL(ps.TOTAL_INSTALLMENT_PREM, 0) AS TOTAL_INSTALLMENT_PREM,
          NVL(ps.DUE_COUNT, 0) AS DUE_COUNT
        FROM all_codes c
        LEFT JOIN pol_stats ps ON ps.PAYROLL_CODE = c.PAYROLL_CODE
        LEFT JOIN prop_stats prs ON prs.PAYROLL_CODE = c.PAYROLL_CODE
        ORDER BY c.PAYROLL_CODE ASC
      `;
      const res = await connection.execute<PayrollCodeSummary>(sql, {}, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Fetch all IL policies & their next due premiums for a Payroll Code (or 'ALL' payroll-enrolled policies)
   */
  async getPayrollDuePolicies(
    payrollCode?: string,
    asOfDate?: string
  ): Promise<{
    payrollCode: string;
    asOfDate: string;
    summary: {
      totalEmployees: number;
      dueCount: number;
      overdueCount: number;
      alreadyPaidCount: number;
      totalDueAmount: number;
      totalSumAssured: number;
    };
    rows: PayrollDuePolicyRow[];
  }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const targetCode = payrollCode && payrollCode.trim() ? payrollCode.trim().toUpperCase() : 'ALL';
      const refDate = asOfDate && asOfDate.trim() ? asOfDate.trim().slice(0, 10) : new Date().toISOString().slice(0, 10);

      let sql = `
        SELECT
          p.POL_NO,
          p.PROP_NO,
          UPPER(TRIM(a.PAS_PAYROLL_CODE)) AS PAYROLL_CODE,
          a.PAS_NAME AS INSURED_NAME,
          a.PAS_ID_NO AS ID_NO,
          a.PAS_MOBILE AS MOBILE,
          p.POL_PROD_CODE AS PROD_CODE,
          NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
          p.POL_STATUS,
          p.POL_PAY_FREQ AS PAY_FREQ,
          NVL(p.POL_SUM_ASSURED, 0) AS SUM_ASSURED,
          NVL(p.POL_INSTALLMENT_PREM, NVL(s.PPS_INSTALLMENT_PREM, 0)) AS INSTALLMENT_PREM,
          TO_CHAR(
            NVL(
              p.POL_NEXT_DUE_DATE,
              ADD_MONTHS(
                NVL(p.POL_INCEPTION_DATE, p.POL_DATE),
                CASE p.POL_PAY_FREQ
                  WHEN 'MONTHLY' THEN 1
                  WHEN 'QUARTERLY' THEN 3
                  WHEN 'SEMI_ANNUAL' THEN 6
                  ELSE 12
                END
              )
            ),
            'YYYY-MM-DD'
          ) AS NEXT_DUE_DATE,
          TO_CHAR(p.POL_LAST_PREM_DATE, 'YYYY-MM-DD') AS LAST_PREM_DATE,
          NVL(p.POL_TOTAL_PREM_PAID, 0) AS TOTAL_PREM_PAID,
          (
            SELECT COUNT(1)
            FROM T_POLICY_PREMIUM_RECEIPT r
            WHERE r.POL_NO = p.POL_NO
              AND r.RECEIPT_TYPE = 'RPR'
              AND r.STATUS = 'ACTIVE'
              AND r.IS_ACTIVE = 'Y'
              AND TRUNC(r.DUE_DATE) = TRUNC(
                NVL(
                  p.POL_NEXT_DUE_DATE,
                  ADD_MONTHS(
                    NVL(p.POL_INCEPTION_DATE, p.POL_DATE),
                    CASE p.POL_PAY_FREQ
                      WHEN 'MONTHLY' THEN 1
                      WHEN 'QUARTERLY' THEN 3
                      WHEN 'SEMI_ANNUAL' THEN 6
                      ELSE 12
                    END
                  )
                )
              )
          ) AS PAID_CNT,
          TRUNC(TO_DATE(:refDate, 'YYYY-MM-DD')) - TRUNC(
            NVL(
              p.POL_NEXT_DUE_DATE,
              ADD_MONTHS(
                NVL(p.POL_INCEPTION_DATE, p.POL_DATE),
                CASE p.POL_PAY_FREQ
                  WHEN 'MONTHLY' THEN 1
                  WHEN 'QUARTERLY' THEN 3
                  WHEN 'SEMI_ANNUAL' THEN 6
                  ELSE 12
                END
              )
            )
          ) AS DAYS_DIFF
        FROM T_POLICY_INFO p
        INNER JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
        LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
        WHERE a.PAS_PAYROLL_CODE IS NOT NULL
          AND TRIM(a.PAS_PAYROLL_CODE) IS NOT NULL
          AND p.POL_STATUS IN ('IN_FORCE', 'APPROVED', 'LAPSED')
      `;

      const binds: Record<string, any> = { refDate };
      if (targetCode !== 'ALL') {
        sql += ` AND UPPER(TRIM(a.PAS_PAYROLL_CODE)) = :targetCode`;
        binds.targetCode = targetCode;
      }

      sql += ` ORDER BY UPPER(TRIM(a.PAS_PAYROLL_CODE)), p.POL_NO`;

      const res = await connection.execute<any>(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      const rows: PayrollDuePolicyRow[] = (res.rows || []).map((r: any) => {
        const alreadyPaid = Number(r.PAID_CNT || 0) > 0;
        const daysDiff = Number(r.DAYS_DIFF || 0);
        let dueStatus: PayrollDuePolicyRow['DUE_STATUS'] = 'UPCOMING';
        if (alreadyPaid) dueStatus = 'PAID';
        else if (daysDiff > 0) dueStatus = 'OVERDUE';
        else if (daysDiff === 0) dueStatus = 'DUE_TODAY';
        else dueStatus = 'UPCOMING';

        return {
          POL_NO: r.POL_NO,
          PROP_NO: r.PROP_NO,
          PAYROLL_CODE: r.PAYROLL_CODE,
          INSURED_NAME: r.INSURED_NAME || 'Unknown',
          ID_NO: r.ID_NO || null,
          MOBILE: r.MOBILE || null,
          PROD_CODE: r.PROD_CODE,
          PROD_NAME: r.PROD_NAME,
          POL_STATUS: r.POL_STATUS,
          PAY_FREQ: r.PAY_FREQ,
          SUM_ASSURED: Number(r.SUM_ASSURED || 0),
          INSTALLMENT_PREM: Number(r.INSTALLMENT_PREM || 0),
          NEXT_DUE_DATE: r.NEXT_DUE_DATE,
          LAST_PREM_DATE: r.LAST_PREM_DATE || null,
          TOTAL_PREM_PAID: Number(r.TOTAL_PREM_PAID || 0),
          ALREADY_PAID_FOR_DUE: alreadyPaid,
          DUE_STATUS: dueStatus,
          DAYS_OVERDUE: daysDiff > 0 ? daysDiff : 0
        };
      });

      const dueRows = rows.filter(r => !r.ALREADY_PAID_FOR_DUE);
      return {
        payrollCode: targetCode,
        asOfDate: refDate,
        summary: {
          totalEmployees: rows.length,
          dueCount: dueRows.length,
          overdueCount: rows.filter(r => r.DUE_STATUS === 'OVERDUE').length,
          alreadyPaidCount: rows.filter(r => r.ALREADY_PAID_FOR_DUE).length,
          totalDueAmount: Math.round(dueRows.reduce((s, r) => s + r.INSTALLMENT_PREM, 0) * 100) / 100,
          totalSumAssured: Math.round(rows.reduce((s, r) => s + r.SUM_ASSURED, 0) * 100) / 100
        },
        rows
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Assign or update Payroll Code on existing IL Policies (and their source Proposals)
   */
  async assignPayrollCodeToPolicies(
    payrollCode: string,
    polNos: string[],
    appUser: string = 'ADMIN'
  ): Promise<{ updatedCount: number; payrollCode: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = payrollCode.trim().toUpperCase();
      if (!code) throw new Error('Payroll code is required.');
      if (!polNos || polNos.length === 0) throw new Error('At least one Policy Number must be selected.');

      let updatedCount = 0;
      for (const rawPol of polNos) {
        const polNo = String(rawPol).trim();
        if (!polNo) continue;
        const r1 = await connection.execute(
          `UPDATE T_POLICY_ASSURED
           SET PAS_PAYROLL_CODE = :code, MODIFIED_BY = :appUser, MODIFIED_ON = SYSDATE
           WHERE POL_NO = :polNo`,
          { code, appUser: appUser.substring(0, 26), polNo },
          { autoCommit: false }
        );
        if ((r1.rowsAffected || 0) > 0) {
          updatedCount += r1.rowsAffected || 0;
          await connection.execute(
            `UPDATE T_PROPOSAL_ASSURED
             SET PAS_PAYROLL_CODE = :code, MODIFIED_BY = :appUser, MODIFIED_ON = SYSDATE
             WHERE PROP_NO IN (SELECT PROP_NO FROM T_POLICY_INFO WHERE POL_NO = :polNo)`,
            { code, appUser: appUser.substring(0, 26), polNo },
            { autoCommit: false }
          );
        }
      }

      await connection.commit();
      return { updatedCount, payrollCode: code };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Validate a batch of uploaded or manually selected Payroll rows before posting
   */
  async validateBulkPayrollRows(
    expectedPayrollCode: string | undefined,
    rows: PayrollBulkRowInput[]
  ): Promise<{
    summary: {
      totalRows: number;
      readyCount: number;
      duplicateCount: number;
      invalidCount: number;
      totalReadyAmount: number;
    };
    rows: PayrollBulkValidationRow[];
  }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const filterCode = expectedPayrollCode && expectedPayrollCode.trim() && expectedPayrollCode.trim().toUpperCase() !== 'ALL'
        ? expectedPayrollCode.trim().toUpperCase()
        : null;
      const todayStr = new Date().toISOString().slice(0, 10);
      const seenKeys = new Set<string>();
      const results: PayrollBulkValidationRow[] = [];

      for (let i = 0; i < rows.length; i++) {
        const input = rows[i];
        const rowNo = input.rowNo || i + 1;
        const polNo = String(input.polNo || '').trim().toUpperCase();
        const paidDate = (input.paidDate && String(input.paidDate).trim().slice(0, 10)) || todayStr;
        const payMode: PayMode = (['CASH', 'CHEQUE', 'BANK_TRANSFER', 'CARD', 'PAYROLL'].includes(
          String(input.payMode || 'PAYROLL').toUpperCase()
        )
          ? String(input.payMode || 'PAYROLL').toUpperCase()
          : 'PAYROLL') as PayMode;

        if (!polNo) {
          results.push({
            rowNo,
            polNo: '',
            payrollCode: String(input.payrollCode || filterCode || '').toUpperCase(),
            insuredName: input.insuredName || '',
            prodName: '',
            polStatus: '',
            dueDate: input.dueDate || '',
            expectedDueDate: '',
            expectedAmount: 0,
            paidAmount: Number(input.paidAmount || 0),
            paidDate,
            payMode,
            transactionRef: input.transactionRef || '',
            remarks: input.remarks || '',
            valid: false,
            status: 'INVALID',
            reason: 'Missing Policy Number'
          });
          continue;
        }

        const polRes = await connection.execute<any>(
          `SELECT
             p.POL_NO,
             p.POL_STATUS,
             p.POL_PAY_FREQ,
             NVL(p.POL_INSTALLMENT_PREM, NVL(s.PPS_INSTALLMENT_PREM, 0)) AS INSTALLMENT_PREM,
             NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
             a.PAS_NAME,
             UPPER(TRIM(a.PAS_PAYROLL_CODE)) AS PAS_PAYROLL_CODE,
             TO_CHAR(
               NVL(
                 p.POL_NEXT_DUE_DATE,
                 ADD_MONTHS(NVL(p.POL_INCEPTION_DATE, p.POL_DATE),
                   CASE p.POL_PAY_FREQ WHEN 'MONTHLY' THEN 1 WHEN 'QUARTERLY' THEN 3 WHEN 'SEMI_ANNUAL' THEN 6 ELSE 12 END)
               ),
               'YYYY-MM-DD'
             ) AS NEXT_DUE_DATE
           FROM T_POLICY_INFO p
           LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
           LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
           WHERE UPPER(p.POL_NO) = :polNo`,
          { polNo },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );

        if (!polRes.rows || polRes.rows.length === 0) {
          results.push({
            rowNo,
            polNo,
            payrollCode: String(input.payrollCode || filterCode || '').toUpperCase(),
            insuredName: input.insuredName || '',
            prodName: '',
            polStatus: 'NOT_FOUND',
            dueDate: input.dueDate || '',
            expectedDueDate: '',
            expectedAmount: 0,
            paidAmount: Number(input.paidAmount || 0),
            paidDate,
            payMode,
            transactionRef: input.transactionRef || '',
            remarks: input.remarks || '',
            valid: false,
            status: 'INVALID',
            reason: `Policy '${polNo}' not found in Individual Life policy register`
          });
          continue;
        }

        const pol = polRes.rows[0];
        const polPayrollCode = pol.PAS_PAYROLL_CODE || '';
        const inputPayrollCode = input.payrollCode ? String(input.payrollCode).trim().toUpperCase() : polPayrollCode;
        const expectedDueDate: string = pol.NEXT_DUE_DATE || todayStr;
        const dueDate: string = (input.dueDate && String(input.dueDate).trim().slice(0, 10)) || expectedDueDate;
        const expectedAmount = Number(pol.INSTALLMENT_PREM || 0);
        const paidAmount = input.paidAmount !== undefined && input.paidAmount !== null && !isNaN(Number(input.paidAmount))
          ? Number(input.paidAmount)
          : expectedAmount;

        // Check eligibility
        if (!['IN_FORCE', 'APPROVED', 'LAPSED'].includes(pol.POL_STATUS)) {
          results.push({
            rowNo,
            polNo: pol.POL_NO,
            payrollCode: polPayrollCode || inputPayrollCode,
            insuredName: pol.PAS_NAME || '',
            prodName: pol.PROD_NAME || '',
            polStatus: pol.POL_STATUS,
            dueDate,
            expectedDueDate,
            expectedAmount,
            paidAmount,
            paidDate,
            payMode,
            transactionRef: input.transactionRef || '',
            remarks: input.remarks || '',
            valid: false,
            status: 'INVALID',
            reason: `Policy status is '${pol.POL_STATUS}' (must be IN_FORCE, APPROVED, or LAPSED)`
          });
          continue;
        }

        // Check Payroll Code match
        if (filterCode && polPayrollCode !== filterCode) {
          results.push({
            rowNo,
            polNo: pol.POL_NO,
            payrollCode: polPayrollCode || '(Unassigned)',
            insuredName: pol.PAS_NAME || '',
            prodName: pol.PROD_NAME || '',
            polStatus: pol.POL_STATUS,
            dueDate,
            expectedDueDate,
            expectedAmount,
            paidAmount,
            paidDate,
            payMode,
            transactionRef: input.transactionRef || '',
            remarks: input.remarks || '',
            valid: false,
            status: 'INVALID',
            reason: `Payroll Code mismatch: policy belongs to '${polPayrollCode || 'NONE'}', expected '${filterCode}'`
          });
          continue;
        }

        if (!polPayrollCode) {
          results.push({
            rowNo,
            polNo: pol.POL_NO,
            payrollCode: '(Unassigned)',
            insuredName: pol.PAS_NAME || '',
            prodName: pol.PROD_NAME || '',
            polStatus: pol.POL_STATUS,
            dueDate,
            expectedDueDate,
            expectedAmount,
            paidAmount,
            paidDate,
            payMode,
            transactionRef: input.transactionRef || '',
            remarks: input.remarks || '',
            valid: false,
            status: 'INVALID',
            reason: `Policy '${pol.POL_NO}' does not have a Payroll Code assigned in T_POLICY_ASSURED`
          });
          continue;
        }

        // Check duplicate within same uploaded file
        const dupKey = `${pol.POL_NO}::${dueDate}`;
        if (seenKeys.has(dupKey)) {
          results.push({
            rowNo,
            polNo: pol.POL_NO,
            payrollCode: polPayrollCode,
            insuredName: pol.PAS_NAME || '',
            prodName: pol.PROD_NAME || '',
            polStatus: pol.POL_STATUS,
            dueDate,
            expectedDueDate,
            expectedAmount,
            paidAmount,
            paidDate,
            payMode,
            transactionRef: input.transactionRef || '',
            remarks: input.remarks || '',
            valid: false,
            status: 'DUPLICATE',
            reason: `Duplicate entry in batch for Policy '${pol.POL_NO}' and Due Date ${dueDate}`
          });
          continue;
        }
        seenKeys.add(dupKey);

        // Check already collected in DB for same Due Date
        const dupRes = await connection.execute<{ CNT: number }>(
          `SELECT COUNT(1) AS CNT
           FROM T_POLICY_PREMIUM_RECEIPT
           WHERE POL_NO = :polNo
             AND RECEIPT_TYPE = 'RPR'
             AND STATUS = 'ACTIVE'
             AND IS_ACTIVE = 'Y'
             AND TRUNC(DUE_DATE) = TO_DATE(:dueDate, 'YYYY-MM-DD')`,
          { polNo: pol.POL_NO, dueDate },
          { outFormat: oracledb.OUT_FORMAT_OBJECT }
        );
        if (Number(dupRes.rows?.[0]?.CNT || 0) > 0) {
          results.push({
            rowNo,
            polNo: pol.POL_NO,
            payrollCode: polPayrollCode,
            insuredName: pol.PAS_NAME || '',
            prodName: pol.PROD_NAME || '',
            polStatus: pol.POL_STATUS,
            dueDate,
            expectedDueDate,
            expectedAmount,
            paidAmount,
            paidDate,
            payMode,
            transactionRef: input.transactionRef || '',
            remarks: input.remarks || '',
            valid: false,
            status: 'DUPLICATE',
            reason: `Renewal premium already collected for scheduled date ${dueDate}. Next due is ${expectedDueDate}.`
          });
          continue;
        }

        // Check due date matches expected Next Due Date
        if (dueDate !== expectedDueDate) {
          results.push({
            rowNo,
            polNo: pol.POL_NO,
            payrollCode: polPayrollCode,
            insuredName: pol.PAS_NAME || '',
            prodName: pol.PROD_NAME || '',
            polStatus: pol.POL_STATUS,
            dueDate,
            expectedDueDate,
            expectedAmount,
            paidAmount,
            paidDate,
            payMode,
            transactionRef: input.transactionRef || '',
            remarks: input.remarks || '',
            valid: false,
            status: 'INVALID',
            reason: `Due date mismatch: file has ${dueDate}, policy's current next due date is ${expectedDueDate}`
          });
          continue;
        }

        // Check amount validity
        if (paidAmount <= 0 || Math.abs(paidAmount - expectedAmount) > 0.05) {
          results.push({
            rowNo,
            polNo: pol.POL_NO,
            payrollCode: polPayrollCode,
            insuredName: pol.PAS_NAME || '',
            prodName: pol.PROD_NAME || '',
            polStatus: pol.POL_STATUS,
            dueDate,
            expectedDueDate,
            expectedAmount,
            paidAmount,
            paidDate,
            payMode,
            transactionRef: input.transactionRef || '',
            remarks: input.remarks || '',
            valid: false,
            status: 'INVALID',
            reason: `Amount mismatch: expected ${expectedAmount.toFixed(2)}, uploaded ${paidAmount.toFixed(2)}`
          });
          continue;
        }

        results.push({
          rowNo,
          polNo: pol.POL_NO,
          payrollCode: polPayrollCode,
          insuredName: pol.PAS_NAME || '',
          prodName: pol.PROD_NAME || '',
          polStatus: pol.POL_STATUS,
          dueDate,
          expectedDueDate,
          expectedAmount,
          paidAmount,
          paidDate,
          payMode,
          transactionRef: input.transactionRef || '',
          remarks: input.remarks || `Bulk Payroll Collection (${polPayrollCode})`,
          valid: true,
          status: 'READY',
          reason: 'Validated & ready for bulk collection'
        });
      }

      const readyRows = results.filter(r => r.valid);
      return {
        summary: {
          totalRows: results.length,
          readyCount: readyRows.length,
          duplicateCount: results.filter(r => r.status === 'DUPLICATE').length,
          invalidCount: results.filter(r => r.status === 'INVALID').length,
          totalReadyAmount: Math.round(readyRows.reduce((s, r) => s + r.paidAmount, 0) * 100) / 100
        },
        rows: results
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Execute Bulk Payroll Premium Collection for validated rows.
   * Persists T_PAYROLL_BULK_BATCH and T_PAYROLL_BULK_ITEM, creates individual RPR receipts,
   * posts balanced GL journals, advances next due dates, syncs schedule, and auto-posts RN commissions!
   */
  async processBulkPayrollCollection(
    payload: {
      payrollCode: string;
      payMode?: PayMode;
      paymentRef?: string;
      paidDate?: string;
      sourceType: 'DIRECT' | 'UPLOAD';
      fileName?: string;
      remarks?: string;
      rows: PayrollBulkRowInput[];
    },
    appUser: string = 'ADMIN'
  ): Promise<{ batch: PayrollBulkBatchRecord; items: PayrollBulkItemRecord[] }> {
    let connection: oracledb.Connection | null = null;
    try {
      if (!payload.rows || payload.rows.length === 0) {
        throw new Error('No payroll rows provided for bulk collection.');
      }

      connection = await getConnection();
      const batchPayrollCode = (payload.payrollCode || payload.rows[0]?.payrollCode || 'MULTI').trim().toUpperCase();
      const defaultPayMode: PayMode = payload.payMode || 'PAYROLL';
      const defaultPaidDate = payload.paidDate ? payload.paidDate.slice(0, 10) : new Date().toISOString().slice(0, 10);

      // 1. Allocate Batch ID & Number
      const seqRes = await connection.execute<{ NEXTVAL: number }>(
        `SELECT SEQ_PAYROLL_BATCH_ID.NEXTVAL AS NEXTVAL FROM DUAL`,
        {},
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const batchId = Number(seqRes.rows?.[0]?.NEXTVAL || 1);
      const d = new Date();
      const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
      const batchNo = `PRB-${ym}-${String(batchId).padStart(5, '0')}`;

      // 2. Insert Initial Batch Header
      await connection.execute(
        `INSERT INTO T_PAYROLL_BULK_BATCH (
           BATCH_ID, BATCH_NO, PAYROLL_CODE, COLLECTION_DATE, PAY_MODE, PAYMENT_REF,
           SOURCE_TYPE, FILE_NAME, TOTAL_ROWS, SUCCESS_ROWS, FAILED_ROWS,
           TOTAL_DUE_AMOUNT, TOTAL_COLLECTED_AMOUNT, STATUS, REMARKS, CREATED_BY, CREATED_ON
         ) VALUES (
           :batchId, :batchNo, :payrollCode, TO_DATE(:collDate, 'YYYY-MM-DD'), :payMode, :payRef,
           :sourceType, :fileName, :totalRows, 0, 0,
           0, 0, 'PROCESSING', :remarks, :appUser, SYSDATE
         )`,
        {
          batchId,
          batchNo,
          payrollCode: batchPayrollCode,
          collDate: defaultPaidDate,
          payMode: defaultPayMode,
          payRef: payload.paymentRef || batchNo,
          sourceType: payload.sourceType || 'DIRECT',
          fileName: payload.fileName || null,
          totalRows: payload.rows.length,
          remarks: payload.remarks || `Bulk Payroll Collection for ${batchPayrollCode}`,
          appUser: appUser.substring(0, 40)
        },
        { autoCommit: true }
      );

      // 3. Process each row individually so valid employees succeed even if one row fails
      let successRows = 0;
      let failedRows = 0;
      let totalDueAmount = 0;
      let totalCollectedAmount = 0;

      for (let i = 0; i < payload.rows.length; i++) {
        const row = payload.rows[i];
        const rowNo = row.rowNo || i + 1;
        const polNo = String(row.polNo || '').trim().toUpperCase();
        const rowPayrollCode = (row.payrollCode || batchPayrollCode).trim().toUpperCase();
        const rowPaidDate = row.paidDate ? String(row.paidDate).trim().slice(0, 10) : defaultPaidDate;
        const rowDueDate = row.dueDate ? String(row.dueDate).trim().slice(0, 10) : undefined;
        const rowPayMode: PayMode = row.payMode || defaultPayMode;
        const rowTxnRef = row.transactionRef || payload.paymentRef || batchNo;
        const expectedAmt = Number(row.paidAmount || 0);
        totalDueAmount += expectedAmt;

        let itemStatus: 'COLLECTED' | 'FAILED' = 'FAILED';
        let receiptNo: string | null = null;
        let glVoucherNo: string | null = null;
        let commNo: string | null = null;
        let collectedAmt = 0;
        let insuredName = row.insuredName || '';
        let resolvedDueDate = rowDueDate || defaultPaidDate;
        let errorMsg: string | null = null;

        try {
          if (!polNo) throw new Error('Missing Policy Number');

          // Look up insured name / expected due date if missing
          const infoRes = await connection.execute<any>(
            `SELECT a.PAS_NAME, a.PAS_PAYROLL_CODE,
                    NVL(p.POL_INSTALLMENT_PREM, NVL(s.PPS_INSTALLMENT_PREM, 0)) AS INSTALLMENT_PREM,
                    TO_CHAR(NVL(p.POL_NEXT_DUE_DATE, ADD_MONTHS(NVL(p.POL_INCEPTION_DATE, p.POL_DATE),
                      CASE p.POL_PAY_FREQ WHEN 'MONTHLY' THEN 1 WHEN 'QUARTERLY' THEN 3 WHEN 'SEMI_ANNUAL' THEN 6 ELSE 12 END)), 'YYYY-MM-DD') AS NEXT_DUE_DATE
             FROM T_POLICY_INFO p
             LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
             LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
             WHERE UPPER(p.POL_NO) = :polNo`,
            { polNo },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
          );
          const polInfo = infoRes.rows?.[0];
          if (!polInfo) throw new Error(`Policy '${polNo}' not found.`);
          insuredName = polInfo.PAS_NAME || insuredName;
          resolvedDueDate = rowDueDate || polInfo.NEXT_DUE_DATE || defaultPaidDate;
          const actualExpected = Number(polInfo.INSTALLMENT_PREM || expectedAmt || 0);

          if (row.paidAmount !== undefined && row.paidAmount !== null && Math.abs(Number(row.paidAmount) - actualExpected) > 0.05) {
            throw new Error(`Paid amount (${Number(row.paidAmount).toFixed(2)}) does not match policy installment (${actualExpected.toFixed(2)}).`);
          }

          const rprResult = await this.recordRenewalPremium(
            {
              polNo,
              payMode: rowPayMode,
              scheduledDate: resolvedDueDate,
              paidDate: rowPaidDate,
              transactionRef: rowTxnRef,
              remarks: row.remarks || `Bulk Payroll Batch ${batchNo} (${rowPayrollCode})`,
              payrollCode: polInfo.PAS_PAYROLL_CODE || rowPayrollCode,
              bulkBatchNo: batchNo
            },
            appUser
          );

          itemStatus = 'COLLECTED';
          receiptNo = rprResult.receipt.RECEIPT_NO;
          glVoucherNo = rprResult.voucherNo;
          commNo = rprResult.autoCommission?.commission?.COMM_NO || null;
          collectedAmt = Number(rprResult.receipt.TOTAL_PAID || actualExpected);
          successRows++;
          totalCollectedAmount += collectedAmt;
        } catch (rowErr: any) {
          itemStatus = 'FAILED';
          errorMsg = String(rowErr?.message || 'Collection failed').substring(0, 480);
          failedRows++;
        }

        // Persist line item outcome
        await connection.execute(
          `INSERT INTO T_PAYROLL_BULK_ITEM (
             ITEM_ID, BATCH_ID, BATCH_NO, ROW_NO, PAYROLL_CODE, POL_NO, INSURED_NAME,
             DUE_DATE, PAID_DATE, EXPECTED_AMOUNT, PAID_AMOUNT,
             RECEIPT_NO, GL_VOUCHER_NO, COMM_NO, STATUS, ERROR_MESSAGE, CREATED_ON
           ) VALUES (
             SEQ_PAYROLL_ITEM_ID.NEXTVAL, :batchId, :batchNo, :rowNo, :payrollCode, :polNo, :insuredName,
             TO_DATE(:dueDate, 'YYYY-MM-DD'), TO_DATE(:paidDate, 'YYYY-MM-DD'), :expectedAmt, :paidAmt,
             :receiptNo, :glVoucherNo, :commNo, :status, :errorMsg, SYSDATE
           )`,
          {
            batchId,
            batchNo,
            rowNo,
            payrollCode: rowPayrollCode,
            polNo: polNo || 'UNKNOWN',
            insuredName: insuredName || null,
            dueDate: resolvedDueDate,
            paidDate: rowPaidDate,
            expectedAmt,
            paidAmt: collectedAmt,
            receiptNo,
            glVoucherNo,
            commNo,
            status: itemStatus,
            errorMsg
          },
          { autoCommit: true }
        );
      }

      // 4. Finalize Batch Header
      const finalStatus =
        successRows === payload.rows.length
          ? 'COMPLETED'
          : successRows > 0
          ? 'PARTIAL'
          : 'FAILED';

      await connection.execute(
        `UPDATE T_PAYROLL_BULK_BATCH
         SET SUCCESS_ROWS = :successRows,
             FAILED_ROWS = :failedRows,
             TOTAL_DUE_AMOUNT = :totalDueAmount,
             TOTAL_COLLECTED_AMOUNT = :totalCollectedAmount,
             STATUS = :finalStatus
         WHERE BATCH_ID = :batchId`,
        {
          successRows,
          failedRows,
          totalDueAmount: Math.round(totalDueAmount * 100) / 100,
          totalCollectedAmount: Math.round(totalCollectedAmount * 100) / 100,
          finalStatus,
          batchId
        },
        { autoCommit: true }
      );

      const detail = await this.getPayrollBatchDetail(batchNo);
      return detail!;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * List historical Payroll Bulk Collection batches
   */
  async getPayrollBatches(payrollCode?: string): Promise<PayrollBulkBatchRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          BATCH_ID,
          BATCH_NO,
          PAYROLL_CODE,
          TO_CHAR(COLLECTION_DATE, 'YYYY-MM-DD') AS COLLECTION_DATE,
          PAY_MODE,
          PAYMENT_REF,
          SOURCE_TYPE,
          FILE_NAME,
          TOTAL_ROWS,
          SUCCESS_ROWS,
          FAILED_ROWS,
          TOTAL_DUE_AMOUNT,
          TOTAL_COLLECTED_AMOUNT,
          STATUS,
          REMARKS,
          CREATED_BY,
          TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
        FROM T_PAYROLL_BULK_BATCH
        WHERE 1=1
      `;
      const binds: any = {};
      if (payrollCode && payrollCode.trim() && payrollCode.trim().toUpperCase() !== 'ALL') {
        sql += ` AND UPPER(PAYROLL_CODE) = UPPER(:payrollCode)`;
        binds.payrollCode = payrollCode.trim();
      }
      sql += ` ORDER BY BATCH_ID DESC`;
      const res = await connection.execute<PayrollBulkBatchRecord>(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Fetch Payroll Bulk Batch Header & Itemized Reconciliation Details
   */
  async getPayrollBatchDetail(
    batchNo: string
  ): Promise<{ batch: PayrollBulkBatchRecord; items: PayrollBulkItemRecord[] } | null> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const hdrRes = await connection.execute<PayrollBulkBatchRecord>(
        `SELECT
           BATCH_ID,
           BATCH_NO,
           PAYROLL_CODE,
           TO_CHAR(COLLECTION_DATE, 'YYYY-MM-DD') AS COLLECTION_DATE,
           PAY_MODE,
           PAYMENT_REF,
           SOURCE_TYPE,
           FILE_NAME,
           TOTAL_ROWS,
           SUCCESS_ROWS,
           FAILED_ROWS,
           TOTAL_DUE_AMOUNT,
           TOTAL_COLLECTED_AMOUNT,
           STATUS,
           REMARKS,
           CREATED_BY,
           TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
         FROM T_PAYROLL_BULK_BATCH
         WHERE BATCH_NO = :batchNo`,
        { batchNo: batchNo.trim() },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      if (!hdrRes.rows || hdrRes.rows.length === 0) return null;

      const itemsRes = await connection.execute<PayrollBulkItemRecord>(
        `SELECT
           ITEM_ID,
           BATCH_ID,
           BATCH_NO,
           ROW_NO,
           PAYROLL_CODE,
           POL_NO,
           INSURED_NAME,
           TO_CHAR(DUE_DATE, 'YYYY-MM-DD') AS DUE_DATE,
           TO_CHAR(PAID_DATE, 'YYYY-MM-DD') AS PAID_DATE,
           EXPECTED_AMOUNT,
           PAID_AMOUNT,
           RECEIPT_NO,
           GL_VOUCHER_NO,
           COMM_NO,
           STATUS,
           ERROR_MESSAGE,
           TO_CHAR(CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON
         FROM T_PAYROLL_BULK_ITEM
         WHERE BATCH_NO = :batchNo
         ORDER BY ROW_NO ASC, ITEM_ID ASC`,
        { batchNo: batchNo.trim() },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      return {
        batch: hdrRes.rows[0],
        items: itemsRes.rows || []
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  // ===========================================================================
  // 8. MANUAL LAPSE, MANUAL MATURITY PREVIEW & PAID-UP CONVERSION
  // ===========================================================================

  /**
   * Preview Manual Lapse details & eligibility for a specific IL Policy
   */
  async previewManualLapse(polNo: string): Promise<ManualLapsePreviewResult> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();
      const sql = `
        SELECT
          p.POL_NO,
          p.POL_STATUS,
          p.POL_PAY_FREQ,
          p.POL_SUM_ASSURED,
          NVL(p.POL_INSTALLMENT_PREM, NVL(s.PPS_INSTALLMENT_PREM, 0)) AS UNPAID_INSTALLMENT,
          TO_CHAR(
            NVL(p.POL_NEXT_DUE_DATE,
              ADD_MONTHS(NVL(p.POL_INCEPTION_DATE, p.POL_DATE),
                CASE p.POL_PAY_FREQ WHEN 'MONTHLY' THEN 1 WHEN 'QUARTERLY' THEN 3 WHEN 'SEMI_ANNUAL' THEN 6 ELSE 12 END)
            ),
            'YYYY-MM-DD'
          ) AS NEXT_DUE_DATE,
          TO_CHAR(
            NVL(p.POL_NEXT_DUE_DATE,
              ADD_MONTHS(NVL(p.POL_INCEPTION_DATE, p.POL_DATE),
                CASE p.POL_PAY_FREQ WHEN 'MONTHLY' THEN 1 WHEN 'QUARTERLY' THEN 3 WHEN 'SEMI_ANNUAL' THEN 6 ELSE 12 END)
            ) + CASE p.POL_PAY_FREQ WHEN 'MONTHLY' THEN 15 ELSE 30 END,
            'YYYY-MM-DD'
          ) AS GRACE_EXPIRY_DATE,
          TRUNC(SYSDATE) - TRUNC(
            NVL(p.POL_NEXT_DUE_DATE,
              ADD_MONTHS(NVL(p.POL_INCEPTION_DATE, p.POL_DATE),
                CASE p.POL_PAY_FREQ WHEN 'MONTHLY' THEN 1 WHEN 'QUARTERLY' THEN 3 WHEN 'SEMI_ANNUAL' THEN 6 ELSE 12 END)
            )
          ) AS OVERDUE_DAYS,
          a.PAS_NAME,
          NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME
        FROM T_POLICY_INFO p
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
        LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
        WHERE p.POL_NO = :code
      `;
      const res = await connection.execute<any>(sql, { code }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      if (!res.rows || res.rows.length === 0) {
        throw new Error(`Policy '${code}' not found.`);
      }
      const pol = res.rows[0];
      const isEligible = ['IN_FORCE', 'APPROVED'].includes(pol.POL_STATUS);
      return {
        polNo: pol.POL_NO,
        customerName: pol.PAS_NAME || 'Assured',
        prodName: pol.PROD_NAME || '',
        polStatus: pol.POL_STATUS,
        payFreq: pol.POL_PAY_FREQ,
        nextDueDate: pol.NEXT_DUE_DATE || null,
        graceExpiryDate: pol.GRACE_EXPIRY_DATE || null,
        overdueDays: Math.max(0, Number(pol.OVERDUE_DAYS || 0)),
        unpaidInstallment: Number(pol.UNPAID_INSTALLMENT || 0),
        sumAssured: Number(pol.POL_SUM_ASSURED || 0),
        isEligible,
        ineligibilityReason: isEligible
          ? undefined
          : `Policy status is '${pol.POL_STATUS}'. Only IN_FORCE or APPROVED policies can be manually lapsed.`
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Execute Manual Lapse for a specific IL Policy and persist into T_POLICY_LAPSE
   */
  async processManualLapse(
    payload: { polNo: string; effectiveDate?: string; reason?: string; remarks?: string },
    appUser: string = 'POLICY_ADMIN'
  ): Promise<PolicyLapseRecord> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = payload.polNo.trim();
      const preview = await this.previewManualLapse(code);
      if (!preview.isEligible) {
        throw new Error(preview.ineligibilityReason || `Policy '${code}' cannot be lapsed.`);
      }

      const lapseNo = await this.generateNumber(connection, 'SEQ_LAPSE_ID', 'LPS');
      const effDate = payload.effectiveDate ? payload.effectiveDate.slice(0, 10) : new Date().toISOString().slice(0, 10);

      // 1. Insert into T_POLICY_LAPSE
      await connection.execute(
        `INSERT INTO T_POLICY_LAPSE (
           LAPSE_ID, LAPSE_NO, POL_NO, LAPSE_DATE, EFFECTIVE_DATE, PREV_STATUS,
           DUE_DATE, OVERDUE_DAYS, UNPAID_PREMIUM, LAPSE_TYPE, REASON, REMARKS,
           REINSTATED_YN, STATUS, IS_ACTIVE, CREATED_BY, CREATED_ON
         ) VALUES (
           SEQ_LAPSE_ID.NEXTVAL, :lapseNo, :code, SYSDATE, TO_DATE(:effDate, 'YYYY-MM-DD'), :prevStatus,
           TO_DATE(:dueDate, 'YYYY-MM-DD'), :overdueDays, :unpaidPrem, 'MANUAL', :reason, :remarks,
           'N', 'LAPSED', 'Y', :appUser, SYSDATE
         )`,
        {
          lapseNo,
          code,
          effDate,
          prevStatus: preview.polStatus,
          dueDate: preview.nextDueDate || effDate,
          overdueDays: preview.overdueDays,
          unpaidPrem: preview.unpaidInstallment,
          reason: payload.reason || 'Non-payment of renewal premium (Manual Lapse)',
          remarks: payload.remarks || 'Processed via Policy Servicing Console',
          appUser: appUser.substring(0, 40)
        },
        { autoCommit: false }
      );

      // 2. Update Policy status to LAPSED
      await connection.execute(
        `UPDATE T_POLICY_INFO
         SET POL_STATUS = 'LAPSED', MODIFIED_BY = :appUser, MODIFIED_ON = SYSDATE
         WHERE POL_NO = :code`,
        { appUser: appUser.substring(0, 40), code },
        { autoCommit: false }
      );

      await connection.commit();
      const list = await this.getAllLapses(lapseNo);
      return list[0];
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * List all Manual & Auto Lapse records from T_POLICY_LAPSE
   */
  async getAllLapses(search?: string): Promise<PolicyLapseRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          l.LAPSE_ID,
          l.LAPSE_NO,
          l.POL_NO,
          TO_CHAR(l.LAPSE_DATE, 'YYYY-MM-DD') AS LAPSE_DATE,
          TO_CHAR(l.EFFECTIVE_DATE, 'YYYY-MM-DD') AS EFFECTIVE_DATE,
          l.PREV_STATUS,
          TO_CHAR(l.DUE_DATE, 'YYYY-MM-DD') AS DUE_DATE,
          l.OVERDUE_DAYS,
          l.UNPAID_PREMIUM,
          l.LAPSE_TYPE,
          l.REASON,
          l.REMARKS,
          l.REINSTATED_YN,
          TO_CHAR(l.REINSTATED_ON, 'YYYY-MM-DD') AS REINSTATED_ON,
          l.STATUS,
          l.IS_ACTIVE,
          l.CREATED_BY,
          TO_CHAR(l.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
          a.PAS_NAME AS CUSTOMER_NAME,
          NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
          p.POL_SUM_ASSURED AS SUM_ASSURED
        FROM T_POLICY_LAPSE l
        LEFT JOIN T_POLICY_INFO p ON p.POL_NO = l.POL_NO
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = l.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
        WHERE l.IS_ACTIVE = 'Y'
      `;
      const binds: any = {};
      if (search && search.trim()) {
        sql += ` AND (UPPER(l.LAPSE_NO) LIKE UPPER(:search) OR UPPER(l.POL_NO) LIKE UPPER(:search) OR UPPER(a.PAS_NAME) LIKE UPPER(:search))`;
        binds.search = `%${search.trim()}%`;
      }
      sql += ` ORDER BY l.LAPSE_ID DESC`;
      const res = await connection.execute<PolicyLapseRecord>(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Preview Manual Maturity valuation & payout calculation for a specific IL Policy
   */
  async previewManualMaturity(polNo: string): Promise<MaturityPreviewResult> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();
      const sql = `
        SELECT
          p.POL_NO,
          p.POL_STATUS,
          p.POL_TERM,
          p.POL_SUM_ASSURED,
          p.POL_PAIDUP_SA,
          TO_CHAR(p.POL_INCEPTION_DATE, 'YYYY-MM-DD') AS INCEPTION_DATE,
          TO_CHAR(p.POL_MATURITY_DATE, 'YYYY-MM-DD') AS MATURITY_DATE,
          TRUNC(p.POL_MATURITY_DATE) - TRUNC(SYSDATE) AS DAYS_TO_MATURITY,
          a.PAS_NAME,
          NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME
        FROM T_POLICY_INFO p
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
        WHERE p.POL_NO = :code
      `;
      const res = await connection.execute<any>(sql, { code }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      if (!res.rows || res.rows.length === 0) {
        throw new Error(`Policy '${code}' not found.`);
      }
      const pol = res.rows[0];
      const isEligible = ['IN_FORCE', 'APPROVED', 'PAID_UP'].includes(pol.POL_STATUS);
      const sa = pol.POL_STATUS === 'PAID_UP' && pol.POL_PAIDUP_SA ? Number(pol.POL_PAIDUP_SA) : Number(pol.POL_SUM_ASSURED || 0);
      const term = Number(pol.POL_TERM || 10);
      const bonusCalc = await bonusRepository.calculateProRataBonus(connection, {
        prodCode: pol.POL_PROD_CODE,
        sumAssured: sa,
        inceptionDate: pol.POL_INCEPTION_DATE,
        eventDate: pol.POL_MATURITY_DATE || new Date(),
        policyTerm: term,
        eventType: 'MATURITY'
      });
      const vestedBonusAmount = bonusCalc.hasConfig
        ? bonusCalc.reversionaryBonus
        : Math.round(sa * 0.035 * term * 100) / 100;
      const terminalBonusAmount = bonusCalc.hasConfig
        ? bonusCalc.terminalBonus
        : Math.round(sa * 0.02 * 100) / 100;
      const grossMaturityAmount = Math.round((sa + vestedBonusAmount + terminalBonusAmount) * 100) / 100;

      const loanRes = await connection.execute<any>(
        `SELECT NVL(SUM(OUTSTANDING_PRINCIPAL), 0) AS LOAN_PRINCIPAL, NVL(SUM(ACCRUED_INTEREST), 0) AS LOAN_INTEREST
         FROM T_POLICY_LOAN WHERE POL_NO = :code AND STATUS = 'ACTIVE'`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const loanDeduction = Number(loanRes.rows?.[0]?.LOAN_PRINCIPAL || 0);
      const interestDeduction = Number(loanRes.rows?.[0]?.LOAN_INTEREST || 0);
      const netMaturityPayable = Math.max(0, Math.round((grossMaturityAmount - loanDeduction - interestDeduction) * 100) / 100);

      return {
        polNo: pol.POL_NO,
        customerName: pol.PAS_NAME || 'Assured',
        prodName: pol.PROD_NAME || '',
        polStatus: pol.POL_STATUS,
        policyTerm: term,
        inceptionDate: pol.INCEPTION_DATE || '',
        maturityDate: pol.MATURITY_DATE || new Date().toISOString().slice(0, 10),
        daysToMaturity: Number(pol.DAYS_TO_MATURITY || 0),
        basicSumAssured: sa,
        vestedBonusAmount,
        terminalBonusAmount,
        grossMaturityAmount,
        loanDeduction,
        interestDeduction,
        netMaturityPayable,
        isEligible,
        ineligibilityReason: isEligible
          ? undefined
          : `Policy status is '${pol.POL_STATUS}'. Only IN_FORCE, APPROVED, or PAID_UP policies can be processed for maturity.`
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Calculate Paid-Up eligibility and Reduced Paid-Up Sum Assured for an IL Policy
   */
  async calculatePaidUp(polNo: string, overrideMinYears: boolean = false): Promise<PaidUpCalculationResult> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = polNo.trim();
      const sql = `
        SELECT
          p.POL_NO,
          p.POL_STATUS,
          p.POL_PLAN_TYPE,
          p.POL_TERM,
          p.POL_PREM_PAY_TERM,
          p.POL_PAY_FREQ,
          p.POL_SUM_ASSURED,
          p.POL_TOTAL_PREM_PAID,
          p.POL_INSTALLMENT_PREM,
          TO_CHAR(p.POL_INCEPTION_DATE, 'YYYY-MM-DD') AS INCEPTION_DATE,
          s.PPS_NET_ANNUAL_PREM,
          s.PPS_BASIC_PREMIUM,
          a.PAS_NAME,
          NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
          (
            SELECT COUNT(1) FROM T_POLICY_PREMIUM_RECEIPT r
            WHERE (r.POL_NO = p.POL_NO OR r.PROP_NO = p.PROP_NO)
              AND r.STATUS = 'ACTIVE' AND r.IS_ACTIVE = 'Y'
          ) AS PAID_RECEIPT_COUNT
        FROM T_POLICY_INFO p
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
        LEFT JOIN T_POLICY_PREMIUM_SUMMARY s ON s.POL_NO = p.POL_NO
        WHERE p.POL_NO = :code
      `;
      const res = await connection.execute<any>(sql, { code }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      if (!res.rows || res.rows.length === 0) {
        throw new Error(`Policy '${code}' not found.`);
      }
      const pol = res.rows[0];
      const originalSA = Number(pol.POL_SUM_ASSURED || 0);
      const ppt = Math.max(1, Number(pol.POL_PREM_PAY_TERM || pol.POL_TERM || 10));
      const annualPrem = Number(pol.PPS_NET_ANNUAL_PREM || pol.PPS_BASIC_PREMIUM || pol.POL_INSTALLMENT_PREM || 1000);
      const totalPremiumPaid = Number(pol.POL_TOTAL_PREM_PAID || annualPrem);

      const inceptionDate = pol.INCEPTION_DATE ? new Date(pol.INCEPTION_DATE) : new Date();
      const elapsedYears = Math.max(0.5, (Date.now() - inceptionDate.getTime()) / (1000 * 60 * 60 * 24 * 365.25));
      const freqPerYear =
        pol.POL_PAY_FREQ === 'MONTHLY' ? 12 :
        pol.POL_PAY_FREQ === 'QUARTERLY' ? 4 :
        pol.POL_PAY_FREQ === 'SEMI_ANNUAL' ? 2 : 1;
      const receiptYears = Number(pol.PAID_RECEIPT_COUNT || 0) / freqPerYear;
      const paidByAmtYears = annualPrem > 0 ? totalPremiumPaid / annualPrem : 0;
      const paidPremiumYears = Math.min(ppt, Math.round(Math.max(elapsedYears, receiptYears, paidByAmtYears, 1) * 10) / 10);

      const statusAllowed = ['IN_FORCE', 'APPROVED', 'LAPSED'].includes(pol.POL_STATUS);
      const isEligible = statusAllowed && (paidPremiumYears >= 2 || overrideMinYears);
      const ineligibilityReason =
        !statusAllowed
          ? `Policy status is '${pol.POL_STATUS}'. Only IN_FORCE, APPROVED, or LAPSED policies can be converted to Paid-Up.`
          : paidPremiumYears < 2 && !overrideMinYears
          ? `Policy requires at least 2 full paid premium years for standard Paid-Up conversion (currently ${paidPremiumYears} yrs). Enable Early Paid-Up Override to proceed.`
          : undefined;

      const paidUpRatio = Math.min(1, Math.round((paidPremiumYears / ppt) * 10000) / 10000);
      const reducedPaidUpSA = Math.round(originalSA * paidUpRatio * 100) / 100;
      const vestedBonus = Math.round(originalSA * 0.025 * paidPremiumYears * 100) / 100;
      const totalPaidUpValue = Math.round((reducedPaidUpSA + vestedBonus) * 100) / 100;

      const loanRes = await connection.execute<any>(
        `SELECT NVL(SUM(OUTSTANDING_PRINCIPAL + ACCRUED_INTEREST), 0) AS LOAN_TOTAL
         FROM T_POLICY_LOAN WHERE POL_NO = :code AND STATUS = 'ACTIVE'`,
        { code },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const loanDeduction = Number(loanRes.rows?.[0]?.LOAN_TOTAL || 0);
      const netPaidUpSA = Math.max(0, Math.round((totalPaidUpValue - loanDeduction) * 100) / 100);

      return {
        polNo: pol.POL_NO,
        customerName: pol.PAS_NAME || 'Assured',
        prodName: pol.PROD_NAME || '',
        planType: pol.POL_PLAN_TYPE || 'TERM',
        polStatus: pol.POL_STATUS,
        originalSumAssured: originalSA,
        paidPremiumYears,
        premPayTerm: ppt,
        totalPremiumPaid,
        paidUpRatio,
        reducedPaidUpSA,
        vestedBonus,
        totalPaidUpValue,
        loanDeduction,
        netPaidUpSA,
        isEligible,
        ineligibilityReason
      };
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * Process Paid-Up Conversion: persist into T_POLICY_PAIDUP, update T_POLICY_INFO to PAID_UP, and post GL reserve reclassification
   */
  async processPaidUpConversion(
    payload: { polNo: string; effectiveDate?: string; reason?: string; remarks?: string; overrideMinYears?: boolean },
    appUser: string = 'POLICY_ADMIN'
  ): Promise<{ paidUp: PolicyPaidUpRecord; voucherNo: string }> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      const code = payload.polNo.trim();
      const calc = await this.calculatePaidUp(code, Boolean(payload.overrideMinYears));
      if (!calc.isEligible) {
        throw new Error(calc.ineligibilityReason || `Policy '${code}' is not eligible for Paid-Up conversion.`);
      }

      const paidUpNo = await this.generateNumber(connection, 'SEQ_PAIDUP_ID', 'PDU');
      const voucherNo = await this.generateNumber(connection, 'SEQ_VOUCHER_ID', 'JV');
      const effDate = payload.effectiveDate ? payload.effectiveDate.slice(0, 10) : new Date().toISOString().slice(0, 10);

      // 1. Insert into T_POLICY_PAIDUP
      await connection.execute(
        `INSERT INTO T_POLICY_PAIDUP (
           PAIDUP_ID, PAIDUP_NO, POL_NO, EFFECTIVE_DATE, PREV_STATUS,
           ORIGINAL_SUM_ASSURED, PAID_PREMIUM_YEARS, PREM_PAY_TERM, TOTAL_PREMIUM_PAID,
           REDUCED_PAIDUP_SA, VESTED_BONUS, TOTAL_PAIDUP_VALUE, LOAN_DEDUCTION, NET_PAIDUP_SA,
           REASON, REMARKS, GL_VOUCHER_NO, STATUS, APPROVED_BY, APPROVED_ON,
           IS_ACTIVE, CREATED_BY, CREATED_ON
         ) VALUES (
           SEQ_PAIDUP_ID.NEXTVAL, :paidUpNo, :code, TO_DATE(:effDate, 'YYYY-MM-DD'), :prevStatus,
           :origSA, :paidYrs, :ppt, :totalPaid,
           :reducedSA, :vestedBonus, :totalVal, :loanDed, :netSA,
           :reason, :remarks, :voucherNo, 'PROCESSED', :appUser, SYSDATE,
           'Y', :appUser, SYSDATE
         )`,
        {
          paidUpNo,
          code,
          effDate,
          prevStatus: calc.polStatus,
          origSA: calc.originalSumAssured,
          paidYrs: calc.paidPremiumYears,
          ppt: calc.premPayTerm,
          totalPaid: calc.totalPremiumPaid,
          reducedSA: calc.reducedPaidUpSA,
          vestedBonus: calc.vestedBonus,
          totalVal: calc.totalPaidUpValue,
          loanDed: calc.loanDeduction,
          netSA: calc.netPaidUpSA,
          reason: payload.reason || 'Policyholder requested Reduced Paid-Up status',
          remarks: payload.remarks || 'Converted to Paid-Up via Policy Servicing Console',
          voucherNo,
          appUser: appUser.substring(0, 40)
        },
        { autoCommit: false }
      );

      // 2. Post balanced GL Reserve Reclassification Entry
      if (calc.netPaidUpSA > 0) {
        await this.postGLJournalEntries(
          connection,
          voucherNo,
          'PAID_UP',
          paidUpNo,
          [
            {
              code: '2101-POLICY-RESERVE-ACTIVE',
              name: 'Actuarial Mathematical Reserve - Active Policies',
              drCr: 'D',
              amount: calc.netPaidUpSA,
              narration: `Reserve reclassification on Paid-Up conversion of Policy ${code} (${paidUpNo})`
            },
            {
              code: '2105-POLICY-RESERVE-PAIDUP',
              name: 'Actuarial Mathematical Reserve - Reduced Paid-Up Policies',
              drCr: 'C',
              amount: calc.netPaidUpSA,
              narration: `Reduced Paid-Up Liability recognized for Policy ${code} (${calc.customerName})`
            }
          ],
          appUser
        );
      }

      // 3. Update Policy to PAID_UP with reduced Paid-Up Sum Assured and 0 future installment
      await connection.execute(
        `UPDATE T_POLICY_INFO
         SET POL_STATUS = 'PAID_UP',
             POL_PAIDUP_SA = :netSA,
             POL_INSTALLMENT_PREM = 0,
             MODIFIED_BY = :appUser,
             MODIFIED_ON = SYSDATE
         WHERE POL_NO = :code`,
        { netSA: calc.netPaidUpSA, appUser: appUser.substring(0, 40), code },
        { autoCommit: false }
      );

      await connection.commit();
      const list = await this.getAllPaidUps(paidUpNo);
      return { paidUp: list[0], voucherNo };
    } catch (err) {
      if (connection) await connection.rollback();
      throw err;
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * List all Paid-Up conversion records from T_POLICY_PAIDUP
   */
  async getAllPaidUps(search?: string): Promise<PolicyPaidUpRecord[]> {
    let connection: oracledb.Connection | null = null;
    try {
      connection = await getConnection();
      let sql = `
        SELECT
          u.PAIDUP_ID,
          u.PAIDUP_NO,
          u.POL_NO,
          TO_CHAR(u.EFFECTIVE_DATE, 'YYYY-MM-DD') AS EFFECTIVE_DATE,
          u.PREV_STATUS,
          u.ORIGINAL_SUM_ASSURED,
          u.PAID_PREMIUM_YEARS,
          u.PREM_PAY_TERM,
          u.TOTAL_PREMIUM_PAID,
          u.REDUCED_PAIDUP_SA,
          u.VESTED_BONUS,
          u.TOTAL_PAIDUP_VALUE,
          u.LOAN_DEDUCTION,
          u.NET_PAIDUP_SA,
          u.REASON,
          u.REMARKS,
          u.GL_VOUCHER_NO,
          u.STATUS,
          u.APPROVED_BY,
          TO_CHAR(u.APPROVED_ON, 'YYYY-MM-DD HH24:MI:SS') AS APPROVED_ON,
          u.IS_ACTIVE,
          u.CREATED_BY,
          TO_CHAR(u.CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS CREATED_ON,
          a.PAS_NAME AS CUSTOMER_NAME,
          NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME
        FROM T_POLICY_PAIDUP u
        LEFT JOIN T_POLICY_INFO p ON p.POL_NO = u.POL_NO
        LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = u.POL_NO
        LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
        WHERE u.IS_ACTIVE = 'Y'
      `;
      const binds: any = {};
      if (search && search.trim()) {
        sql += ` AND (UPPER(u.PAIDUP_NO) LIKE UPPER(:search) OR UPPER(u.POL_NO) LIKE UPPER(:search) OR UPPER(a.PAS_NAME) LIKE UPPER(:search))`;
        binds.search = `%${search.trim()}%`;
      }
      sql += ` ORDER BY u.PAIDUP_ID DESC`;
      const res = await connection.execute<PolicyPaidUpRecord>(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return res.rows || [];
    } finally {
      if (connection) await releaseConnection(connection);
    }
  }
};
