import {
  MedicalVendorRecord,
  MedicalUwRequestRecord,
  MedicalVendorInvoiceRecord,
  MedicalTestPaymentSummary,
  MedicalUwDecision
} from '../types/medicalTestPayment';

const API_BASE = '/api/medical-test-payment';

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

export const medicalTestPaymentService = {
  async getSummary(): Promise<MedicalTestPaymentSummary> {
    const res = await fetch(`${API_BASE}/summary`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await handleJson(res, 'Failed to load summary');
    return data.data;
  },

  async getVendors(): Promise<MedicalVendorRecord[]> {
    const res = await fetch(`${API_BASE}/vendors`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await handleJson(res, 'Failed to load medical vendors');
    return data.data || [];
  },

  async createVendor(payload: {
    vendorName: string;
    licenseNo?: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    city?: string;
    bankName?: string;
    bankAccountNo?: string;
    iban?: string;
    standardFeeMer?: number;
    standardFeeBlood?: number;
    standardFeeCardiac?: number;
  }): Promise<{ message: string; data: MedicalVendorRecord }> {
    const res = await fetch(`${API_BASE}/vendors`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to register medical vendor');
  },

  // Workflow 1: Medical Underwriting
  async getMedicalRequests(stage?: string, search?: string): Promise<MedicalUwRequestRecord[]> {
    const params = new URLSearchParams();
    if (stage && stage !== 'ALL') params.append('stage', stage);
    if (search && search.trim()) params.append('search', search.trim());
    const q = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/underwriting-requests${q}`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await handleJson(res, 'Failed to load medical underwriting requests');
    return data.data || [];
  },

  async createMedicalRequest(payload: {
    propNo: string;
    assuredName?: string;
    assuredAge?: number;
    sumAssured?: number;
    vendorId: number;
    requiredTests: string;
    estimatedFee?: number;
    scheduledDate?: string;
    remarks?: string;
  }): Promise<{ message: string; data: MedicalUwRequestRecord }> {
    const res = await fetch(`${API_BASE}/underwriting-requests`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to create medical request');
  },

  async markTestCompleted(
    reqNo: string,
    payload: { examDate?: string; clinicRefNo?: string; remarks?: string }
  ): Promise<{ message: string; data: MedicalUwRequestRecord }> {
    const res = await fetch(`${API_BASE}/underwriting-requests/${encodeURIComponent(reqNo)}/complete-test`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to mark test completed');
  },

  async recordReportReceived(
    reqNo: string,
    payload: { reportRefNo?: string; reportSummary: string; medicalFindings?: string }
  ): Promise<{ message: string; data: MedicalUwRequestRecord }> {
    const res = await fetch(`${API_BASE}/underwriting-requests/${encodeURIComponent(reqNo)}/report-received`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to record medical report');
  },

  async recordUnderwritingDecision(
    reqNo: string,
    payload: { uwDecision: MedicalUwDecision; emrLoadingPct?: number; uwDecisionRemarks: string }
  ): Promise<{ message: string; data: MedicalUwRequestRecord }> {
    const res = await fetch(`${API_BASE}/underwriting-requests/${encodeURIComponent(reqNo)}/decision`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to record underwriting decision');
  },

  // Workflow 2: Medical Vendor Payment
  async getVendorInvoices(stage?: string, vendorId?: number, search?: string): Promise<MedicalVendorInvoiceRecord[]> {
    const params = new URLSearchParams();
    if (stage && stage !== 'ALL') params.append('stage', stage);
    if (vendorId) params.append('vendorId', String(vendorId));
    if (search && search.trim()) params.append('search', search.trim());
    const q = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE}/vendor-invoices${q}`, { headers: getAuthHeaders(), credentials: 'include' });
    const data = await handleJson(res, 'Failed to load vendor invoices');
    return data.data || [];
  },

  async createVendorInvoice(payload: {
    vendorInvoiceNo: string;
    invoiceDate?: string;
    medReqId?: number;
    vendorId?: number;
    propNo?: string;
    testsBilled?: string;
    invoiceAmount: number;
    taxAmount?: number;
  }): Promise<{ message: string; data: MedicalVendorInvoiceRecord }> {
    const res = await fetch(`${API_BASE}/vendor-invoices`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to log vendor invoice');
  },

  async verifyVendorInvoice(
    invoiceRefNo: string,
    payload: { action: 'VERIFY' | 'REJECT'; verificationRemarks: string }
  ): Promise<{ message: string; data: MedicalVendorInvoiceRecord }> {
    const res = await fetch(`${API_BASE}/vendor-invoices/${encodeURIComponent(invoiceRefNo)}/verify`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to verify vendor invoice');
  },

  async approveVendorInvoice(
    invoiceRefNo: string,
    payload: { action: 'APPROVE' | 'REJECT'; approvedAmount?: number; approvalRemarks: string }
  ): Promise<{ message: string; data: MedicalVendorInvoiceRecord }> {
    const res = await fetch(`${API_BASE}/vendor-invoices/${encodeURIComponent(invoiceRefNo)}/approve`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to approve vendor invoice');
  },

  async initiateVendorPayment(
    invoiceRefNo: string,
    payload: { paymentMode: string; paymentRefNo?: string; paymentRemarks?: string }
  ): Promise<{ message: string; data: MedicalVendorInvoiceRecord }> {
    const res = await fetch(`${API_BASE}/vendor-invoices/${encodeURIComponent(invoiceRefNo)}/process-payment`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to initiate payment processing');
  },

  async completeVendorPayment(
    invoiceRefNo: string,
    payload: { paymentRefNo?: string; paymentRemarks?: string }
  ): Promise<{ message: string; data: { invoice: MedicalVendorInvoiceRecord; glVoucherNo: string } }> {
    const res = await fetch(`${API_BASE}/vendor-invoices/${encodeURIComponent(invoiceRefNo)}/complete-payment`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    return handleJson(res, 'Failed to complete vendor payment');
  }
};
