export type ReceiptType = 'FPR' | 'RPR' | 'REINSTATE';
export type PayMode = 'CASH' | 'CHEQUE' | 'BANK_TRANSFER' | 'CARD' | 'PAYROLL';
export type TxnSource =
  | 'FPR'
  | 'RPR'
  | 'LAPSE'
  | 'REINSTATE'
  | 'SURRENDER'
  | 'MATURITY'
  | 'LOAN_DISBURSE'
  | 'LOAN_REPAY'
  | 'PAID_UP'
  | 'COMMISSION'
  | 'RECEIPT_REVERSAL';

export interface PremiumReceiptRecord {
  RECEIPT_ID: number;
  RECEIPT_NO: string;
  RECEIPT_TYPE: ReceiptType;
  PROP_NO?: string | null;
  POL_NO?: string | null;
  RECEIPT_DATE: string;
  DUE_DATE?: string | null;
  PREMIUM_AMOUNT: number;
  TAX_AMOUNT: number;
  INTEREST_AMOUNT: number;
  TOTAL_PAID: number;
  PAY_MODE: PayMode;
  TRANSACTION_REF?: string | null;
  COLLECTED_BY: string;
  GL_VOUCHER_NO?: string | null;
  GL_POSTED_YN: string;
  STATUS: string;
  REMARKS?: string | null;
  IS_ACTIVE: string;
  CREATED_BY: string;
  CREATED_ON: string;
  // Joined fields
  CUSTOMER_NAME?: string | null;
  PROD_NAME?: string | null;
  PAYROLL_CODE?: string | null;
  BULK_BATCH_NO?: string | null;
  REVERSED_BY?: string | null;
  REVERSED_ON?: string | null;
  REVERSAL_REASON?: string | null;
  REVERSAL_VOUCHER_NO?: string | null;
  IS_LATEST_RECEIPT?: 'Y' | 'N';
}

export interface GLJournalEntryRecord {
  ENTRY_ID: number;
  JOURNAL_VOUCHER_NO: string;
  VOUCHER_DATE: string;
  TXN_SOURCE: TxnSource;
  SOURCE_REF_NO: string;
  GL_ACCOUNT_CODE: string;
  GL_ACCOUNT_NAME: string;
  DR_CR_FLAG: 'D' | 'C';
  AMOUNT: number;
  NARRATION?: string | null;
  CREATED_BY: string;
  CREATED_ON: string;
}

export interface PolicySurrenderRecord {
  SURRENDER_ID: number;
  SURRENDER_NO: string;
  POL_NO: string;
  REQUEST_DATE: string;
  PAID_PREMIUM_YEARS: number;
  TOTAL_PREMIUM_PAID: number;
  GUARANTEED_SV: number;
  SPECIAL_SV: number;
  BONUS_CALC_METHOD?: 'MONTHLY' | 'DAILY' | null;
  BONUS_ELAPSED_UNITS?: number | null;
  REVERSIONARY_BONUS?: number | null;
  TERMINAL_BONUS?: number | null;
  TOTAL_ACCRUED_BONUS?: number | null;
  GROSS_SURRENDER_VALUE: number;
  LOAN_DEDUCTION: number;
  INTEREST_DEDUCTION: number;
  NET_PAYABLE_AMOUNT: number;
  GL_VOUCHER_NO?: string | null;
  STATUS: 'REQUESTED' | 'APPROVED' | 'SETTLED' | 'REJECTED';
  APPROVED_BY?: string | null;
  APPROVED_ON?: string | null;
  APPROVAL_REMARKS?: string | null;
  SETTLED_ON?: string | null;
  IS_ACTIVE: string;
  CREATED_BY: string;
  CREATED_ON: string;
  // Joined fields
  CUSTOMER_NAME?: string | null;
  PROD_NAME?: string | null;
  SUM_ASSURED?: number | null;
}

