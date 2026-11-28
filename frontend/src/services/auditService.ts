const API_BASE = '/api/audit';

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json'
  };
  const token = localStorage.getItem('kins_auth_token');
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

export interface AuditConfig {
  enabled: boolean;
  paramCode: string;
  subParam: string;
  rawValue: string;
  description: string;
  modifiedBy: string | null;
  modifiedAt: string | null;
}

export const auditService = {
  async getConfig(): Promise<AuditConfig> {
    const res = await fetch(`${API_BASE}/config`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load audit config');
    return data.data;
  },

  async setEnabled(enabled: boolean): Promise<{ config: AuditConfig; message: string }> {
    const res = await fetch(`${API_BASE}/config`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ enabled })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update audit config');
    return { config: data.data, message: data.message };
  },

  async listReportAudits(filters?: { reportCode?: string; runBy?: string; fromDate?: string; toDate?: string }) {
    const p = new URLSearchParams();
    if (filters?.reportCode && filters.reportCode !== 'ALL') p.set('reportCode', filters.reportCode);
    if (filters?.runBy) p.set('runBy', filters.runBy);
    if (filters?.fromDate) p.set('fromDate', filters.fromDate);
    if (filters?.toDate) p.set('toDate', filters.toDate);
    const qs = p.toString() ? `?${p.toString()}` : '';
    const res = await fetch(`${API_BASE}/reports${qs}`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load report execution audits');
    return data.data;
  },

  async listSystemAudits(filters?: { moduleName?: string; userId?: string; actionType?: string; fromDate?: string; toDate?: string }) {
    const p = new URLSearchParams();
    if (filters?.moduleName && filters.moduleName !== 'ALL') p.set('moduleName', filters.moduleName);
    if (filters?.actionType && filters.actionType !== 'ALL') p.set('actionType', filters.actionType);
    if (filters?.userId) p.set('userId', filters.userId);
    if (filters?.fromDate) p.set('fromDate', filters.fromDate);
    if (filters?.toDate) p.set('toDate', filters.toDate);
    const qs = p.toString() ? `?${p.toString()}` : '';
    const res = await fetch(`${API_BASE}/system${qs}`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load system audits');
    return data.data;
  }
};
