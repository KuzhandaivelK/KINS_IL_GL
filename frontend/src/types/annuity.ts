export type AnnuityType =
  | 'IMMEDIATE'
  | 'DEFERRED'
  | 'JOINT_LIFE'
  | 'PERIOD_CERTAIN'
  | 'RETURN_OF_CORPUS';

export type AnnuityPayoutFreq = 'MONTHLY' | 'QUARTERLY' | 'SEMI_ANNUAL' | 'ANNUAL';

export type AnnuityContractStatus =
  | 'PENDING_PAYMENT'
  | 'DEFERRED'
  | 'IN_PAYOUT'
  | 'SUSPENDED'
  | 'TERMINATED_DEATH'
  | 'SURRENDERED';

export interface AnnuityProductRecord {
  ANN_PROD_ID: number;
  PROD_CODE: string;
  PROD_NAME: string;
  ANNUITY_TYPE: AnnuityType;
  PAYOUT_MODES: string;
  MIN_ENTRY_AGE: number;
  MAX_ENTRY_AGE: number;
  MIN_PURCHASE_PRICE: number;
  MAX_PURCHASE_PRICE: number;
  MIN_DEFERMENT_YRS: number;
  MAX_DEFERMENT_YRS: number;
  GUARANTEE_PERIOD_YRS: number;
  BASE_ANNUITY_RATE_PCT: number;
  ESCALATION_RATE_PCT: number;
  JOINT_SURVIVOR_PCT: number;
  DEATH_BENEFIT_PCT: number;
  DISCOUNT_RATE_PCT: number;
  MORTALITY_LOADING_PCT: number;
  IS_ACTIVE: 'Y' | 'N';
  CREATED_BY: string;
  CREATED_ON: string;
}

export interface AnnuityQuoteResult {
  prodCode: string;
  prodName: string;
  annuityType: AnnuityType;
  purchasePrice: number;
  age: number;
  defermentYears: number;
  payoutFreq: AnnuityPayoutFreq;
  effectiveRatePct: number;
  annualAnnuityAmt: number;
  installmentPayoutAmt: number;
  deathBenefitAmt: number;
  vestingDate: string;
  guaranteePeriodYrs: number;
  escalationRatePct: number;
}

export interface AnnuityContractRecord {
  CONTRACT_ID: number;
  CONTRACT_NO: string;
  PROD_CODE: string;
  PROD_NAME: string;
  ANNUITY_TYPE: AnnuityType;
  SOURCE_CHANNEL: 'CORE' | 'B2B' | 'B2C';
  CUST_AUTH_ID: number | null;
  ORG_ID: number | null;
  ANNUITANT_NAME: string;
  ANNUITANT_DOB: string | null;
  ANNUITANT_AGE: number;
  ANNUITANT_GENDER: 'M' | 'F' | 'O';
  JOINT_ANNUITANT_NAME: string | null;
  JOINT_ANNUITANT_AGE: number | null;
  NOMINEE_NAME: string | null;
  NOMINEE_RELATION: string | null;
  PURCHASE_PRICE: number;
  DEFERMENT_YEARS: number;
  VESTING_DATE: string;
  PAYOUT_FREQ: AnnuityPayoutFreq;
  EFFECTIVE_RATE_PCT: number;
  ANNUAL_ANNUITY_AMT: number;
  INSTALLMENT_PAYOUT_AMT: number;
  GUARANTEE_PERIOD_YRS: number;
  ESCALATION_RATE_PCT: number;
  DEATH_BENEFIT_AMT: number;
  TOTAL_PAYOUTS_PAID: number;
  NEXT_PAYOUT_DATE: string | null;
  BANK_NAME: string | null;
  IBAN: string | null;
  CONTRACT_STATUS: AnnuityContractStatus;
  GL_PURCHASE_VOUCHER_NO: string | null;
  REMARKS: string | null;
  CREATED_BY: string;
  CREATED_ON: string;
}

