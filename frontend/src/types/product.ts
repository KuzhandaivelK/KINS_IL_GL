export interface ProdCoverItem {
  MPC_PROD_CODE?: string;
  MPC_COVER_CODE: string;
  MPC_DEFAULT_YN: 'Y' | 'N';
  MPC_MANDATORY_YN: 'Y' | 'N';
  MPC_MAX_AGE_ON_MAT?: number | null;
  MPC_PERIOD?: number | null;
  MPC_PREM_PAY_YRS?: number | null;
  MPC_CREATED_BY?: string | null;
  MPC_CREATED_ON?: string | null;
  MPC_MODIFIED_BY?: string | null;
  MPC_MODIFIED_ON?: string | null;
  COVER_DESC?: string | null;
  COVER_TYPE?: string | null;
  COVER_SA_PERC?: number | null;
  TARIFF_RATE_PER?: number | null;
  TARIFF_DEFAULT_RATE?: number | null;
}

export interface VulFundMasterItem {
  FUND_ID: number;
  FUND_CODE: string;
  FUND_NAME: string;
  RISK_PROFILE: string;
  ASSET_CLASS: string;
  NAV_PRICE: number;
  YTD_RETURN_PCT?: number | null;
}

export interface VulProdFundItem {
  VPF_ID?: number;
  PROD_CODE?: string;
  FUND_CODE: string;
  DEFAULT_ALLOC_PCT: number;
  MIN_ALLOC_PCT?: number | null;
  MAX_ALLOC_PCT?: number | null;
  FMC_OVERRIDE_PCT?: number | null;
  FUND_NAME?: string | null;
  RISK_PROFILE?: string | null;
  ASSET_CLASS?: string | null;
  NAV_PRICE?: number | null;
  YTD_RETURN_PCT?: number | null;
}

export interface VulChargeTierItem {
  VCT_ID?: number;
  PROD_CODE?: string;
  POLICY_YEAR_FROM: number;
  POLICY_YEAR_TO: number;
  ALLOC_CHARGE_PCT: number;
  SURRENDER_CHARGE_PCT: number;
}

export interface ProductItem {
  PROD_CODE: string;
  PROD_NAME: string;
  PROD_TYPE: string;
  PROD_TERM_FM: number | null;
  PROD_TERM_TO: number | null;
  PROD_MIN_AGE: number | null;
  PROD_MAX_AGE: number | null;
  PROD_AGE_CALC_MTHD: string | null;
  PROD_JOINT_LIFE_YN: 'Y' | 'N';
  PROD_PERIOD_MULTIPLE: number | null;
  PROD_VALID_FM_DT: string | null;
  PROD_VALID_TO_DT: string | null;
  PROD_COOLOFF_DAYS: number | null;
  PROD_MIN_SA: number | null;
  PROD_MAX_SA: number | null;
  PROD_COMM_CODE: string | null;
  PROD_SURR_YN: 'Y' | 'N';
  PROD_SURR_YEARS: number | null;
  PROD_LOAN_YN: 'Y' | 'N';
  PROD_MAT_YN: 'Y' | 'N';
  PROD_WITHDRAW_YN: 'Y' | 'N';
  PROD_LOB?: 'IL' | 'GL' | 'BOTH' | string;
  PROD_BONUS_CALC_MTHD?: 'MONTHLY' | 'DAILY';
  PROD_FUND_LINKED_YN?: 'Y' | 'N';
  PROD_ESCALATION_YN?: 'Y' | 'N';
  PROD_ESCALATION_RATE?: number | null;
  PROD_ESCALATION_TYPE?: 'COMPOUND' | 'SIMPLE' | string;
  PROD_ESCALATION_MAX_YRS?: number | null;
  PROD_ALLOC_CHARGE_PCT?: number | null;
  PROD_ADMIN_FEE_MONTHLY?: number | null;
  PROD_FMC_PCT?: number | null;
  PROD_MORTALITY_FACTOR?: number | null;
  PROD_DEATH_BENEFIT_OPT?: 'OPTION_A' | 'OPTION_B' | string;
  PROD_PROJ_LOW_RATE?: number | null;
  PROD_PROJ_HIGH_RATE?: number | null;
  PROD_CREATED_BY?: string | null;
  PROD_CREATED_ON?: string | null;
  PROD_MODIFIED_BY?: string | null;
  PROD_MODIFIED_ON?: string | null;
  ATTACHED_COVERS_COUNT?: number;
}

