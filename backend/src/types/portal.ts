export type PortalType = 'ADMIN' | 'B2B' | 'B2C';

export type PartnerType =
  | 'AGENT'
  | 'BROKER'
  | 'CORP_AGENT'
  | 'BANCASSURANCE'
  | 'FIN_ADVISOR'
  | 'AGGREGATOR'
  | 'TPA'
  | 'CORP_POLICYHOLDER';

export type OrgApprovalStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export interface PortalJwtPayload {
  portalType: PortalType;
  userId: string;
  userName: string;
  userGroup: string;
  tenantId: string;
  // B2C specific
  custAuthId?: number;
  email?: string;
  mobile?: string;
  // B2B specific
  orgId?: number;
  orgCode?: string;
  orgName?: string;
  partnerType?: PartnerType;
  branchId?: number | null;
  intermediaryId?: number | null;
}

export interface PortalOrganizationRecord {
  ORG_ID: number;
  ORG_CODE: string;
  ORG_NAME: string;
  PARTNER_TYPE: PartnerType;
  LICENSE_NO?: string | null;
  LICENSE_EXPIRY?: string | null;
  TAX_REG_NO?: string | null;
  COUNTRY_CODE: string;
  CURRENCY_CODE: string;
  CONTACT_NAME?: string | null;
  CONTACT_EMAIL: string;
  CONTACT_PHONE?: string | null;
  ADDRESS?: string | null;
  INTERMEDIARY_ID?: number | null;
  APPROVAL_STATUS: OrgApprovalStatus;
  APPROVED_BY?: string | null;
  APPROVED_AT?: string | null;
  APPROVAL_REMARKS?: string | null;
  STATUS: string;
  TENANT_ID: string;
  CREATED_BY: string;
  CREATED_AT: string;
  BRANCH_COUNT?: number;
  USER_COUNT?: number;
  POLICY_COUNT?: number;
}

export interface PortalBranchRecord {
  BRANCH_ID: number;
  ORG_ID: number;
  BRANCH_CODE: string;
  BRANCH_NAME: string;
  CITY?: string | null;
  COUNTRY_CODE?: string | null;
  MANAGER_NAME?: string | null;
  PHONE?: string | null;
  EMAIL?: string | null;
  STATUS: string;
  CREATED_BY: string;
  CREATED_AT: string;
}

export interface PortalCustomerProfile {
  CUST_AUTH_ID: number;
  CUST_CODE?: string | null;
  EMAIL: string;
  MOBILE?: string | null;
  FULL_NAME: string;
  DOB?: string | null;
  GENDER?: string | null;
  NATIONAL_ID?: string | null;
  ADDRESS?: string | null;
  COUNTRY_CODE: string;
  KYC_STATUS: string;
  OTP_VERIFIED_YN: string;
  STATUS: string;
  TENANT_ID: string;
  LAST_LOGIN_AT?: string | null;
  LOGIN_COUNT: number;
  CREATED_AT: string;
}

export interface PortalServiceRequestRecord {
  SR_ID: number;
  SR_NO: string;
  PORTAL_TYPE: PortalType;
  CUST_AUTH_ID?: number | null;
  ORG_ID?: number | null;
  POL_NO: string;
  SR_TYPE: string;
  REQUEST_SUMMARY: string;
  PAYLOAD_JSON?: string | null;
  STATUS: string;
  REVIEWED_BY?: string | null;
  REVIEWED_AT?: string | null;
  REVIEW_REMARKS?: string | null;
  CREATED_BY: string;
  CREATED_AT: string;
}

export interface PortalSupportTicketRecord {
  TICKET_ID: number;
  TICKET_NO: string;
  PORTAL_TYPE: PortalType;
  CUST_AUTH_ID?: number | null;
  ORG_ID?: number | null;
  POL_NO?: string | null;
  CATEGORY: string;
  PRIORITY: string;
  SUBJECT: string;
  DESCRIPTION: string;
  STATUS: string;
  RESOLUTION?: string | null;
  CREATED_BY: string;
  CREATED_AT: string;
}

export interface PortalNotificationRecord {
  NOTIF_ID: number;
  PORTAL_TYPE: PortalType;
  RECIPIENT_ID: string;
  CATEGORY: string;
  TITLE: string;
  MESSAGE: string;
  REF_NO?: string | null;
  IS_READ_YN: string;
  CREATED_AT: string;
}
