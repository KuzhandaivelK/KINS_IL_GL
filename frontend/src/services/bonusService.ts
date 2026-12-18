export type BonusType = 'REVERSIONARY' | 'TERMINAL';
export type BonusCalcBasis = 'SUM_ASSURED' | 'VESTED_BONUS';

export interface BonusRateItem {
  BONUS_RATE_ID: number;
  PROD_CODE: string;
  PROD_NAME?: string;
  PROD_TYPE?: string;
  BONUS_TYPE: BonusType;
  POLICY_YEAR: number;
  BONUS_PCT: number;
  CALC_BASIS: BonusCalcBasis;
  EFFECTIVE_FROM: string | null;
  EFFECTIVE_TO: string | null;
  REMARKS: string | null;
  IS_ACTIVE: 'Y' | 'N';
  CREATED_BY: string | null;
  CREATED_ON: string | null;
}

export interface BonusSimulationRow {
  policyYear: number;
  reversionaryPct: number;
  yearlyReversionaryBonus: number;
  accumulatedReversionaryBonus: number;
  terminalPct: number;
  terminalBonus: number;
  totalMaturityBenefit: number;
}

export interface BonusSimulationResult {
  prodCode: string;
  sumAssured: number;
  term: number;
  hasBonusConfig: boolean;
  totalReversionaryBonus: number;
  terminalBonus: number;
  totalMaturityValue: number;
  rows: BonusSimulationRow[];
}

const API_BASE = '/api/bonus';

function getHeaders(includeJson = true): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (includeJson) headers['Content-Type'] = 'application/json';
  const token = localStorage.getItem('kins_auth_token');
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

async function handleJson(res: Response, fallback: string) {
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.message || fallback);
  return data;
}

export const bonusService = {
  async listRates(prodCode?: string, bonusType?: string): Promise<BonusRateItem[]> {
    const params = new URLSearchParams();
    if (prodCode && prodCode !== 'ALL') params.append('prodCode', prodCode);
    if (bonusType && bonusType !== 'ALL') params.append('bonusType', bonusType);
    const q = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/rates${q}`, { headers: getHeaders(false), credentials: 'include' });
    const data = await handleJson(res, 'Failed to load bonus rates');
    return data.data || [];
  },

  async saveRates(payload: {
    prodCode: string;
    bonusType: BonusType;
    yearFrom: number;
    yearTo: number;
    bonusPct: number;
    calcBasis: BonusCalcBasis;
    effectiveFrom?: string;
    effectiveTo?: string;
    remarks?: string;
    isActive: 'Y' | 'N';
  }): Promise<{ message: string; data: BonusRateItem[] }> {
    const res = await fetch(`${API_BASE}/rates`, {
      method: 'POST',
      headers: getHeaders(true),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to save bonus rate');
  },

  async deleteRate(id: number): Promise<{ message: string }> {
    const res = await fetch(`${API_BASE}/rates/${id}`, {
      method: 'DELETE',
      headers: getHeaders(false),
      credentials: 'include'
    });
    return handleJson(res, 'Failed to delete bonus rate');
  },

  async simulate(payload: { prodCode: string; sumAssured: number; term: number }): Promise<BonusSimulationResult> {
    const res = await fetch(`${API_BASE}/simulate`, {
      method: 'POST',
      headers: getHeaders(true),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await handleJson(res, 'Failed to simulate endowment bonus');
    return data.data;
  }
};