export interface ProductDetail extends ProductItem {
  covers: ProdCoverItem[];
  vulFunds?: VulProdFundItem[];
  vulChargeTiers?: VulChargeTierItem[];
}

export interface ProductFormData {
  PROD_CODE: string;
  PROD_NAME: string;
  PROD_TYPE: string;
  PROD_TERM_FM: number | '';
  PROD_TERM_TO: number | '';
  PROD_MIN_AGE: number | '';
  PROD_MAX_AGE: number | '';
  PROD_AGE_CALC_MTHD: string;
  PROD_JOINT_LIFE_YN: 'Y' | 'N';
  PROD_PERIOD_MULTIPLE: number | '';
  PROD_VALID_FM_DT: string;
  PROD_VALID_TO_DT: string;
  PROD_COOLOFF_DAYS: number | '';
  PROD_MIN_SA: number | '';
  PROD_MAX_SA: number | '';
  PROD_COMM_CODE: string;
  PROD_SURR_YN: 'Y' | 'N';
  PROD_SURR_YEARS: number | '';
  PROD_LOAN_YN: 'Y' | 'N';
  PROD_MAT_YN: 'Y' | 'N';
  PROD_WITHDRAW_YN: 'Y' | 'N';
  PROD_LOB?: 'IL' | 'GL' | 'BOTH' | string;
  PROD_BONUS_CALC_MTHD?: 'MONTHLY' | 'DAILY';
  PROD_FUND_LINKED_YN?: 'Y' | 'N';
  PROD_ESCALATION_YN?: 'Y' | 'N';
  PROD_ESCALATION_RATE?: number | '';
  PROD_ESCALATION_TYPE?: 'COMPOUND' | 'SIMPLE';
  PROD_ESCALATION_MAX_YRS?: number | '';
  PROD_ALLOC_CHARGE_PCT?: number | '';
  PROD_ADMIN_FEE_MONTHLY?: number | '';
  PROD_FMC_PCT?: number | '';
  PROD_MORTALITY_FACTOR?: number | '';
  PROD_DEATH_BENEFIT_OPT?: 'OPTION_A' | 'OPTION_B';
  PROD_PROJ_LOW_RATE?: number | '';
  PROD_PROJ_HIGH_RATE?: number | '';
  covers: ProdCoverItem[];
  vulFunds: VulProdFundItem[];
  vulChargeTiers: VulChargeTierItem[];
}

export interface ProductApiResponse<T> {
  success: boolean;
  message?: string;
  products?: T[];
  product?: T;
  count?: number;
  errors?: Record<string, any>;
}

export const PRODUCT_TYPE_OPTIONS = [
  { value: 'T', label: 'Term Life Insurance' },
  { value: 'E', label: 'Endowment Assurance' },
  { value: 'VUL', label: 'Variable Universal Life (VUL)' },
  { value: 'W', label: 'Whole Life Plan' },
  { value: 'U', label: 'Unit Linked Insurance Plan (ULIP)' },
  { value: 'M', label: 'Money Back Assurance' },
  { value: 'A', label: 'Annuity & Pension' },
  { value: 'G', label: 'Group Term Life' }
];

export const AGE_CALC_OPTIONS = [
  { value: 'ANB', label: 'ANB - Age Next Birthday' },
  { value: 'ALB', label: 'ALB - Age Last Birthday' },
  { value: 'ANR', label: 'ANR - Age Nearest Birthday' }
];
