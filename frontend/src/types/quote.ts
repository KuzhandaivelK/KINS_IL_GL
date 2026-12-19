export interface ProspectRiderItem {
  PRIDER_UID?: number;
  PROS_UID?: number;
  PRIDER_CODE: string;
  PRIDER_NAME?: string;
  PRIDER_SUM_ASSURED: number | '';
  PRIDER_PREMIUM: number | '';
  PRIDER_CREATED_BY?: string | null;
  PRIDER_CREATED_ON?: string | null;
}

export interface ProspectItem {
  PROS_UID: number;
  PROS_FULL_NAME: string;
  PROS_DOB: string | null;
  PROS_AGE: number | null;
  PROS_GENDER: 'M' | 'F' | 'O';
  PROS_ANN_SALARY: number | null;
  PROS_PLAN: string;
  PROS_TERM: number | null;
  PROS_SUM_ASSURED: number;
  PROS_PREMIUM: number | null;
  PROS_CREATED_BY?: string | null;
  PROS_CREATED_ON?: string | null;
  PLAN_NAME?: string | null;
  RIDER_COUNT?: number;
  TOTAL_PREMIUM?: number;
}

export interface ProspectDetail extends ProspectItem {
  riders: ProspectRiderItem[];
}

export interface ProspectFormData {
  PROS_FULL_NAME: string;
  PROS_DOB: string;
  PROS_AGE: number | '';
  PROS_GENDER: 'M' | 'F' | 'O';
  PROS_ANN_SALARY: number | '';
  PROS_PLAN: string;
  PROS_TERM: number | '';
  PROS_SUM_ASSURED: number | '';
  PROS_PREMIUM: number | '';
  riders: ProspectRiderItem[];
}

export interface PremiumCalcResult {
  basicPremium: number;
  riderPremiums: {
    riderCode: string;
    premium: number;
  }[];
  totalPremium: number;
  modalPremiums: {
    annual: number;
    semiAnnual: number;
    quarterly: number;
    monthly: number;
  };
  note?: string;
}

export interface BenefitIllustrationRow {
  policyYear: number;
  attainedAge: number;
  yearlyPremium: number;
  cumulativePaidPremium: number;
  reversionaryBonusPct?: number;
  yearlyReversionaryBonus?: number;
  accumulatedReversionaryBonus?: number;
  terminalBonusPct?: number;
  terminalBonus?: number;
  deathBenefit: number;
  surrenderValue: number;
  maturityValue: number;
}

export interface EndowmentBenefitIllustration {
  prospectName: string;
  prodCode: string;
  prodName: string;
  prodType: string;
  entryAge: number;
  gender: string;
  policyTerm: number;
  sumAssured: number;
  annualPremium: number;
  surrenderFactor: number;
  surrenderMinYears: number;
  generatedAt: string;
  summary: {
    yearlyPremium: number;
    totalPaidPremium: number;
    peakDeathBenefit: number;
    finalSurrenderValue: number;
    maturityValue: number;
  };
  rows: BenefitIllustrationRow[];
}

export interface VulFundAllocation {
  fundCode: string;
  fundName?: string;
  riskProfile?: string;
  navPrice?: number;
  allocPct: number;
  year1AllocatedAmt?: number;
  year1EstUnits?: number;
}

export interface VulBenefitIllustrationRow {
  policyYear: number;
  attainedAge: number;
  yearlyPremium: number;
  cumulativePremium: number;
  allocChargePct: number;
  allocChargeAmt: number;
  netInvestedPrem: number;
  adminFee: number;
  mortalityRatePer1000?: number;
  mortalityChargeLow: number;
  mortalityChargeHigh: number;
  fmcLow: number;
  fmcHigh: number;
  plannedWithdrawalLow?: number;
  plannedWithdrawalHigh?: number;
  surrenderChargePct: number;
  redemptionChargeLow?: number;
  redemptionChargeHigh?: number;
  fundValueLow: number;
  surrenderValueLow: number;
  deathBenefitLow: number;
  irrCashFlowLow?: number;
  fundValueHigh: number;
  surrenderValueHigh: number;
  deathBenefitHigh: number;
  irrCashFlowHigh?: number;
  maturityValueLow: number;
  maturityValueHigh: number;
}

export interface VulBenefitIllustration {
  prospectName: string;
  prodCode: string;
  prodName: string;
  entryAge: number;
  gender: string;
  smoker?: boolean;
  policyTerm: number;
  premiumPayingTerm?: number;
  sumAssured: number;
  initialAnnualPremium: number;
  escalationRate: number;
  escalationType: string;
  deathBenefitOption: string;
  lowReturnRate: number;
  highReturnRate: number;
  fmcPct?: number;
  meChargePct?: number;
  netYieldIrrLow?: number | null;
  netYieldIrrHigh?: number | null;
  reductionInYieldLow?: number | null;
  reductionInYieldHigh?: number | null;
  fundLastsFullTermLow?: boolean;
  withdrawalStartYear?: number;
  withdrawalAnnualAmount?: number;
  totalProjectedWithdrawn?: number;
  redirectionNote?: string;
  totalProjectedPremium: number;
  maturityValueLow: number;
  maturityValueHigh: number;
  generatedAt: string;
  fundAllocations: VulFundAllocation[];
  rows: VulBenefitIllustrationRow[];
}

export interface QuoteApiResponse<T> {
  success: boolean;
  message?: string;
  quotes?: T[];
  quote?: T;
  calculation?: PremiumCalcResult;
  count?: number;
  errors?: Record<string, any>;
}
