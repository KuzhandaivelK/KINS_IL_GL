import {
  ProposalInfoItem,
  ProposalDetail,
  ProposalFormData,
  TariffRateCalculationResult,
  PaymentFrequency,
  MopCodeOption,
  MedicalGridRule,
  ProposalMedicalDocument
} from '../types/proposal';

const API_BASE_URL = '/api/proposals';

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

export const proposalService = {
  /**
   * Fetch all proposals with status and search filters
   */
  async getProposals(status?: string, search?: string): Promise<{ success: boolean; count: number; proposals: ProposalInfoItem[] }> {
    const params = new URLSearchParams();
    if (status && status.trim() !== '' && status.trim().toUpperCase() !== 'ALL') params.append('status', status.trim());
    if (search && search.trim() !== '') params.append('search', search.trim());

    const queryString = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE_URL}${queryString}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to fetch proposals');
    }
    return data;
  },

  /**
   * Fetch complete proposal details by Proposal No or UID
   */
  async getProposalById(id: string): Promise<{ success: boolean; proposal: ProposalDetail }> {
    const res = await fetch(`${API_BASE_URL}/${encodeURIComponent(id)}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to fetch proposal details');
    }
    return data;
  },

  /**
   * Fetch MOP (Mode of Payment) options from STBL_CODE
   */
  async getMopCodes(): Promise<{ success: boolean; count: number; options: MopCodeOption[] }> {
    const res = await fetch(`${API_BASE_URL}/mop-codes`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to fetch MOP codes');
    }
    return data;
  },

  /**
   * Calculate premium using Oracle Database PKG_PROPOSAL_TARIFF -> PKG_TARIFF
   */
  async calculateTariff(params: {
    prodCode?: string;
    mthCode?: string;
    age: number;
    term: number;
    gender: 'M' | 'F' | 'O';
    sumAssured: number;
    payFreq?: PaymentFrequency;
    riders?: Array<{ riderCode: string; sumAssured: number }>;
    discLoads?: Array<{
      type: 'DISCOUNT' | 'LOADING';
      calcType: 'PERCENTAGE' | 'FLAT' | 'PER_MILLE';
      rateValue: number;
      reason: string;
    }>;
  }): Promise<{ success: boolean; calculation: TariffRateCalculationResult }> {
    const res = await fetch(`${API_BASE_URL}/calculate-tariff`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(params)
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to calculate tariff rate');
    }
    return data;
  },

  /**
   * Create a new proposal
   */
  async createProposal(payload: ProposalFormData): Promise<{ success: boolean; message: string; proposal: ProposalDetail }> {
    const res = await fetch(API_BASE_URL, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) {
      const errorMsg = data.errors && Array.isArray(data.errors)
        ? data.errors.map((e: any) => `${e.path?.join('.') || 'field'}: ${e.message}`).join(', ')
        : data.message || 'Failed to create proposal';
      throw new Error(errorMsg);
    }
    return data;
  },

  /**
   * Update an existing proposal
   */
  async updateProposal(id: string, payload: ProposalFormData): Promise<{ success: boolean; message: string; proposal: ProposalDetail }> {
    const res = await fetch(`${API_BASE_URL}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) {
      const errorMsg = data.errors && Array.isArray(data.errors)
        ? data.errors.map((e: any) => `${e.path?.join('.') || 'field'}: ${e.message}`).join(', ')
        : data.message || 'Failed to update proposal';
      throw new Error(errorMsg);
    }
    return data;
  },

  /**
   * Delete a proposal
   */
  async deleteProposal(id: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE_URL}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to delete proposal');
    }
    return data;
  },

  /**
   * Process a workflow action (Submit, Underwriting Decisions: Approve, Reject, Rework)
   */
  async processWorkflow(
    id: string,
    action: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'REWORK',
    comments: string,
    userRole: string = 'MAKER'
  ): Promise<{ success: boolean; message: string; proposal: ProposalDetail }> {
    const res = await fetch(`${API_BASE_URL}/${encodeURIComponent(id)}/workflow`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ action, comments, userRole })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to process workflow action');
    }
    return data;
  },

  /**
   * Fetch Individual Life Medical Grid rules & evaluate matched rule for Age + Sum Assured
   */
  async getMedicalGrid(
    age?: number,
    sumAssured?: number
  ): Promise<{ success: boolean; grid: MedicalGridRule[]; matchedRule: MedicalGridRule | null }> {
    const params = new URLSearchParams();
    if (age !== undefined && !isNaN(age)) params.append('age', String(age));
    if (sumAssured !== undefined && !isNaN(sumAssured)) params.append('sumAssured', String(sumAssured));
    const qStr = params.toString() ? `?${params.toString()}` : '';

    const res = await fetch(`${API_BASE_URL}/medical-grid${qStr}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to load medical grid');
    }
    return data;
  },

  /**
   * Fetch uploaded Medical Examination documents for a Proposal
   */
  async getMedicalDocuments(propNo: string): Promise<{ success: boolean; documents: ProposalMedicalDocument[] }> {
    const res = await fetch(`${API_BASE_URL}/${encodeURIComponent(propNo)}/medical-docs`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to load proposal medical documents');
    }
    return data;
  },

  /**
   * Upload Medical Examination document for a Proposal
   */
  async uploadMedicalDocument(
    propNo: string,
    params: {
      file: File;
      testName: string;
      examDate?: string;
      clinicName?: string;
      remarks?: string;
    }
  ): Promise<{ success: boolean; message: string; document: ProposalMedicalDocument }> {
    const formData = new FormData();
    formData.append('file', params.file);
    formData.append('testName', params.testName);
    if (params.examDate) formData.append('examDate', params.examDate);
    if (params.clinicName) formData.append('clinicName', params.clinicName);
    if (params.remarks) formData.append('remarks', params.remarks);

    const token = localStorage.getItem('kins_auth_token');
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE_URL}/${encodeURIComponent(propNo)}/medical-docs/upload`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: formData
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to upload medical document');
    }
    return data;
  },

  /**
   * Download a Medical Examination document
   */
  async downloadMedicalDocument(docId: number, fileName: string): Promise<void> {
    const token = localStorage.getItem('kins_auth_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE_URL}/medical-docs/${docId}/download`, {
      method: 'GET',
      headers,
      credentials: 'include'
    });
    if (!res.ok) {
      throw new Error('Failed to download medical document');
    }

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },

  /**
   * Copy an existing proposal into a new DRAFT proposal (Same Customer or Another Customer)
   */
  async copyProposal(
    sourcePropNo: string,
    payload: {
      copyMode: 'SAME_CUSTOMER' | 'ANOTHER_CUSTOMER';
      targetCustomerCode?: string;
      copyBeneficiaries?: boolean;
    }
  ): Promise<{ success: boolean; message: string; proposal: ProposalDetail }> {
    const res = await fetch(`${API_BASE_URL}/${encodeURIComponent(sourcePropNo)}/copy`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to copy proposal');
    }
    return data;
  },

  /**
   * Process Reinsurance (RI) Approval or Rejection on a Proposal (unlocks FPR collection)
   */
  async processRiApproval(
    propNo: string,
    decision: 'APPROVE' | 'REJECT',
    remarks?: string
  ): Promise<{ success: boolean; message: string; proposal: ProposalDetail }> {
    const res = await fetch(`${API_BASE_URL}/${encodeURIComponent(propNo)}/ri-approval`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ decision, remarks })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Failed to process RI approval');
    }
    return data;
  },

  /**
   * Delete a Medical Examination document
   */
  async deleteMedicalDocument(docId: number): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`${API_BASE_URL}/medical-docs/${docId}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to delete medical document');
    }
    return data;
  }
};
