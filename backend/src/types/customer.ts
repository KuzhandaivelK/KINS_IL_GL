export interface OracleCustomerRecord {
  CUST_CODE: string;
  CUST_NAME: string | null;
  CUST_SALUTATION?: string | null;
  CUST_FIRST_NAME?: string | null;
  CUST_MID_NAME?: string | null;
  CUST_LAST_NAME?: string | null;
  CUST_DOB?: string | Date | null;
  CUST_GENDER?: string | null;
  CUST_MARITAL_STATUS?: string | null;
  CUST_RELIGION?: string | null;
  CUST_NATIONALITY?: string | null;
  CUST_FATHER_SPOUSE_NAME?: string | null;
  CUST_CATEGORY?: string | null;
  CUST_MOBILE?: string | null;
  CUST_ALT_PHONE?: string | null;
  CUST_EMAIL?: string | null;
  CUST_ADDRESS?: string | null;
  CUST_SAME_AS_PERMANENT?: string | null;
  CUST_PERM_ADDRESS?: string | null;
  CUST_CITY?: string | null;
  CUST_STATE?: string | null;
  CUST_POSTAL_CODE?: string | null;
  CUST_COUNTRY?: string | null;
  CUST_OCCUPATION?: string | null;
  CUST_EMPLOYER_NAME?: string | null;
  CUST_ANNUAL_INCOME?: number | null;
  CUST_SOURCE_OF_FUNDS?: string | null;
  CUST_BANK_NAME?: string | null;
  CUST_BANK_ACCOUNT?: string | null;
  CUST_IFSC_SWIFT?: string | null;
  KYC_ID_TYPE?: string | null;
  KYC_ID_NUMBER?: string | null;
  KYC_ID_ISSUE_DATE?: string | Date | null;
  KYC_ID_EXPIRY_DATE?: string | Date | null;
  KYC_TAX_ID?: string | null;
  KYC_STATUS?: string | null;
  KYC_VERIFIED_BY?: string | null;
  KYC_VERIFIED_AT?: string | Date | null;
  KYC_PEP_FLAG?: string | null;
  KYC_RISK_RATING?: string | null;
  KYC_DOC_FILENAME?: string | null;
  KYC_DOC_PATH?: string | null;
  KYC_OCR_RAW_TEXT?: string | null;
  KYC_REMARKS?: string | null;
  CUST_STATUS?: string | null;
  CUST_CREATED_AT?: Date | string | null;
  CUST_CREATED_BY?: string | null;
  CUST_MODIFIED_AT?: Date | string | null;
  CUST_MODIFIED_BY?: string | null;
}

export interface CustomerListItem {
  customerId: string;
  customerName: string;
  salutation?: string | null;
  firstName?: string | null;
  middleName?: string | null;
  lastName?: string | null;
  dob?: string | null;
  gender?: string | null;
  maritalStatus?: string | null;
  religion?: string | null;
  nationality?: string | null;
  fatherSpouseName?: string | null;
  customerType?: string | null;
  phone?: string | null;
  altPhone?: string | null;
  email?: string | null;
  address?: string | null;
  sameAsPermanent?: 'Y' | 'N';
  permAddress?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  occupation?: string | null;
  employerName?: string | null;
  annualIncome?: number | null;
  sourceOfFunds?: string | null;
  bankName?: string | null;
  bankAccount?: string | null;
  ifscSwift?: string | null;
  kycIdType?: string | null;
  kycIdNumber?: string | null;
  kycIdIssueDate?: string | null;
  kycIdExpiryDate?: string | null;
  kycTaxId?: string | null;
  kycStatus: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
  kycVerifiedBy?: string | null;
  kycVerifiedAt?: string | null;
  kycPepFlag?: 'Y' | 'N';
  kycRiskRating?: 'LOW' | 'MEDIUM' | 'HIGH';
  kycDocFilename?: string | null;
  kycDocPath?: string | null;
  kycOcrRawText?: string | null;
  kycRemarks?: string | null;
  status: 'Y' | 'N';
  createdAt?: Date | string | null;
  createdBy?: string | null;
  modifiedAt?: Date | string | null;
  modifiedBy?: string | null;
}

export interface CreateCustomerInput extends Partial<Omit<CustomerListItem, 'customerId' | 'customerName' | 'status' | 'kycStatus'>> {
  customerId: string;
  customerName: string;
  status?: 'Y' | 'N';
  kycStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
  createdBy?: string;
}

export interface UpdateCustomerInput extends Partial<Omit<CustomerListItem, 'customerId'>> {
  modifiedBy?: string;
}
