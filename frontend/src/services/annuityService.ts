import {
  AnnuityProductRecord,
  AnnuityQuoteResult,
  AnnuityContractRecord,
  AnnuityPayoutRecord,
  AnnuityValuationRunRecord,
  AnnuityValuationDetailRecord,
  AnnuityPayoutFreq,
  AnnuityContractStatus,
  AnnuityCustomerRecord,
  AnnuityProposalRecord,
  AnnuityBeneficiaryRecord,
  AnnuitySurvivalVerifRecord,
  AnnuityDeathClaimRecord,
  AnnuityPayoutAuditRecord,
  AnnuityPaymentHistoryRecord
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
  },

  // 5. Annuity Lifecycle Screens & 10-Step Payout Engine
  async getCustomers(search?: string): Promise<AnnuityCustomerRecord[]> {
    const q = search && search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    const res = await fetch(`${API_BASE}/lifecycle/customers${q}`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await handleJson(res, 'Failed to load annuity customers');
    return data.data || [];
  },

  async createCustomer(payload: any): Promise<{ message: string; data: AnnuityCustomerRecord }> {
    const res = await fetch(`${API_BASE}/lifecycle/customers`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to register customer');
  },

  async getProposals(status?: string): Promise<AnnuityProposalRecord[]> {
    const q = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
    const res = await fetch(`${API_BASE}/lifecycle/proposals${q}`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await handleJson(res, 'Failed to load annuity proposals');
    return data.data || [];
  },

  async createProposal(payload: any): Promise<{ message: string; data: AnnuityProposalRecord }> {
    const res = await fetch(`${API_BASE}/lifecycle/proposals`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to create annuity proposal');
  },

  async collectPayment(
    propNo: string,
    payload: { paymentMethod: string; transactionRef: string; paymentDate?: string }
  ): Promise<{ message: string; data: AnnuityProposalRecord }> {
    const res = await fetch(`${API_BASE}/lifecycle/proposals/${encodeURIComponent(propNo)}/collect-payment`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to collect payment');
  },

  async issuePolicy(
    propNo: string,
    payload: { commencementDate?: string }
  ): Promise<{ message: string; data: { proposal: AnnuityProposalRecord; contractNo: string } }> {
    const res = await fetch(`${API_BASE}/lifecycle/proposals/${encodeURIComponent(propNo)}/issue-policy`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to issue annuity policy');
  },

  async getBeneficiaries(contractNo?: string, propNo?: string): Promise<AnnuityBeneficiaryRecord[]> {
    const params = new URLSearchParams();
    if (contractNo) params.append('contractNo', contractNo);
    if (propNo) params.append('propNo', propNo);
    const q = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/lifecycle/beneficiaries${q}`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await handleJson(res, 'Failed to load beneficiaries');
    return data.data || [];
  },

  async addBeneficiary(payload: any): Promise<{ message: string; data: AnnuityBeneficiaryRecord }> {
    const res = await fetch(`${API_BASE}/lifecycle/beneficiaries`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to add beneficiary');
  },

  async deleteBeneficiary(benefId: number): Promise<{ message: string }> {
    const res = await fetch(`${API_BASE}/lifecycle/beneficiaries/${benefId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    return handleJson(res, 'Failed to delete beneficiary');
  },

  async getSurvivalVerifications(contractNo?: string): Promise<AnnuitySurvivalVerifRecord[]> {
    const q = contractNo ? `?contractNo=${encodeURIComponent(contractNo)}` : '';
    const res = await fetch(`${API_BASE}/lifecycle/survival-verifications${q}`, {
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await handleJson(res, 'Failed to load survival verifications');
    return data.data || [];
  },

  async recordSurvivalVerification(payload: any): Promise<{ message: string; data: AnnuitySurvivalVerifRecord }> {
    const res = await fetch(`${API_BASE}/lifecycle/survival-verifications`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to record survival verification');
  },

  async getDeathClaims(): Promise<AnnuityDeathClaimRecord[]> {
    const res = await fetch(`${API_BASE}/lifecycle/death-claims`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await handleJson(res, 'Failed to load death claims');
    return data.data || [];
  },

  async processDeathClaim(payload: {
    contractNo: string;
    dateOfDeath: string;
    causeOfDeath?: string;
    payeeName?: string;
    remarks?: string;
  }): Promise<{ message: string; data: AnnuityDeathClaimRecord }> {
    const res = await fetch(`${API_BASE}/lifecycle/death-claims`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to process death claim');
  },

  async executePayoutEngine(
    payoutId: number,
    payload: { gatewayChannel?: string; bankReference?: string; taxDeducted?: number }
  ): Promise<{
    message: string;
    data: {
      adviceNo: string;
      glVoucherNo: string;
      nextDueDate: string;
      netPaidAmt: number;
      audit: AnnuityPayoutAuditRecord | null;
    };
  }> {
    const res = await fetch(`${API_BASE}/lifecycle/payout-engine/execute/${payoutId}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Annuity Payout Engine blocked execution');
  },

  async getPaymentHistory(contractNo?: string): Promise<AnnuityPaymentHistoryRecord[]> {
    const q = contractNo ? `?contractNo=${encodeURIComponent(contractNo)}` : '';
    const res = await fetch(`${API_BASE}/lifecycle/payment-history${q}`, {
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await handleJson(res, 'Failed to load payment history');
    return data.data || [];
  }
};
