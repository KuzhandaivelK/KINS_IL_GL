// frontend/src/types/customer.ts

export type KycStatus = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
export type KycRiskRating = 'LOW' | 'MEDIUM' | 'HIGH';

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
  kycStatus: KycStatus;
  kycVerifiedBy?: string | null;
  kycVerifiedAt?: string | null;
  kycPepFlag?: 'Y' | 'N';
  kycRiskRating?: KycRiskRating;
  kycDocFilename?: string | null;
  kycDocPath?: string | null;
  kycOcrRawText?: string | null;
  kycRemarks?: string | null;
  status: 'Y' | 'N';
  createdAt?: string | null;
  createdBy?: string | null;
  modifiedAt?: string | null;
  modifiedBy?: string | null;
}

export type CreateCustomerInput = Partial<Omit<CustomerListItem, 'customerId' | 'customerName' | 'status' | 'kycStatus'>> & {
  customerId: string;
  customerName: string;
  status: 'Y' | 'N';
  kycStatus?: KycStatus;
};

export type UpdateCustomerInput = Partial<Omit<CustomerListItem, 'customerId'>>;

export interface KycOcrScanResponse {
  rawText: string;
  extractionMethod: 'PDF_TEXT' | 'PDF_OCR' | 'IMAGE_OCR';
  confidence: number;
  autoFilledFields: string[];
  extracted: {
    detectedDocType: string;
    kycIdType?: string;
    kycIdNumber?: string;
    kycTaxId?: string;
    kycIdIssueDate?: string;
    kycIdExpiryDate?: string;
    customerName?: string;
    firstName?: string;
    middleName?: string;
    lastName?: string;
    dob?: string;
    gender?: 'M' | 'F' | 'O';
    fatherSpouseName?: string;
    nationality?: string;
    address?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
    phone?: string;
    email?: string;
  };
  savedDocument: {
    fileName: string;
    storedPath: string;
  };
}
