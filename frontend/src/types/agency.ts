export type DistributionChannelType = 'AGENCY' | 'BROKER' | 'PARTNER' | 'OTHER';

export interface AgencyRecord {
  AGENCY_ID: number;
  AGENCY_CODE: string;
  AGENCY_NAME: string;
  CHANNEL_TYPE: DistributionChannelType;
  SUB_CHANNEL?: string | null;
  HIERARCHY_LEVEL: string;
  TIER_ORDER: number;
  PARENT_AGENCY_ID?: number | null;
  PARENT_CODE?: string | null;
  PARENT_NAME?: string | null;
  BRANCH_NAME?: string | null;
  LICENSE_NO?: string | null;
  LICENSE_EXPIRY_DATE?: string | null;
  CONTACT_PERSON?: string | null;
  MOBILE?: string | null;
  EMAIL?: string | null;
  TAX_ID?: string | null;
  BANK_NAME?: string | null;
  BANK_ACCOUNT_NO?: string | null;
  FY_COMM_PCT: number;
  RN_COMM_PCT: number;
  OVERRIDE_FY_PCT: number;
  OVERRIDE_RN_PCT: number;
  STATUS: string;
  REMARKS?: string | null;
  IS_ACTIVE?: string;
  CREATED_ON?: string;
  HIERARCHY_PATH?: string;
  CHILD_COUNT?: number;
}

export interface AgencyCommRateRecord {
  RATE_ID?: number;
  CHANNEL_TYPE: DistributionChannelType;
  PROD_CODE: string;
  PROD_NAME?: string | null;
  HIERARCHY_LEVEL: string;
  FY_COMM_PCT: number;
  RN_COMM_PCT: number;
  OVERRIDE_FY_PCT: number;
  OVERRIDE_RN_PCT: number;
  EFF_FROM_DATE?: string | null;
  EFF_TO_DATE?: string | null;
  REMARKS?: string | null;
}

export interface HierarchyCommLine {
  HIER_LINE_ID?: number;
  POL_COMM_DTL_ID?: number;
  AGENCY_ID: number;
  AGENCY_CODE: string;
  AGENCY_NAME: string;
  CHANNEL_TYPE: DistributionChannelType;
  SUB_CHANNEL?: string | null;
  HIERARCHY_LEVEL: string;
  TIER_ORDER: number;
  PARENT_AGENCY_ID?: number | null;
  BRANCH_NAME?: string | null;
  HIER_DEPTH?: number;
  IS_OVERRIDE_YN: 'Y' | 'N';
  BASE_PREMIUM: number;
  COMM_PCT: number;
  COMM_AMOUNT: number;
  PAYOUT_STATUS?: string;
}

export interface CommissionPreviewResult {
  agencyId: number;
  prodCode: string;
  premType: string;
  basePremium: number;
  directCommPct: number;
  directCommAmount: number;
  overrideCommPct: number;
  overrideCommAmount: number;
  totalCommPct: number;
  totalCommAmount: number;
  hierarchyLines: HierarchyCommLine[];
}

export interface ProposalCommissionDetail {
  header: {
    PROP_COMM_ID: number;
    PROP_NO: string;
    AGENCY_ID: number;
    AGENCY_CODE: string;
    AGENCY_NAME: string;
    CHANNEL_TYPE: DistributionChannelType;
    SUB_CHANNEL?: string | null;
    PREM_TYPE: string;
    BASE_PREMIUM: number;
    DIRECT_COMM_PCT: number;
    DIRECT_COMM_AMOUNT: number;
    OVERRIDE_COMM_PCT: number;
    OVERRIDE_COMM_AMOUNT: number;
    TOTAL_COMM_PCT: number;
    TOTAL_COMM_AMOUNT: number;
    REMARKS?: string | null;
    CREATED_ON?: string;
  };
  hierarchyLines: HierarchyCommLine[];
}

export interface PolicyCommissionHeader {
  POL_COMM_ID: number;
  COMM_NO: string;
  POL_NO: string;
  PROP_NO?: string | null;
  PROD_CODE?: string | null;
  PROD_NAME?: string | null;
  INSURED_NAME?: string | null;
  AGENCY_ID: number;
  AGENCY_CODE: string;
  AGENCY_NAME: string;
  CHANNEL_TYPE: DistributionChannelType;
  SUB_CHANNEL?: string | null;
  PREM_TYPE: string;
  BASE_PREMIUM: number;
  DIRECT_COMM_PCT: number;
  DIRECT_COMM_AMOUNT: number;
  OVERRIDE_COMM_PCT: number;
  OVERRIDE_COMM_AMOUNT: number;
  TOTAL_COMM_PCT: number;
  TOTAL_COMM_AMOUNT: number;
  COMM_STATUS: string;
  APPROVED_BY?: string | null;
  APPROVED_DATE?: string | null;
  COMM_DATE?: string | null;
  REMARKS?: string | null;
  HIERARCHY_TIERS?: number;
  hierarchyLines?: HierarchyCommLine[];
}