export interface AnnuityPayoutRecord {
  PAYOUT_ID: number;
  PAYOUT_NO: string;
  CONTRACT_ID: number;
  CONTRACT_NO: string;
  INSTALLMENT_NO: number;
  DUE_DATE: string;
  PAID_DATE: string | null;
  GROSS_PAYOUT_AMT: number;
  TAX_DEDUCTED_AMT: number;
  NET_PAYOUT_AMT: number;
  PAY_MODE: string | null;
  PAYMENT_REF_NO: string | null;
  GL_VOUCHER_NO: string | null;
  PAYOUT_STATUS: 'DUE' | 'PAID' | 'HOLD';
}

export interface AnnuityValuationRunRecord {
  VAL_RUN_ID: number;
  VAL_RUN_NO: string;
  VALUATION_DATE: string;
  DISCOUNT_RATE_PCT: number;
  MORTALITY_BASIS: string;
  INFLATION_RATE_PCT: number;
  TOTAL_CONTRACTS: number;
  TOTAL_PURCHASE_CORPUS: number;
  TOTAL_ANNUAL_LIABILITY: number;
  MATHEMATICAL_RESERVE: number;
  STATUTORY_RESERVE: number;
  SOLVENCY_MARGIN: number;
  RUN_BY: string;
  RUN_ON: string;
}

export interface AnnuityValuationDetailRecord {
  VAL_DTL_ID: number;
  VAL_RUN_ID: number;
  CONTRACT_ID: number;
  CONTRACT_NO: string;
  ANNUITANT_NAME: string;
  PROD_CODE: string;
  ANNUITY_TYPE: string;
  CURRENT_AGE: number;
  REMAINING_LIFE_EXP_YRS: number;
  ANNUAL_ANNUITY_AMT: number;
  PV_FUTURE_PAYOUTS: number;
  PV_DEATH_BENEFIT: number;
  MATHEMATICAL_RESERVE: number;
  STATUTORY_RESERVE: number;
}

export type AnnuityOptionType =
  | 'LIFE_ONLY'
  | 'JOINT_LIFE'
  | 'RETURN_OF_PURCHASE_PRICE'
  | 'PERIOD_CERTAIN';

export interface AnnuityCustomerRecord {
  CUST_ID: number;
  CUSTOMER_CODE: string;
  FULL_NAME: string;
  DOB: string;
  AGE: number;
  GENDER: 'M' | 'F' | 'O';
  NATIONAL_ID: string | null;
  MOBILE: string | null;
  EMAIL: string | null;
  ADDRESS: string;
  CITY: string | null;
  BANK_NAME: string | null;
  IBAN: string | null;
  KYC_STATUS: string;
  CREATED_BY: string;
  CREATED_ON: string;
}

export interface AnnuityProposalRecord {
  ANN_PROP_ID: number;
  ANN_PROP_NO: string;
  CUST_ID: number;
  CUSTOMER_CODE: string;
  CUSTOMER_NAME: string;
  PROD_CODE: string;
  PROD_NAME: string;
  ANNUITY_TYPE: string;
  ANNUITY_OPTION: AnnuityOptionType;
  PURCHASE_PRICE: number;
  DEFERMENT_YEARS: number;
  PAYOUT_FREQ: AnnuityPayoutFreq;
  JOINT_ANNUITANT_NAME: string | null;
  JOINT_ANNUITANT_DOB: string | null;
  JOINT_ANNUITANT_AGE: number | null;
  GUARANTEE_PERIOD_YRS: number;
  ROP_PCT: number;
  QUOTATION_NO: string;
  ANNUITY_RATE_PCT: number;
  ANNUAL_INCOME_AMT: number;
  MONTHLY_INCOME_AMT: number;
  INSTALLMENT_AMT: number;
  DEATH_BENEFIT_AMT: number;
  VESTING_DATE: string;
  PAYMENT_STATUS: 'PENDING' | 'COLLECTED';
  PAYMENT_METHOD: string | null;
  TRANSACTION_REF: string | null;
  PAYMENT_DATE: string | null;
  RECEIPT_NO: string | null;
  GL_RECEIPT_VOUCHER_NO: string | null;
  PROPOSAL_STATUS: 'QUOTED' | 'PAYMENT_COLLECTED' | 'ISSUED';
  ISSUED_CONTRACT_NO: string | null;
  COMMENCEMENT_DATE: string | null;
  CREATED_BY: string;
  CREATED_ON: string;
}

