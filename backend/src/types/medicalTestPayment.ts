export type MedicalUwStage =
  | 'MEDICAL_REQUESTED'
  | 'TEST_COMPLETED'
  | 'REPORT_RECEIVED'
  | 'UW_DECIDED';

export type MedicalUwDecision =
  | 'STANDARD'
  | 'LOADED'
  | 'POSTPONED'
  | 'DECLINED'
  | 'FURTHER_TESTS';

export type VendorPaymentStage =
  | 'INVOICE_RECEIVED'
  | 'VERIFIED'
  | 'APPROVED'
  | 'PAYMENT_PROCESSING'
  | 'PAYMENT_COMPLETED'
  | 'REJECTED';

export interface MedicalVendorRecord {
  VENDOR_ID: number;
  VENDOR_CODE: string;
  VENDOR_NAME: string;
  LICENSE_NO: string | null;
  CONTACT_PERSON: string | null;
  PHONE: string | null;
  EMAIL: string | null;
  CITY: string | null;
  BANK_NAME: string | null;
  BANK_ACCOUNT_NO: string | null;
  IBAN: string | null;
  STANDARD_FEE_MER: number;
  STANDARD_FEE_BLOOD: number;
  STANDARD_FEE_CARDIAC: number;
  IS_ACTIVE: 'Y' | 'N';
}

export interface MedicalUwRequestRecord {
  MED_REQ_ID: number;
  REQ_NO: string;
  PROP_NO: string;
  POL_NO: string | null;
  ASSURED_NAME: string;
  ASSURED_AGE: number | null;
  SUM_ASSURED: number;
  VENDOR_ID: number;
  VENDOR_NAME: string;
  REQUIRED_TESTS: string;
  ESTIMATED_FEE: number;
  UW_STAGE: MedicalUwStage;
  SCHEDULED_DATE: string | null;
  REQUESTED_BY: string;
  REQUESTED_ON: string;
  EXAM_DATE: string | null;
  CLINIC_REF_NO: string | null;
  TEST_COMPLETED_BY: string | null;
  TEST_COMPLETED_ON: string | null;
  REPORT_REF_NO: string | null;
  REPORT_SUMMARY: string | null;
  MEDICAL_FINDINGS: string | null;
  REPORT_RECEIVED_BY: string | null;
  REPORT_RECEIVED_ON: string | null;
  UW_DECISION: MedicalUwDecision | null;
  EMR_LOADING_PCT: number;
  UW_DECISION_REMARKS: string | null;
  UW_DECIDED_BY: string | null;
  UW_DECIDED_ON: string | null;
  REMARKS: string | null;
  LINKED_INVOICE_NO?: string | null;
  LINKED_PAYMENT_STAGE?: VendorPaymentStage | null;
}

export interface MedicalVendorInvoiceRecord {
  MED_INV_ID: number;
  INVOICE_REF_NO: string;
  VENDOR_INVOICE_NO: string;
  INVOICE_DATE: string;
  MED_REQ_ID: number | null;
  REQ_NO: string | null;
  PROP_NO: string | null;
  VENDOR_ID: number;
  VENDOR_NAME: string;
  TESTS_BILLED: string;
  INVOICE_AMOUNT: number;
  TAX_AMOUNT: number;
  APPROVED_AMOUNT: number;
  TOTAL_PAYABLE: number;
  PAYMENT_STAGE: VendorPaymentStage;
  RECEIVED_BY: string;
  RECEIVED_ON: string;
  VERIFIED_BY: string | null;
  VERIFIED_ON: string | null;
  VERIFICATION_REMARKS: string | null;
  APPROVED_BY: string | null;
  APPROVED_ON: string | null;
  APPROVAL_REMARKS: string | null;
  PAYMENT_MODE: string | null;
  PAYMENT_REF_NO: string | null;
  PROCESSING_BY: string | null;
  PROCESSING_ON: string | null;
  PAYMENT_REMARKS: string | null;
  PAID_BY: string | null;
  PAID_ON: string | null;
  GL_VOUCHER_NO: string | null;
  REJECTION_REASON: string | null;
  BANK_NAME?: string | null;
  IBAN?: string | null;
  UW_STAGE?: MedicalUwStage | null;
  ASSURED_NAME?: string | null;
}

export interface MedicalTestPaymentSummary {
  underwriting: {
    total: number;
    medicalRequested: number;
    testCompleted: number;
    reportReceived: number;
    uwDecided: number;
  };
  vendorPayment: {
    total: number;
    invoiceReceived: number;
    verified: number;
    approved: number;
    paymentProcessing: number;
    paymentCompleted: number;
    rejected: number;
    totalBilledAmount: number;
    totalApprovedAmount: number;
    totalPaidAmount: number;
  };
}
