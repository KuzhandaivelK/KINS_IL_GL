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
  }
};