export interface AnnuityBeneficiaryRecord {
  BENEF_ID: number;
  ANN_PROP_NO: string | null;
  CONTRACT_NO: string | null;
  NOMINEE_NAME: string;
  RELATIONSHIP: string;
  SHARE_PCT: number;
  CONTACT_NO: string | null;
  ID_NO: string | null;
  CREATED_BY: string;
  CREATED_ON: string;
}

export interface AnnuitySurvivalVerifRecord {
  SURV_ID: number;
  SURV_REF_NO: string;
  CONTRACT_ID: number;
  CONTRACT_NO: string;
  ANNUITANT_NAME: string;
  VERIFICATION_DATE: string;
  VERIFICATION_METHOD: string;
  CERTIFICATE_REF: string | null;
  VERIFICATION_STATUS: 'VERIFIED' | 'PENDING' | 'EXPIRED' | 'FAILED';
  VALID_UNTIL_DATE: string;
  VERIFIED_BY: string;
  REMARKS: string | null;
}

export interface AnnuityDeathClaimRecord {
  DEATH_CLAIM_ID: number;
  DEATH_CLAIM_NO: string;
  CONTRACT_ID: number;
  CONTRACT_NO: string;
  ANNUITANT_NAME: string;
  ANNUITY_OPTION: string;
  DATE_OF_DEATH: string;
  INTIMATION_DATE: string;
  CAUSE_OF_DEATH: string | null;
  APPLICABLE_BENEFIT_TYPE: string;
  APPLICABLE_BENEFIT_AMT: number;
  PAYEE_NAME: string | null;
  CLAIM_STATUS: string;
  GL_VOUCHER_NO: string | null;
  SETTLED_ON: string | null;
  REMARKS: string | null;
}

export interface AnnuityPayoutAuditRecord {
  AUDIT_ID: number;
  ADVICE_NO: string;
  PAYOUT_ID: number;
  PAYOUT_NO: string;
  CONTRACT_NO: string;
  ANNUITANT_NAME: string;
  ANNUITY_OPTION: string;
  APPROVED_AMOUNT: number;
  PAYOUT_FREQ: string;
  NEXT_DUE_DATE: string | null;
  ELIGIBILITY_STATUS: string;
  SURVIVAL_VERIF_STATUS: string;
  GATEWAY_CHANNEL: string;
  BANK_REFERENCE: string;
  PAYMENT_STATUS: string;
  GL_VOUCHER_NO: string;
  AUDIT_SUMMARY: string;
  GENERATED_BY: string;
  GENERATED_ON: string;
}

export interface AnnuityPaymentHistoryRecord {
  PAYOUT_ID: number;
  PAYOUT_NO: string;
  CONTRACT_NO: string;
  ANNUITANT_NAME: string;
  INSTALLMENT_NO: number;
  DUE_DATE: string;
  PAYMENT_DATE: string;
  GROSS_PAYOUT_AMT: number;
  TAX_DEDUCTED_AMT: number;
  AMOUNT: number;
  STATUS: string;
  PAY_MODE: string | null;
  BANK_REFERENCE: string | null;
  GL_VOUCHER_NO: string | null;
  ADVICE_NO: string | null;
  SURVIVAL_VERIF_STATUS: string | null;
  ELIGIBILITY_STATUS: string | null;
  AUDIT_SUMMARY: string | null;
}
