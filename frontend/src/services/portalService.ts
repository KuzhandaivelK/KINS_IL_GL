const API_BASE = '/api/portal';

const B2C_TOKEN_KEY = 'kins_b2c_token';
const B2B_TOKEN_KEY = 'kins_b2b_token';

function authHeaders(portal: 'B2C' | 'B2B' | 'ADMIN'): Record<string, string> {
  const headers: Record<string, string> = {
    'Accept': 'application/json',
    'Content-Type': 'application/json'
  };
  const key =
    portal === 'B2C' ? B2C_TOKEN_KEY : portal === 'B2B' ? B2B_TOKEN_KEY : 'kins_auth_token';
  const token = localStorage.getItem(key);
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export const portalSession = {
  getB2CToken: () => localStorage.getItem(B2C_TOKEN_KEY),
  setB2CToken: (t: string) => localStorage.setItem(B2C_TOKEN_KEY, t),
  clearB2CToken: () => localStorage.removeItem(B2C_TOKEN_KEY),
  getB2BToken: () => localStorage.getItem(B2B_TOKEN_KEY),
  setB2BToken: (t: string) => localStorage.setItem(B2B_TOKEN_KEY, t),
  clearB2BToken: () => localStorage.removeItem(B2B_TOKEN_KEY)
};

export const portalService = {
  // Public
  async getPublicProducts(): Promise<any[]> {
    const res = await fetch(`${API_BASE}/public/products`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load products');
    return data.data || [];
  },

  // B2C Auth & OTP
  async b2cRegister(payload: {
    fullName: string;
    email: string;
    mobile?: string;
    password: string;
    dob?: string;
    gender?: 'M' | 'F' | 'O';
    nationalId?: string;
    address?: string;
    countryCode?: string;
  }) {
    const res = await fetch(`${API_BASE}/auth/b2c/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Registration failed');
    return data;
  },

  async b2cVerifyOtp(email: string, otpCode: string, purpose: string = 'REGISTER') {
    const res = await fetch(`${API_BASE}/auth/b2c/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otpCode, purpose })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'OTP verification failed');
    return data;
  },

  async b2cResendOtp(email: string, purpose: string = 'REGISTER') {
    const res = await fetch(`${API_BASE}/auth/b2c/resend-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, purpose })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to resend OTP');
    return data;
  },

  async b2cLogin(email: string, password: string) {
    const res = await fetch(`${API_BASE}/auth/b2c/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      const err: any = new Error(data.message || 'Login failed');
      err.otpRequired = Boolean(data.otpRequired);
      throw err;
    }
    if (data.data?.token) {
      portalSession.setB2CToken(data.data.token);
    }
    return data.data;
  },

  // B2C Customer Operations
  async getB2CDashboard() {
    const res = await fetch(`${API_BASE}/b2c/dashboard`, { headers: authHeaders('B2C') });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load customer dashboard');
    return data.data;
  },

  async updateB2CProfile(payload: any) {
    const res = await fetch(`${API_BASE}/b2c/profile`, {
      method: 'PUT',
      headers: authHeaders('B2C'),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update profile');
    return data;
  },

  async calculateB2CPremium(payload: {
    prodCode: string;
    age: number;
    term: number;
    gender: 'M' | 'F' | 'O';
    sumAssured: number;
    payFreq: string;
  }) {
    const res = await fetch(`${API_BASE}/b2c/calculate-premium`, {
      method: 'POST',
      headers: authHeaders('B2C'),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Premium calculation failed');
    return data.data;
  },

  async createB2CServiceRequest(payload: { polNo: string; srType: string; requestSummary: string; payload?: any }) {
    const res = await fetch(`${API_BASE}/b2c/service-requests`, {
      method: 'POST',
      headers: authHeaders('B2C'),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to submit service request');
    return data;
  },

  async getB2CTickets() {
    const res = await fetch(`${API_BASE}/b2c/tickets`, { headers: authHeaders('B2C') });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load support tickets');
    return data.data || [];
  },

  async createB2CTicket(payload: { polNo?: string; category: string; priority: string; subject: string; description: string }) {
    const res = await fetch(`${API_BASE}/b2c/tickets`, {
      method: 'POST',
      headers: authHeaders('B2C'),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to submit support ticket');
    return data;
  },

  // B2B Partner Auth & Operations
  async b2bRegisterOrg(payload: {
    orgName: string;
    partnerType: string;
    licenseNo?: string;
    countryCode?: string;
    currencyCode?: string;
    contactName: string;
    contactEmail: string;
    contactPhone?: string;
    address?: string;
    adminUserId: string;
    adminPassword: string;
  }) {
    const res = await fetch(`${API_BASE}/auth/b2b/register-org`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Organization registration failed');
    return data;
  },

  async b2bLogin(username: string, password: string) {
    const res = await fetch(`${API_BASE}/auth/b2b/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'B2B partner login failed');
    if (data.data?.token) {
      portalSession.setB2BToken(data.data.token);
    }
    return data.data;
  },

  async getB2BDashboard() {
    const res = await fetch(`${API_BASE}/b2b/dashboard`, { headers: authHeaders('B2B') });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load B2B dashboard');
    return data.data;
  },

  async createB2BBranch(payload: { branchCode: string; branchName: string; city?: string; countryCode?: string; managerName?: string; phone?: string; email?: string }) {
    const res = await fetch(`${API_BASE}/b2b/branches`, {
      method: 'POST',
      headers: authHeaders('B2B'),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to create branch');
    return data;
  },

  async createB2BUser(payload: { userId: string; userName: string; password: string; userGroup: string; branchId?: number | null; email?: string; mobile?: string }) {
    const res = await fetch(`${API_BASE}/b2b/users`, {
      method: 'POST',
      headers: authHeaders('B2B'),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to create partner user');
    return data;
  },

  async createB2BServiceRequest(payload: { polNo: string; srType: string; requestSummary: string }) {
    const res = await fetch(`${API_BASE}/b2b/service-requests`, {
      method: 'POST',
      headers: authHeaders('B2B'),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to submit endorsement request');
    return data;
  },

  // Admin Governance
  async adminGetOrganizations(status?: string, partnerType?: string, search?: string) {
    const params = new URLSearchParams();
    if (status && status !== 'ALL') params.append('status', status);
    if (partnerType && partnerType !== 'ALL') params.append('partnerType', partnerType);
    if (search && search.trim()) params.append('search', search.trim());
    const q = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/admin/organizations${q}`, {
      headers: authHeaders('ADMIN'),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load partner organizations');
    return data.data || [];
  },

  async adminDecideOrganization(orgId: number, decision: 'APPROVED' | 'REJECTED' | 'SUSPENDED', remarks?: string) {
    const res = await fetch(`${API_BASE}/admin/organizations/${orgId}/decision`, {
      method: 'POST',
      headers: authHeaders('ADMIN'),
      credentials: 'include',
      body: JSON.stringify({ decision, remarks })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update organization status');
    return data;
  },

  // =========================================================================
  // PHASE 2: B2C SELF-SERVICE (COMPARE, PROPOSAL, CHECKOUT, ULIP, CLAIMS, DOCS)
  // =========================================================================

  async b2cCompareProducts(payload: { prodCodes: string[]; age: number; term: number; gender: 'M' | 'F' | 'O'; sumAssured: number; payFreq: string }) {
    const res = await fetch(`${API_BASE}/b2c/compare-products`, {
      method: 'POST',
      headers: authHeaders('B2C'),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Comparison failed');
    return data.data || [];
  },

  async b2cGetProposals() {
    const res = await fetch(`${API_BASE}/b2c/proposals`, { headers: authHeaders('B2C') });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load proposals');
    return data.data || [];
  },

  async b2cSubmitProposal(payload: any) {
    const res = await fetch(`${API_BASE}/b2c/proposals`, {
      method: 'POST',
      headers: authHeaders('B2C'),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to submit online proposal');
    return data;
  },

  async b2cGetPolicyDetail(polNo: string) {
    const res = await fetch(`${API_BASE}/b2c/policies/${encodeURIComponent(polNo)}`, { headers: authHeaders('B2C') });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load policy details');
    return data.data;
  },

  async b2cPaymentCheckout(payload: { purpose: 'FPR' | 'RPR'; propNo?: string; polNo?: string; paymentMethod: 'CARD' | 'BANK_TRANSFER' | 'WALLET'; cardLast4?: string }) {
    const res = await fetch(`${API_BASE}/b2c/payments/checkout`, {
      method: 'POST',
      headers: authHeaders('B2C'),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Payment checkout failed');
    return data;
  },

  async b2cGetPayments() {
    const res = await fetch(`${API_BASE}/b2c/payments`, { headers: authHeaders('B2C') });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load payments');
    return data.data || [];
  },

  async b2cGetUlipFunds() {
    const res = await fetch(`${API_BASE}/b2c/ulip/funds`, { headers: authHeaders('B2C') });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load ULIP fund data');
    return data.data;
  },

  async b2cSwitchUlipFund(payload: { polNo: string; fromFundCode: string; toFundCode: string; switchPct: number }) {
    const res = await fetch(`${API_BASE}/b2c/ulip/switch`, {
      method: 'POST',
      headers: authHeaders('B2C'),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'ULIP Fund Switch failed');
    return data;
  },

  async portalIntimateClaim(portal: 'B2C' | 'B2B', payload: any) {
    const res = await fetch(`${API_BASE}/${portal.toLowerCase()}/claims/intimate`, {
      method: 'POST',
      headers: authHeaders(portal),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Claim intimation failed');
    return data;
  },

  async portalGetDocuments(portal: 'B2C' | 'B2B') {
    const res = await fetch(`${API_BASE}/${portal.toLowerCase()}/documents`, { headers: authHeaders(portal) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load documents');
    return data.data || [];
  },

  async portalUploadDocument(portal: 'B2C' | 'B2B', file: File, meta: { refType: string; refNo?: string; docType: string; remarks?: string }) {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('refType', meta.refType);
    if (meta.refNo) fd.append('refNo', meta.refNo);
    fd.append('docType', meta.docType);
    if (meta.remarks) fd.append('remarks', meta.remarks);

    const token = portal === 'B2C' ? portalSession.getB2CToken() : portalSession.getB2BToken();
    const res = await fetch(`${API_BASE}/${portal.toLowerCase()}/documents/upload`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Document upload failed');
    return data;
  },

  async portalDownloadDocument(portal: 'B2C' | 'B2B', docId: number, fileName: string) {
    const token = portal === 'B2C' ? portalSession.getB2CToken() : portalSession.getB2BToken();
    const res = await fetch(`${API_BASE}/documents/${docId}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) throw new Error('Document download failed');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  // =========================================================================
  // PHASE 2: B2B DISTRIBUTION (PRODUCTS, PROPOSALS, GROUP UPLOAD, REPORTS)
  // =========================================================================

  async b2bGetProducts() {
    const res = await fetch(`${API_BASE}/b2b/products`, { headers: authHeaders('B2B') });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load partner products');
    return data.data || [];
  },

  async b2bCalculatePremium(payload: any) {
    const res = await fetch(`${API_BASE}/b2b/calculate-premium`, {
      method: 'POST',
      headers: authHeaders('B2B'),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Quotation calculation failed');
    return data.data;
  },

  async b2bSubmitProposal(payload: any) {
    const res = await fetch(`${API_BASE}/b2b/proposals`, {
      method: 'POST',
      headers: authHeaders('B2B'),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Partner proposal submission failed');
    return data;
  },

  async b2bGetGroupQuotes() {
    const res = await fetch(`${API_BASE}/b2b/group-quotes`, { headers: authHeaders('B2B') });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load group quotes');
    return data.data || [];
  },

  async b2bDownloadGroupTemplate() {
    const token = portalSession.getB2BToken();
    const res = await fetch(`${API_BASE}/b2b/group-quotes/template`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) throw new Error('Failed to download group census template');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'KINSURE_Group_Employee_Census_Template.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  async b2bUploadGroupCensus(file: File, meta: { corpName: string; prodCode: string; freeCoverLimit: number; salaryMultiple: number }) {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('corpName', meta.corpName);
    fd.append('prodCode', meta.prodCode);
    fd.append('freeCoverLimit', String(meta.freeCoverLimit));
    fd.append('salaryMultiple', String(meta.salaryMultiple));
    const token = portalSession.getB2BToken();
    const res = await fetch(`${API_BASE}/b2b/group-quotes/upload`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: fd
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Group employee census upload failed');
    return data;
  },

  async b2bExportReport(type: 'business' | 'commissions', format: 'xlsx' | 'csv' = 'xlsx') {
    const token = portalSession.getB2BToken();
    const res = await fetch(`${API_BASE}/b2b/reports/export?type=${type}&format=${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) throw new Error('Failed to export report');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `KINSURE_B2B_${type}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  // =========================================================================
  // PHASE 2: ADMIN ORG PRODUCT ACCESS & PORTAL SERVICE REQUEST QUEUE
  // =========================================================================

  async adminGetOrgProducts(orgId: number) {
    const res = await fetch(`${API_BASE}/admin/organizations/${orgId}/products`, {
      headers: authHeaders('ADMIN'),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load organization products');
    return data.data || [];
  },

  async adminSaveOrgProducts(orgId: number, products: Array<{ prodCode: string; canQuote: boolean; canIssue: boolean; maxSaLimit?: number }>) {
    const res = await fetch(`${API_BASE}/admin/organizations/${orgId}/products`, {
      method: 'PUT',
      headers: authHeaders('ADMIN'),
      credentials: 'include',
      body: JSON.stringify({ products })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to save product permissions');
    return data;
  },

  async adminGetServiceRequests(status?: string) {
    const q = status && status !== 'ALL' ? `?status=${status}` : '';
    const res = await fetch(`${API_BASE}/admin/service-requests${q}`, {
      headers: authHeaders('ADMIN'),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load portal service requests');
    return data.data || [];
  },

  async adminDecideServiceRequest(srNo: string, decision: 'APPROVED' | 'REJECTED' | 'COMPLETED', remarks?: string) {
    const res = await fetch(`${API_BASE}/admin/service-requests/${encodeURIComponent(srNo)}/decision`, {
      method: 'POST',
      headers: authHeaders('ADMIN'),
      credentials: 'include',
      body: JSON.stringify({ decision, remarks })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update service request');
    return data;
  },

  // =========================================================================
  // INDIVIDUAL LIFE (IL) QUICK QUOTE (B2C & B2B PORTALS)
  // =========================================================================
  async getQuickQuoteProducts(channel: 'B2C' | 'B2B'): Promise<any[]> {
    const res = await fetch(`${API_BASE}/quick-quote/products`, {
      headers: authHeaders(channel)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load Individual Life products');
    return data.data || [];
  },

  async calculateQuickQuote(
    channel: 'B2C' | 'B2B',
    payload: {
      PROS_PLAN: string;
      PROS_AGE: number;
      PROS_GENDER: string;
      PROS_TERM: number;
      PROS_SUM_ASSURED: number;
      riders: Array<{ PRIDER_CODE: string; PRIDER_SUM_ASSURED: number }>;
    }
  ): Promise<any> {
    const res = await fetch(`${API_BASE}/quick-quote/calculate`, {
      method: 'POST',
      headers: authHeaders(channel),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Premium calculation failed');
    return data;
  },

  async getQuickQuoteBenefitIllustration(
    channel: 'B2C' | 'B2B',
    payload: {
      PROS_PLAN: string;
      PROS_FULL_NAME?: string;
      PROS_AGE: number;
      PROS_GENDER?: string;
      PROS_TERM: number;
      PROS_SUM_ASSURED: number;
      YEARLY_PREMIUM?: number;
      PROS_UID?: number | null;
    }
  ): Promise<any> {
    const res = await fetch(`${API_BASE}/quick-quote/benefit-illustration`, {
      method: 'POST',
      headers: authHeaders(channel),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to generate Benefit Illustration');
    return data.illustration;
  },

  async downloadQuickQuoteBenefitIllustrationPdf(
    channel: 'B2C' | 'B2B',
    payload: {
      PROS_PLAN: string;
      PROS_FULL_NAME?: string;
      PROS_AGE: number;
      PROS_GENDER?: string;
      PROS_TERM: number;
      PROS_SUM_ASSURED: number;
      YEARLY_PREMIUM?: number;
      PROS_UID?: number | null;
    }
  ): Promise<void> {
    const headers = authHeaders(channel);
    headers['Accept'] = 'application/pdf';
    const res = await fetch(`${API_BASE}/quick-quote/benefit-illustration/pdf`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      let msg = 'Failed to download Benefit Illustration PDF';
      try {
        const err = await res.json();
        if (err?.message) msg = err.message;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Endowment_Benefit_Illustration_${payload.PROS_PLAN}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  async getPortalQuickQuotes(channel: 'B2C' | 'B2B'): Promise<any[]> {
    const res = await fetch(`${API_BASE}/quick-quote/quotes`, {
      headers: authHeaders(channel)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load saved quick quotes');
    return data.data || [];
  },

  async savePortalQuickQuote(channel: 'B2C' | 'B2B', payload: any): Promise<any> {
    const res = await fetch(`${API_BASE}/quick-quote/quotes`, {
      method: 'POST',
      headers: authHeaders(channel),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to save quick quote');
    return data;
  },

  async deletePortalQuickQuote(channel: 'B2C' | 'B2B', prosUid: number): Promise<any> {
    const res = await fetch(`${API_BASE}/quick-quote/quotes/${prosUid}`, {
      method: 'DELETE',
      headers: authHeaders(channel)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to delete quick quote');
    return data;
  },

  // B2B Org-Scoped Policy Premium Statement (by Customer / Policy)
  async b2bGetPremiumStatement(filters?: {
    customer?: string;
    polNo?: string;
    status?: string;
    asOfDate?: string;
  }): Promise<any> {
    const params = new URLSearchParams();
    if (filters?.customer) params.append('customer', filters.customer);
    if (filters?.polNo) params.append('polNo', filters.polNo);
    if (filters?.status && filters.status !== 'ALL') params.append('status', filters.status);
    if (filters?.asOfDate) params.append('asOfDate', filters.asOfDate);
    const q = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/b2b/premium-statement${q}`, {
      headers: authHeaders('B2B')
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load Policy Premium Statement');
    return data.data;
  },

  // B2C Customer-Scoped Policy Premium Statement
  async b2cGetPremiumStatement(filters?: {
    polNo?: string;
    status?: string;
    asOfDate?: string;
  }): Promise<any> {
    const params = new URLSearchParams();
    if (filters?.polNo) params.append('polNo', filters.polNo);
    if (filters?.status && filters.status !== 'ALL') params.append('status', filters.status);
    if (filters?.asOfDate) params.append('asOfDate', filters.asOfDate);
    const q = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/b2c/premium-statement${q}`, {
      headers: authHeaders('B2C')
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load Policy Premium Statement');
    return data.data;
  },

  // =========================================================================
  // ANNUITY MODULE (B2C & B2B PORTALS)
  // =========================================================================
  async getPortalAnnuityProducts(channel: 'B2C' | 'B2B'): Promise<any[]> {
    const res = await fetch(`${API_BASE}/annuity/products`, { headers: authHeaders(channel) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load annuity plans');
    return data.data || [];
  },

  async calculatePortalAnnuity(channel: 'B2C' | 'B2B', payload: any): Promise<any> {
    const res = await fetch(`${API_BASE}/annuity/calculate`, {
      method: 'POST',
      headers: authHeaders(channel),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Annuity quote calculation failed');
    return data.data;
  },

  async getPortalAnnuityContracts(channel: 'B2C' | 'B2B'): Promise<any[]> {
    const res = await fetch(`${API_BASE}/annuity/contracts`, { headers: authHeaders(channel) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load annuity contracts');
    return data.data || [];
  },

  async createPortalAnnuityContract(channel: 'B2C' | 'B2B', payload: any): Promise<any> {
    const res = await fetch(`${API_BASE}/annuity/contracts`, {
      method: 'POST',
      headers: authHeaders(channel),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to enroll annuity contract');
    return data;
  },

  async getPortalAnnuityPayouts(channel: 'B2C' | 'B2B', contractNo: string): Promise<any[]> {
    const res = await fetch(`${API_BASE}/annuity/contracts/${encodeURIComponent(contractNo)}/payouts`, {
      headers: authHeaders(channel)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load annuity payout schedule');
    return data.data || [];
  }
};
