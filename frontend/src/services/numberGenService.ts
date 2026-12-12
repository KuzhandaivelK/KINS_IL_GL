export interface NumberGenSetupItem {
  SETUP_ID: number;
  ENTITY_CODE: string;
  ENTITY_NAME: string;
  PREFIX: string;
  SUFFIX: string | null;
  SEPARATOR: string;
  DATE_FORMAT: 'NONE' | 'YYYY' | 'YYYYMM' | 'YYYYMMDD' | 'YYMM' | 'YYMMDD';
  SEQ_PADDING: number;
  START_SEQ_NO: number;
  LAST_SEQ_NO: number;
  RESET_FREQ: 'NONE' | 'YEARLY' | 'MONTHLY';
  LAST_RESET_KEY: string | null;
  IS_ACTIVE: 'Y' | 'N';
  NEXT_PREVIEW: string | null;
  CREATED_BY: string | null;
  CREATED_ON: string | null;
  MODIFIED_BY: string | null;
  MODIFIED_ON: string | null;
}

const API_BASE = '/api/number-generation';

function getHeaders(includeJson = true): Record<string, string> {
  const headers: Record<string, string> = {};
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

export const numberGenService = {
  async getAll(): Promise<NumberGenSetupItem[]> {
    const res = await fetch(API_BASE, { headers: getHeaders(false), credentials: 'include' });
    const data = await handleJson(res, 'Failed to load number generation setups');
    return data.data || [];
  },

  async previewNext(entityCode: string): Promise<string | null> {
    try {
      const res = await fetch(`${API_BASE}/preview/${encodeURIComponent(entityCode)}`, {
        headers: getHeaders(false),
        credentials: 'include'
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.data?.preview || null;
    } catch {
      return null;
    }
  },

  async create(payload: {
    entityCode: string;
    entityName: string;
    prefix: string;
    suffix?: string | null;
    separator?: string;
    dateFormat: string;
    seqPadding: number;
    startSeqNo: number;
    lastSeqNo?: number;
    resetFreq: string;
    isActive: 'Y' | 'N';
  }): Promise<{ message: string; data: NumberGenSetupItem }> {
    const res = await fetch(API_BASE, {
      method: 'POST',
      headers: getHeaders(true),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to create number generation setup');
  },

  async update(
    entityCode: string,
    payload: {
      entityName: string;
      prefix: string;
      suffix?: string | null;
      separator?: string;
      dateFormat: string;
      seqPadding: number;
      startSeqNo: number;
      lastSeqNo: number;
      resetFreq: string;
      isActive: 'Y' | 'N';
    }
  ): Promise<{ message: string; data: NumberGenSetupItem }> {
    const res = await fetch(`${API_BASE}/${encodeURIComponent(entityCode)}`, {
      method: 'PUT',
      headers: getHeaders(true),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to update number generation setup');
  },

  async remove(entityCode: string): Promise<{ message: string }> {
    const res = await fetch(`${API_BASE}/${encodeURIComponent(entityCode)}`, {
      method: 'DELETE',
      headers: getHeaders(false),
      credentials: 'include'
    });
    return handleJson(res, 'Failed to delete number generation setup');
  }
};
