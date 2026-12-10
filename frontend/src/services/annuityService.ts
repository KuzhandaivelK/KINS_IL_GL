import {
  AnnuityProductRecord,
  AnnuityQuoteResult,
  AnnuityContractRecord,
  AnnuityPayoutRecord,
  AnnuityValuationRunRecord,
  AnnuityValuationDetailRecord,
  AnnuityPayoutFreq,
  AnnuityContractStatus
} from '../types/annuity';

const API_BASE = '/api/annuity';

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json'
  };
  const token = localStorage.getItem('kins_auth_token');
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

async function handleJson(res: Response, fallbackMsg: string) {
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || fallbackMsg);
  return data;
}

export const annuityService = {
  // 1. Product Configuration
  async getProducts(activeOnly: boolean = false): Promise<AnnuityProductRecord[]> {
    const q = activeOnly ? '?activeOnly=true' : '';
    const res = await fetch(`${API_BASE}/products${q}`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await handleJson(res, 'Failed to load annuity products');
    return data.data || [];
  },

  async createProduct(payload: any): Promise<{ message: string; data: AnnuityProductRecord }> {
    const res = await fetch(`${API_BASE}/products`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to create annuity product');
  },

  async updateProduct(prodCode: string, payload: any): Promise<{ message: string; data: AnnuityProductRecord }> {
    const res = await fetch(`${API_BASE}/products/${encodeURIComponent(prodCode)}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to update annuity product');
  },

  async deleteProduct(prodCode: string): Promise<{ message: string }> {
    const res = await fetch(`${API_BASE}/products/${encodeURIComponent(prodCode)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return handleJson(res, 'Failed to delete annuity product');
  },

  // 2. Calculator
  async calculateQuote(payload: {
    prodCode: string;
    purchasePrice: number;
    age: number;
    defermentYears?: number;
    payoutFreq?: AnnuityPayoutFreq;
  }): Promise<AnnuityQuoteResult> {
    const res = await fetch(`${API_BASE}/calculate`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await handleJson(res, 'Failed to calculate annuity quote');
    return data.data;
  },

  // 3. Transactions
  async getContracts(status?: string, search?: string): Promise<AnnuityContractRecord[]> {
    const params = new URLSearchParams();
    if (status && status !== 'ALL') params.append('status', status);
    if (search && search.trim()) params.append('search', search.trim());
    const q = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/contracts${q}`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await handleJson(res, 'Failed to load annuity contracts');
    return data.data || [];
  },

  async createContract(payload: any): Promise<{ message: string; data: { contract: AnnuityContractRecord; glVoucherNo: string } }> {
    const res = await fetch(`${API_BASE}/contracts`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to issue annuity contract');
  },

  async getContractPayouts(contractNo: string): Promise<AnnuityPayoutRecord[]> {
    const res = await fetch(`${API_BASE}/contracts/${encodeURIComponent(contractNo)}/payouts`, {
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await handleJson(res, 'Failed to load payout schedule');
    return data.data || [];
  },

  async disbursePayout(
    payoutId: number,
    payload: { payMode?: string; paymentRefNo?: string; taxDeductedAmt?: number }
  ): Promise<{ message: string; data: { payout: AnnuityPayoutRecord; glVoucherNo: string } }> {
    const res = await fetch(`${API_BASE}/payouts/${payoutId}/disburse`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to disburse annuity payout');
  },

  async updateContractStatus(
    contractNo: string,
    status: AnnuityContractStatus,
    remarks?: string
  ): Promise<{ message: string; data: AnnuityContractRecord }> {
    const res = await fetch(`${API_BASE}/contracts/${encodeURIComponent(contractNo)}/status`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ status, remarks })
    });
    return handleJson(res, 'Failed to update contract status');
  },

  // 4. Valuation Reports
  async getValuationRuns(): Promise<AnnuityValuationRunRecord[]> {
    const res = await fetch(`${API_BASE}/valuations`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await handleJson(res, 'Failed to load valuation runs');
    return data.data || [];
  },

  async runValuation(payload: {
    valuationDate?: string;
    discountRatePct?: number;
    mortalityBasis?: string;
    inflationRatePct?: number;
  }): Promise<{ message: string; data: { run: AnnuityValuationRunRecord; details: AnnuityValuationDetailRecord[] } }> {
    const res = await fetch(`${API_BASE}/valuations/run`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to run annuity valuation');
  },

  async getValuationById(valRunId: number): Promise<{ run: AnnuityValuationRunRecord; details: AnnuityValuationDetailRecord[] }> {
    const res = await fetch(`${API_BASE}/valuations/${valRunId}`, {
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await handleJson(res, 'Failed to load valuation details');
    return data.data;
  }
};
