const API_BASE = '/api/unit-linked';

function authHeaders(): Record<string, string> {
  const h: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json'
  };
  const token = localStorage.getItem('kins_auth_token');
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}

export interface UlipFundItem {
  FUND_ID: number;
  FUND_CODE: string;
  FUND_NAME: string;
  RISK_PROFILE: string;
  ASSET_CLASS: string;
  NAV_PRICE: number;
  NAV_DATE?: string;
  YTD_RETURN_PCT?: number;
}

export interface UlipPolicyListItem {
  POL_NO: string;
  POL_PROD_CODE: string;
  PROD_NAME: string;
  PROD_TYPE: string;
  PROD_FUND_LINKED_YN: string;
  POL_STATUS: string;
  POL_SUM_ASSURED: number;
  POL_TERM: number;
  INCEPTION_DATE: string;
  INSURED_NAME: string;
  TOTAL_FUND_VALUE: number;
  TOTAL_UNITS: number;
}

export interface UlipPolicySummary {
  policy: any;
  totalPaidPremium: number;
  totalAllocatedFund: number;
  allocationRatioPct: number;
  totalFundValue: number;
  holdings: any[];
  allocations: any[];
  redirections: any[];
  withdrawals: any[];
  redemptions: any[];
  ledger: any[];
}

export const unitLinkedService = {
  async getFunds(): Promise<UlipFundItem[]> {
    const res = await fetch(`${API_BASE}/funds`, { headers: authHeaders(), credentials: 'include' });
    const data = await res.json();
    if (!data.success) throw new Error(data.message || 'Failed to load funds');
    return data.funds || [];
  },

  async getPolicies(): Promise<UlipPolicyListItem[]> {
    const res = await fetch(`${API_BASE}/policies`, { headers: authHeaders(), credentials: 'include' });
    const data = await res.json();
    if (!data.success) throw new Error(data.message || 'Failed to load policies');
    return data.policies || [];
  },

  async getPolicySummary(polNo: string): Promise<UlipPolicySummary> {
    const res = await fetch(`${API_BASE}/policies/${encodeURIComponent(polNo)}/summary`, {
      headers: authHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.message || 'Failed to load policy summary');
    return data.summary;
  },

  async allocatePremium(
    polNo: string,
    payload: {
      allocations: Array<{ fundCode: string; allocPct: number }>;
      premiumAmount?: number;
      allocChargePct?: number;
      remarks?: string;
    }
  ): Promise<any> {
    const res = await fetch(`${API_BASE}/policies/${encodeURIComponent(polNo)}/allocate-premium`, {
      method: 'POST',
      headers: authHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.message || 'Fund allocation failed');
    return data;
  },

  async redirectPremium(
    polNo: string,
    payload: {
      allocations: Array<{ fundCode: string; allocPct: number }>;
      effectiveDate?: string;
      remarks?: string;
    }
  ): Promise<any> {
    const res = await fetch(`${API_BASE}/policies/${encodeURIComponent(polNo)}/redirect-premium`, {
      method: 'POST',
      headers: authHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.message || 'Premium redirection failed');
    return data;
  },

  async processWithdrawal(
    polNo: string,
    payload: {
      fundCode: string;
      withdrawalAmount: number;
      withdrawalChargePct?: number;
      remarks?: string;
    }
  ): Promise<any> {
    const res = await fetch(`${API_BASE}/policies/${encodeURIComponent(polNo)}/withdraw`, {
      method: 'POST',
      headers: authHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.message || 'Partial withdrawal failed');
    return data;
  },

  async processRedemption(
    polNo: string,
    payload: {
      redemptionType: 'PARTIAL_FUND' | 'FULL_SURRENDER' | 'MATURITY';
      fundCode?: string;
      unitsToRedeem?: number;
      redemptionChargePct?: number;
      remarks?: string;
    }
  ): Promise<any> {
    const res = await fetch(`${API_BASE}/policies/${encodeURIComponent(polNo)}/redeem`, {
      method: 'POST',
      headers: authHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.message || 'Unit redemption failed');
    return data;
  }
};
