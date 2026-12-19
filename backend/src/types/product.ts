export interface ProdCoverRecord {
  MPC_PROD_CODE: string;
  MPC_COVER_CODE: string;
  MPC_DEFAULT_YN?: string | null;
  MPC_MANDATORY_YN?: string | null;
  MPC_MAX_AGE_ON_MAT?: number | null;
  MPC_PERIOD?: number | null;
  MPC_PREM_PAY_YRS?: number | null;
  MPC_CREATED_BY?: string | null;
  MPC_CREATED_ON?: Date | string | null;
  MPC_MODIFIED_BY?: string | null;
  MPC_MODIFIED_ON?: Date | string | null;
  // Joined from MTBL_COVER for convenience
  COVER_DESC?: string | null;
  COVER_TYPE?: string | null;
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

export interface VulProdFundRecord {
  VPF_ID?: number;
  PROD_CODE?: string;
  FUND_CODE: string;
  DEFAULT_ALLOC_PCT: number;
  MIN_ALLOC_PCT?: number | null;
  MAX_ALLOC_PCT?: number | null;
  FMC_OVERRIDE_PCT?: number | null;
  IS_ACTIVE?: string;
  // Joined from T_ULIP_FUND_MASTER
  FUND_NAME?: string | null;
  RISK_PROFILE?: string | null;
  ASSET_CLASS?: string | null;
  NAV_PRICE?: number | null;
  YTD_RETURN_PCT?: number | null;
}

export interface VulChargeTierRecord {
  VCT_ID?: number;
  PROD_CODE?: string;
  POLICY_YEAR_FROM: number;
  POLICY_YEAR_TO: number;
  ALLOC_CHARGE_PCT: number;
  SURRENDER_CHARGE_PCT: number;
  IS_ACTIVE?: string;
}

export interface ProductRecord {
  PROD_CODE: string;
  PROD_NAME: string | null;
  PROD_TYPE: string | null;
  PROD_TERM_FM: number | null;
  PROD_TERM_TO: number | null;
  PROD_MIN_AGE: number | null;
  PROD_MAX_AGE: number | null;
  PROD_AGE_CALC_MTHD: string | null;
  PROD_JOINT_LIFE_YN: string | null;
  PROD_PERIOD_MULTIPLE: number | null;
  PROD_VALID_FM_DT: Date | string | null;
  PROD_VALID_TO_DT: Date | string | null;
  PROD_COOLOFF_DAYS: number | null;
  PROD_MIN_SA: number | null;
  PROD_MAX_SA: number | null;
  PROD_COMM_CODE: string | null;
  PROD_SURR_YN: string | null;
  PROD_SURR_YEARS: number | null;
  PROD_LOAN_YN: string | null;
  PROD_MAT_YN: string | null;
  PROD_WITHDRAW_YN: string | null;
  PROD_LOB?: string | null;
  PROD_BONUS_CALC_MTHD?: 'MONTHLY' | 'DAILY' | string | null;
  PROD_FUND_LINKED_YN?: string | null;
  PROD_ESCALATION_YN?: string | null;
  PROD_ESCALATION_RATE?: number | null;
  PROD_ESCALATION_TYPE?: string | null;
  PROD_ESCALATION_MAX_YRS?: number | null;
  PROD_ALLOC_CHARGE_PCT?: number | null;
  PROD_ADMIN_FEE_MONTHLY?: number | null;
  PROD_FMC_PCT?: number | null;
  PROD_MORTALITY_FACTOR?: number | null;
  PROD_DEATH_BENEFIT_OPT?: string | null;
  PROD_PROJ_LOW_RATE?: number | null;
  PROD_PROJ_HIGH_RATE?: number | null;
  PROD_CREATED_BY?: string | null;
  PROD_CREATED_ON?: Date | string | null;
  PROD_MODIFIED_BY?: string | null;
  PROD_MODIFIED_ON?: Date | string | null;
  // Computed cover count
  ATTACHED_COVERS_COUNT?: number;
}

export interface ProdCoverInput {
  MPC_COVER_CODE: string;
  MPC_DEFAULT_YN?: string;
  MPC_MANDATORY_YN?: string;
  MPC_MAX_AGE_ON_MAT?: number | null;
  MPC_PERIOD?: number | null;
  MPC_PREM_PAY_YRS?: number | null;
}

export interface CreateProductInput {
  PROD_CODE: string;
  PROD_NAME: string;
  PROD_TYPE?: string;
  PROD_TERM_FM?: number | null;
  PROD_TERM_TO?: number | null;
  PROD_MIN_AGE?: number | null;
  PROD_MAX_AGE?: number | null;
  PROD_AGE_CALC_MTHD?: string;
  PROD_JOINT_LIFE_YN?: string;
  PROD_PERIOD_MULTIPLE?: number | null;
  PROD_VALID_FM_DT?: string | null;
  PROD_VALID_TO_DT?: string | null;
  PROD_COOLOFF_DAYS?: number | null;
  PROD_MIN_SA?: number | null;
  PROD_MAX_SA?: number | null;
  PROD_COMM_CODE?: string | null;
  PROD_SURR_YN?: string;
  PROD_SURR_YEARS?: number | null;
  PROD_LOAN_YN?: string;
  PROD_MAT_YN?: string;
  PROD_WITHDRAW_YN?: string;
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
  covers?: ProdCoverInput[];
  vulFunds?: VulProdFundRecord[];
  vulChargeTiers?: VulChargeTierRecord[];
}

export interface UpdateProductInput {
  PROD_NAME: string;
  PROD_TYPE?: string;
  PROD_TERM_FM?: number | null;
  PROD_TERM_TO?: number | null;
  PROD_MIN_AGE?: number | null;
  PROD_MAX_AGE?: number | null;
  PROD_AGE_CALC_MTHD?: string;
  PROD_JOINT_LIFE_YN?: string;
  PROD_PERIOD_MULTIPLE?: number | null;
  PROD_VALID_FM_DT?: string | null;
  PROD_VALID_TO_DT?: string | null;
  PROD_COOLOFF_DAYS?: number | null;
  PROD_MIN_SA?: number | null;
  PROD_MAX_SA?: number | null;
  PROD_COMM_CODE?: string | null;
  PROD_SURR_YN?: string;
  PROD_SURR_YEARS?: number | null;
  PROD_LOAN_YN?: string;
  PROD_MAT_YN?: string;
  PROD_WITHDRAW_YN?: string;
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
  covers?: ProdCoverInput[];
  vulFunds?: VulProdFundRecord[];
  vulChargeTiers?: VulChargeTierRecord[];
}

export interface ProductWithCovers extends ProductRecord {
  covers: ProdCoverRecord[];
  vulFunds?: VulProdFundRecord[];
  vulChargeTiers?: VulChargeTierRecord[];
}