export interface PolicyMaturityRecord {
  MATURITY_ID: number;
  MATURITY_NO: string;
  POL_NO: string;
  MATURITY_DATE: string;
  BASIC_SUM_ASSURED: number;
  VESTED_BONUS_AMOUNT: number;
  TERMINAL_BONUS_AMOUNT: number;
  GROSS_MATURITY_AMOUNT: number;
  LOAN_DEDUCTION: number;
  INTEREST_DEDUCTION: number;
  NET_MATURITY_PAYABLE: number;
  GL_VOUCHER_NO?: string | null;
  STATUS: 'DUE' | 'INTIMATED' | 'APPROVED' | 'SETTLED';
  APPROVED_BY?: string | null;
  APPROVED_ON?: string | null;
  APPROVAL_REMARKS?: string | null;
  SETTLED_ON?: string | null;
  IS_ACTIVE: string;
  CREATED_BY: string;
  CREATED_ON: string;
  // Joined fields
  CUSTOMER_NAME?: string | null;
  PROD_NAME?: string | null;
  PAYROLL_CODE?: string | null;
  BULK_BATCH_NO?: string | null;
  REVERSED_BY?: string | null;
  REVERSED_ON?: string | null;
  REVERSAL_REASON?: string | null;
  REVERSAL_VOUCHER_NO?: string | null;
  IS_LATEST_RECEIPT?: 'Y' | 'N';
}

export interface PolicyLoanRecord {
  LOAN_ID: number;
  LOAN_NO: string;
  POL_NO: string;
  LOAN_DATE: string;
  SURRENDER_VALUE_AT_LOAN: number;
  MAX_ELIGIBLE_LOAN: number;
  DISBURSED_AMOUNT: number;
  INTEREST_RATE_PCT: number;
  OUTSTANDING_PRINCIPAL: number;
  ACCRUED_INTEREST: number;
  TOTAL_INTEREST_PAID: number;
  TOTAL_PRINCIPAL_REPAID: number;
  GL_VOUCHER_NO?: string | null;
  STATUS: 'ACTIVE' | 'REPAID' | 'FORECLOSED';
  IS_ACTIVE: string;
  CREATED_BY: string;
  CREATED_ON: string;
  // Joined fields
  CUSTOMER_NAME?: string | null;
  PROD_NAME?: string | null;
  PAYROLL_CODE?: string | null;
  BULK_BATCH_NO?: string | null;
  REVERSED_BY?: string | null;
  REVERSED_ON?: string | null;
  REVERSAL_REASON?: string | null;
  REVERSAL_VOUCHER_NO?: string | null;
  IS_LATEST_RECEIPT?: 'Y' | 'N';
}

export interface PolicyLoanRepaymentRecord {
  REPAYMENT_ID: number;
  REPAYMENT_NO: string;
  LOAN_NO: string;
  POL_NO: string;
  REPAYMENT_DATE: string;
  PRINCIPAL_PAID: number;
  INTEREST_PAID: number;
  TOTAL_PAID: number;
  PAY_MODE: PayMode;
  TRANSACTION_REF?: string | null;
  GL_VOUCHER_NO?: string | null;
  RECEIVED_BY: string;
  CREATED_ON: string;
}

export interface RecordFPRPayload {
  propNo: string;
  payMode: PayMode;
  scheduledDate?: string;
  paidDate?: string;
  transactionRef?: string;
  remarks?: string;
}

export interface RecordRPRPayload {
  polNo: string;
  payMode: PayMode;
  scheduledDate?: string;
  paidDate?: string;
  transactionRef?: string;
  remarks?: string;
  payrollCode?: string;
  bulkBatchNo?: string;
}

export interface AutoLapseScanResult {
  totalScanned: number;
  lapsedCount: number;
  lapsedPolicies: Array<{
    polNo: string;
    customerName?: string;
    dueDate: string;
    graceExpiryDate: string;
    unpaidInstallment: number;
  }>;
}

export interface ReinstatementCalculationResult {
  polNo: string;
  customerName?: string;
  overdueInstallmentsCount: number;
  overduePremiumTotal: number;
  penaltyInterest: number;
  totalPayableToReinstate: number;
}

