import {
  ProspectItem,
  ProspectDetail,
  ProspectFormData,
  PremiumCalcResult,
  EndowmentBenefitIllustration,
  VulBenefitIllustration,
  VulFundAllocation,
  QuoteApiResponse
} from '../types/quote';

const API_BASE_URL = '/api/quotes';

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Accept': 'application/json',
    'Content-Type': 'application/json'
  };
  const token = localStorage.getItem('kins_auth_token');
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export const quoteService = {
  /**
   * Fetch all quotes/prospects with optional search & plan filters
   */
  async getQuotes(search?: string, plan?: string): Promise<QuoteApiResponse<ProspectItem>> {
    const params = new URLSearchParams();
    if (search && search.trim() !== '') params.append('search', search.trim());
    if (plan && plan.trim() !== '') params.append('plan', plan.trim());

    const queryString = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE_URL}${queryString}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });

    return await res.json();
  },

  /**
   * Fetch single quote details with attached riders
   */
  async getQuoteById(prosUid: number): Promise<QuoteApiResponse<ProspectDetail>> {
    const res = await fetch(`${API_BASE_URL}/${prosUid}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });

    return await res.json();
  },

  /**
   * Create a new quick quote
   */
  async createQuote(formData: ProspectFormData): Promise<QuoteApiResponse<ProspectDetail>> {
    const payload = {
      PROS_FULL_NAME: formData.PROS_FULL_NAME.trim(),
      PROS_DOB: formData.PROS_DOB || null,
      PROS_AGE: formData.PROS_AGE === '' ? null : Number(formData.PROS_AGE),
      PROS_GENDER: formData.PROS_GENDER || 'M',
      PROS_ANN_SALARY: formData.PROS_ANN_SALARY === '' ? null : Number(formData.PROS_ANN_SALARY),
      PROS_PLAN: formData.PROS_PLAN.trim().toUpperCase(),
      PROS_TERM: formData.PROS_TERM === '' ? null : Number(formData.PROS_TERM),
      PROS_SUM_ASSURED: Number(formData.PROS_SUM_ASSURED),
      PROS_PREMIUM: formData.PROS_PREMIUM === '' ? null : Number(formData.PROS_PREMIUM),
      riders: formData.riders.map((r) => ({
        PRIDER_CODE: r.PRIDER_CODE,
        PRIDER_NAME: r.PRIDER_NAME,
        PRIDER_SUM_ASSURED: r.PRIDER_SUM_ASSURED === '' ? null : Number(r.PRIDER_SUM_ASSURED),
        PRIDER_PREMIUM: r.PRIDER_PREMIUM === '' ? null : Number(r.PRIDER_PREMIUM)
      }))
    };

    const res = await fetch(API_BASE_URL, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });

    return await res.json();
  },

  /**
   * Update an existing quick quote
   */
  async updateQuote(prosUid: number, formData: ProspectFormData): Promise<QuoteApiResponse<ProspectDetail>> {
    const payload = {
      PROS_FULL_NAME: formData.PROS_FULL_NAME.trim(),
      PROS_DOB: formData.PROS_DOB || null,
      PROS_AGE: formData.PROS_AGE === '' ? null : Number(formData.PROS_AGE),
      PROS_GENDER: formData.PROS_GENDER || 'M',
      PROS_ANN_SALARY: formData.PROS_ANN_SALARY === '' ? null : Number(formData.PROS_ANN_SALARY),
      PROS_PLAN: formData.PROS_PLAN.trim().toUpperCase(),
      PROS_TERM: formData.PROS_TERM === '' ? null : Number(formData.PROS_TERM),
      PROS_SUM_ASSURED: Number(formData.PROS_SUM_ASSURED),
      PROS_PREMIUM: formData.PROS_PREMIUM === '' ? null : Number(formData.PROS_PREMIUM),
      riders: formData.riders.map((r) => ({
        PRIDER_CODE: r.PRIDER_CODE,
        PRIDER_NAME: r.PRIDER_NAME,
        PRIDER_SUM_ASSURED: r.PRIDER_SUM_ASSURED === '' ? null : Number(r.PRIDER_SUM_ASSURED),
        PRIDER_PREMIUM: r.PRIDER_PREMIUM === '' ? null : Number(r.PRIDER_PREMIUM)
      }))
    };

    const res = await fetch(`${API_BASE_URL}/${prosUid}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });

    return await res.json();
  },

  /**
   * Delete a quick quote
   */
  async deleteQuote(prosUid: number): Promise<QuoteApiResponse<never>> {
    const res = await fetch(`${API_BASE_URL}/${prosUid}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });

    return await res.json();
  },

  /**
   * Calculate premium via Calculation Engine
   */
  async calculatePremium(params: {
    PROS_PLAN: string;
    PROS_AGE: number;
    PROS_GENDER?: string;
    PROS_TERM: number;
    PROS_SUM_ASSURED: number;
    riders?: { PRIDER_CODE: string; PRIDER_SUM_ASSURED: number }[];
  }): Promise<{ success: boolean; calculation?: PremiumCalcResult; message?: string }> {
    const res = await fetch(`${API_BASE_URL}/calculate`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(params)
    });

    return await res.json();
  },

  /**
   * Build Endowment Policy Benefit Illustration (on-screen tabular data)
   */
  async getBenefitIllustration(params: {
    PROS_FULL_NAME?: string;
    PROS_PLAN: string;
    PROS_AGE: number;
    PROS_GENDER?: string;
    PROS_TERM: number;
    PROS_SUM_ASSURED: number;
    PROS_PREMIUM?: number;
  }): Promise<{ success: boolean; illustration?: EndowmentBenefitIllustration; message?: string }> {
    const res = await fetch(`${API_BASE_URL}/benefit-illustration`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(params)
    });
    return await res.json();
  },

  /**
   * Download Endowment Policy Benefit Illustration as a PDF file
   */
  async downloadBenefitIllustrationPdf(params: {
    PROS_FULL_NAME?: string;
    PROS_PLAN: string;
    PROS_AGE: number;
    PROS_GENDER?: string;
    PROS_TERM: number;
    PROS_SUM_ASSURED: number;
    PROS_PREMIUM?: number;
  }): Promise<void> {
    const token = localStorage.getItem('kins_auth_token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE_URL}/benefit-illustration/pdf`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(params)
    });
    if (!res.ok) {
      let errMsg = 'Failed to download Benefit Illustration PDF';
      try {
        const j = await res.json();
        if (j?.message) errMsg = j.message;
      } catch { /* ignore */ }
      throw new Error(errMsg);
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Endowment_Benefit_Illustration_${params.PROS_PLAN}_${params.PROS_TERM}Yr.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  /**
   * Build Variable Universal Life (VUL) Benefit Illustration with Escalation Premium & Dual-Rate Fund Projections
   */
  async getVulBenefitIllustration(params: {
    PROS_FULL_NAME?: string;
    PROS_PLAN: string;
    PROS_AGE: number;
    PROS_GENDER?: string;
    SMOKER?: boolean;
    PROS_TERM: number;
    PROS_PPT?: number;
    PROS_SUM_ASSURED: number;
    INITIAL_PREMIUM?: number;
    PROS_PREMIUM?: number;
    ESCALATION_RATE?: number;
    ESCALATION_TYPE?: 'COMPOUND' | 'SIMPLE';
    ESCALATION_MAX_YRS?: number;
    DEATH_BENEFIT_OPT?: 'LEVEL' | 'INCREASING' | 'OPTION_A' | 'OPTION_B';
    LOW_RATE?: number;
    HIGH_RATE?: number;
    ME_CHARGE_PCT?: number;
    WITHDRAWAL_START_YR?: number;
    WITHDRAWAL_ANNUAL?: number;
    REDIRECTION_NOTE?: string;
    FUND_ALLOCATIONS?: VulFundAllocation[];
  }): Promise<{ success: boolean; illustration?: VulBenefitIllustration; message?: string }> {
    const res = await fetch(`${API_BASE_URL}/vul-benefit-illustration`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(params)
    });
    return await res.json();
  },

  /**
   * Download Variable Universal Life (VUL) Benefit Illustration as a PDF file
   */
  async downloadVulBenefitIllustrationPdf(params: {
    PROS_FULL_NAME?: string;
    PROS_PLAN: string;
    PROS_AGE: number;
    PROS_GENDER?: string;
    SMOKER?: boolean;
    PROS_TERM: number;
    PROS_PPT?: number;
    PROS_SUM_ASSURED: number;
    INITIAL_PREMIUM?: number;
    PROS_PREMIUM?: number;
    ESCALATION_RATE?: number;
    ESCALATION_TYPE?: 'COMPOUND' | 'SIMPLE';
    ESCALATION_MAX_YRS?: number;
    DEATH_BENEFIT_OPT?: 'LEVEL' | 'INCREASING' | 'OPTION_A' | 'OPTION_B';
    LOW_RATE?: number;
    HIGH_RATE?: number;
    ME_CHARGE_PCT?: number;
    WITHDRAWAL_START_YR?: number;
    WITHDRAWAL_ANNUAL?: number;
    REDIRECTION_NOTE?: string;
    FUND_ALLOCATIONS?: VulFundAllocation[];
  }): Promise<void> {
    const token = localStorage.getItem('kins_auth_token');
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE_URL}/vul-benefit-illustration/pdf`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(params)
    });
    if (!res.ok) {
      let errMsg = 'Failed to download VUL Benefit Illustration PDF';
      try {
        const j = await res.json();
        if (j?.message) errMsg = j.message;
      } catch { /* ignore */ }
      throw new Error(errMsg);
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `VUL_Benefit_Illustration_${params.PROS_PLAN}_${params.PROS_TERM}Yr.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  }
};
