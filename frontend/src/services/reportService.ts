const API_BASE = '/api/reports';

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json'
  };
  const token = localStorage.getItem('kins_auth_token');
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export interface ReportFilters {
  fromDate?: string;
  toDate?: string;
  lob?: string;
  status?: string;
  channelCode?: string;
  channelType?: string;
  premType?: string;
  agencyId?: string | number;
  asOfDate?: string;
  polNo?: string;
}

function buildQuery(filters?: ReportFilters): string {
  if (!filters) return '';
  const p = new URLSearchParams();
  if (filters.fromDate) p.set('fromDate', filters.fromDate);
  if (filters.toDate) p.set('toDate', filters.toDate);
  if (filters.lob && filters.lob !== 'ALL') p.set('lob', filters.lob);
  if (filters.status && filters.status !== 'ALL') p.set('status', filters.status);
  if (filters.channelCode && filters.channelCode !== 'ALL') p.set('channelCode', filters.channelCode);
  if (filters.channelType && filters.channelType !== 'ALL') p.set('channelType', filters.channelType);
  if (filters.premType && filters.premType !== 'ALL') p.set('premType', filters.premType);
  if (filters.agencyId) p.set('agencyId', String(filters.agencyId));
  if (filters.asOfDate) p.set('asOfDate', filters.asOfDate);
  if (filters.polNo && filters.polNo.trim()) p.set('polNo', filters.polNo.trim());
  const qs = p.toString();
  return qs ? `?${qs}` : '';
}

async function fetchReport<T = any>(endpoint: string, filters?: ReportFilters): Promise<T> {
  const res = await fetch(`${API_BASE}/${endpoint}${buildQuery(filters)}`, {
    headers: getAuthHeaders(),
    credentials: 'include'
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Failed to load ${endpoint}`);
  return data.data;
}

export const reportService = {
  getProposalRegister: (filters?: ReportFilters) => fetchReport('proposal-register', filters),
  getPolicyRegister: (filters?: ReportFilters) => fetchReport('policy-register', filters),
  getClaimsRegister: (filters?: ReportFilters) => fetchReport('claims-register', filters),
  getRegulatoryReturns: () => fetchReport('regulatory-returns'),
  getActuarialValuation: (filters?: ReportFilters) => fetchReport('actuarial-valuation', filters),
  getLapseAnalysis: (filters?: ReportFilters) => fetchReport('lapse-analysis', filters),
  getManagementDashboard: () => fetchReport('management-dashboard'),
  getAgentCommissionStatement: (filters?: ReportFilters) => fetchReport('agent-commission-statement', filters),
  getPolicyCommissionStatement: (filters?: ReportFilters) => fetchReport('policy-commission-statement', filters),
  getPremiumStatement: (filters?: ReportFilters) => fetchReport('premium-statement', filters)
};