export interface SurrenderValuationResult {
  polNo: string;
  customerName?: string;
  paidYears: number;
  totalPremiumsPaid: number;
  isEligible: boolean;
  ineligibilityReason?: string;
  guaranteedSV: number;
  specialSV: number;
  grossSV: number;
  outstandingLoanPrincipal: number;
  accruedLoanInterest: number;
  netPayableSV: number;
  bonusCalcMethod?: 'MONTHLY' | 'DAILY';
  bonusElapsedUnits?: number;
  reversionaryBonus?: number;
  terminalBonus?: number;
  totalAccruedBonus?: number;
  hasBonusConfig?: boolean;
}

export interface LoanEligibilityResult {
  polNo: string;
  customerName?: string;
  planType: string;
  isEligible: boolean;
  ineligibilityReason?: string;
  currentSurrenderValue: number;
  maxLoanPercentage: number;
  maxEligibleLoanAmount: number;
  existingLoanPrincipal: number;
  existingLoanInterest: number;
  netAvailableLoanAmount: number;
}

// ============================================================================
// Payroll Bulk Premium Collection Types (IL Module)
// ============================================================================

export interface PayrollCodeSummary {
  PAYROLL_CODE: string;
  POLICY_COUNT: number;
  IN_FORCE_COUNT: number;
  PROPOSAL_COUNT: number;
  TOTAL_SUM_ASSURED: number;
  TOTAL_INSTALLMENT_PREM: number;
  DUE_COUNT: number;
}

export interface PayrollDuePolicyRow {
  POL_NO: string;
  PROP_NO: string;
  PAYROLL_CODE: string;
  INSURED_NAME: string;
  ID_NO?: string | null;
  MOBILE?: string | null;
  PROD_CODE: string;
  PROD_NAME: string;
  POL_STATUS: string;
  PAY_FREQ: string;
  SUM_ASSURED: number;
  INSTALLMENT_PREM: number;
  NEXT_DUE_DATE: string;
  LAST_PREM_DATE?: string | null;
  TOTAL_PREM_PAID: number;
  ALREADY_PAID_FOR_DUE: boolean;
  DUE_STATUS: 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING' | 'PAID';
  DAYS_OVERDUE: number;
}

export interface PayrollBulkRowInput {
  rowNo?: number;
  payrollCode?: string;
  polNo: string;
  insuredName?: string;
  dueDate?: string;
  paidDate?: string;
  paidAmount?: number;
  payMode?: PayMode;
  transactionRef?: string;
  remarks?: string;
}

export interface PayrollBulkValidationRow {
  rowNo: number;
  polNo: string;
  payrollCode: string;
  insuredName: string;
  prodName: string;
  polStatus: string;
  dueDate: string;
  expectedDueDate: string;
  expectedAmount: number;
  paidAmount: number;
  paidDate: string;
  payMode: PayMode;
  transactionRef: string;
  remarks: string;
  valid: boolean;
  status: 'READY' | 'DUPLICATE' | 'INVALID';
  reason: string;
}

export interface PayrollBulkBatchRecord {
  BATCH_ID: number;
  BATCH_NO: string;
  PAYROLL_CODE: string;
  COLLECTION_DATE: string;
  PAY_MODE: string;
  PAYMENT_REF?: string | null;
  SOURCE_TYPE: 'DIRECT' | 'UPLOAD';
  FILE_NAME?: string | null;
  TOTAL_ROWS: number;
  SUCCESS_ROWS: number;
  FAILED_ROWS: number;
  TOTAL_DUE_AMOUNT: number;
  TOTAL_COLLECTED_AMOUNT: number;
  STATUS: string;
  REMARKS?: string | null;
  CREATED_BY: string;
  CREATED_ON: string;
}

