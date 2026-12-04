import {
  AgencyRecord,
  AgencyCommRateRecord,
  CommissionPreviewResult,
  ProposalCommissionDetail,
  PolicyCommissionHeader
} from '../types/agency';

const API_BASE = '/api/agency';

function getHeaders(): HeadersInit {
  const token = localStorage.getItem('kins_auth_token');
  const headers: Record<string, string> = {
    'Accept': 'application/json',
    'Content-Type': 'application/json'
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

export const agencyService = {
  async getEntities(filters?: { channelType?: string; status?: string; search?: string }): Promise<AgencyRecord[]> {
    const params = new URLSearchParams();
    if (filters?.channelType && filters.channelType !== 'ALL') params.append('channelType', filters.channelType);
    if (filters?.status && filters.status !== 'ALL') params.append('status', filters.status);
    if (filters?.search && filters.search.trim()) params.append('search', filters.search.trim());
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/entities${qs}`, { headers: getHeaders(), credentials: 'include' });
    const json = await handleJson<{ data: AgencyRecord[] }>(res);
    return json.data || [];
  },

  async createEntity(payload: Partial<AgencyRecord>) {
    const res = await fetch(`${API_BASE}/entities`, {
      method: 'POST',
      headers: getHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson<{ success: boolean; message: string; data: AgencyRecord }>(res);
  },

  async updateEntity(agencyId: number, payload: Partial<AgencyRecord>) {
    const res = await fetch(`${API_BASE}/entities/${agencyId}`, {
      method: 'PUT',
      headers: getHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson<{ success: boolean; message: string; data: AgencyRecord }>(res);
  },

  async deleteEntity(agencyId: number) {
    const res = await fetch(`${API_BASE}/entities/${agencyId}`, {
      method: 'DELETE',
      headers: getHeaders(),
      credentials: 'include'
    });
    return handleJson<{ success: boolean; message: string }>(res);
  },

  async getRates(): Promise<AgencyCommRateRecord[]> {
    const res = await fetch(`${API_BASE}/rates`, { headers: getHeaders(), credentials: 'include' });
    const json = await handleJson<{ data: AgencyCommRateRecord[] }>(res);
    return json.data || [];
  },

  async saveRate(payload: Partial<AgencyCommRateRecord>) {
    const res = await fetch(`${API_BASE}/rates`, {
      method: 'POST',
      headers: getHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson<{ success: boolean; message: string; data: AgencyCommRateRecord[] }>(res);
  },

  async deleteRate(rateId: number) {
    const res = await fetch(`${API_BASE}/rates/${rateId}`, {
      method: 'DELETE',
      headers: getHeaders(),
      credentials: 'include'
    });
    return handleJson<{ success: boolean; message: string }>(res);
  },

  async previewCommission(payload: {
    agencyId: number;
    prodCode: string;
    basePremium: number;
    premType?: string;
  }): Promise<CommissionPreviewResult> {
    const res = await fetch(`${API_BASE}/calculate-preview`, {
      method: 'POST',
      headers: getHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const json = await handleJson<{ data: CommissionPreviewResult }>(res);
    return json.data;
  },

  async getProposalCommission(propNo: string): Promise<ProposalCommissionDetail | null> {
    const res = await fetch(`${API_BASE}/proposal/${encodeURIComponent(propNo)}`, {
      headers: getHeaders(),
      credentials: 'include'
    });
    const json = await handleJson<{ data: ProposalCommissionDetail | null }>(res);
    return json.data || null;
  },

  async saveProposalCommission(
    propNo: string,
    payload: {
      agencyId: number;
      prodCode: string;
      basePremium: number;
      premType?: string;
      remarks?: string;
      customRates?: Array<{ agencyId: number; commPct: number }>;
    }
  ) {
    const res = await fetch(`${API_BASE}/proposal/${encodeURIComponent(propNo)}`, {
      method: 'POST',
      headers: getHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson<{ success: boolean; message: string; data: ProposalCommissionDetail }>(res);
  },

  async getPolicyCommissions(polNo: string): Promise<PolicyCommissionHeader[]> {
    const res = await fetch(`${API_BASE}/policy/${encodeURIComponent(polNo)}`, {
      headers: getHeaders(),
      credentials: 'include'
    });
    const json = await handleJson<{ data: PolicyCommissionHeader[] }>(res);
    return json.data || [];
  },

  async savePolicyCommission(
    polNo: string,
    payload: {
      agencyId: number;
      premType?: string;
      basePremium?: number;
      remarks?: string;
      customRates?: Array<{ agencyId: number; commPct: number }>;
    }
  ) {
    const res = await fetch(`${API_BASE}/policy/${encodeURIComponent(polNo)}`, {
      method: 'POST',
      headers: getHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson<{
      success: boolean;
      message: string;
      data: { commNo: string; totalCommAmount: number; commissions: PolicyCommissionHeader[] };
    }>(res);
  },

  async updatePolicyCommissionStatus(commNo: string, status: 'APPROVED' | 'PAID', remarks?: string) {
    const res = await fetch(`${API_BASE}/policy-comm/${encodeURIComponent(commNo)}/status`, {
      method: 'POST',
      headers: getHeaders(),
      credentials: 'include',
      body: JSON.stringify({ status, remarks })
    });
    return handleJson<{ success: boolean; message: string }>(res);
  }
};