export interface PayrollBulkItemRecord {
  ITEM_ID: number;
  BATCH_ID: number;
  BATCH_NO: string;
  ROW_NO: number;
  PAYROLL_CODE?: string | null;
  POL_NO: string;
  INSURED_NAME?: string | null;
  DUE_DATE?: string | null;
  PAID_DATE?: string | null;
  EXPECTED_AMOUNT: number;
  PAID_AMOUNT: number;
  RECEIPT_NO?: string | null;
  GL_VOUCHER_NO?: string | null;
  COMM_NO?: string | null;
  STATUS: 'COLLECTED' | 'FAILED' | 'SKIPPED';
  ERROR_MESSAGE?: string | null;
  CREATED_ON: string;
}

// ============================================================================
// Manual Lapse, Manual Maturity & Paid-Up Conversion Types
// ============================================================================

export interface ManualLapsePreviewResult {
  polNo: string;
  customerName: string;
  prodName: string;
  polStatus: string;
  payFreq: string;
  nextDueDate: string | null;
  graceExpiryDate: string | null;
  overdueDays: number;
  unpaidInstallment: number;
  sumAssured: number;
  isEligible: boolean;
  ineligibilityReason?: string;
}

export interface PolicyLapseRecord {
  LAPSE_ID: number;
  LAPSE_NO: string;
  POL_NO: string;
  LAPSE_DATE: string;
  EFFECTIVE_DATE: string;
  PREV_STATUS?: string | null;
  DUE_DATE?: string | null;
  OVERDUE_DAYS: number;
  UNPAID_PREMIUM: number;
  LAPSE_TYPE: 'MANUAL' | 'AUTO';
  REASON?: string | null;
  REMARKS?: string | null;
  REINSTATED_YN: string;
  REINSTATED_ON?: string | null;
  STATUS: string;
  IS_ACTIVE: string;
  CREATED_BY: string;
  CREATED_ON: string;
  CUSTOMER_NAME?: string | null;
  PROD_NAME?: string | null;
  SUM_ASSURED?: number | null;
}

export interface MaturityPreviewResult {
  polNo: string;
  customerName: string;
  prodName: string;
  polStatus: string;
  policyTerm: number;
  inceptionDate: string;
  maturityDate: string;
  daysToMaturity: number;
  basicSumAssured: number;
  vestedBonusAmount: number;
  terminalBonusAmount: number;
  grossMaturityAmount: number;
  loanDeduction: number;
  interestDeduction: number;
  netMaturityPayable: number;
  isEligible: boolean;
  ineligibilityReason?: string;
}

export interface PaidUpCalculationResult {
  polNo: string;
  customerName: string;
  prodName: string;
  planType: string;
  polStatus: string;
  originalSumAssured: number;
  paidPremiumYears: number;
  premPayTerm: number;
  totalPremiumPaid: number;
  paidUpRatio: number;
  reducedPaidUpSA: number;
  vestedBonus: number;
  totalPaidUpValue: number;
  loanDeduction: number;
  netPaidUpSA: number;
  isEligible: boolean;
  ineligibilityReason?: string;
}

export interface PolicyPaidUpRecord {
  PAIDUP_ID: number;
  PAIDUP_NO: string;
  POL_NO: string;
  EFFECTIVE_DATE: string;
  PREV_STATUS?: string | null;
  ORIGINAL_SUM_ASSURED: number;
  PAID_PREMIUM_YEARS: number;
  PREM_PAY_TERM: number;
  TOTAL_PREMIUM_PAID: number;
  REDUCED_PAIDUP_SA: number;
  VESTED_BONUS: number;
  TOTAL_PAIDUP_VALUE: number;
  LOAN_DEDUCTION: number;
  NET_PAIDUP_SA: number;
  REASON?: string | null;
  REMARKS?: string | null;
  GL_VOUCHER_NO?: string | null;
  STATUS: string;
  APPROVED_BY?: string | null;
  APPROVED_ON?: string | null;
  IS_ACTIVE: string;
  CREATED_BY: string;
  CREATED_ON: string;
  CUSTOMER_NAME?: string | null;
  PROD_NAME?: string | null;
}
