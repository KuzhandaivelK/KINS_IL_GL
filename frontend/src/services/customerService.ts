// frontend/src/services/customerService.ts

import {
  CreateCustomerInput,
  UpdateCustomerInput,
  CustomerListItem,
  KycOcrScanResponse
} from '../types/customer';

const API_BASE_URL = '/api';

function getAuthHeaders(includeJson = true): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  const token = localStorage.getItem('kins_auth_token');
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

async function parseResponse(response: Response) {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return await response.json();
  }
  const text = await response.text();
  return {
    success: false,
    message: response.ok ? text : `Server error (${response.status}): ${response.statusText || text.slice(0, 120)}`
  };
}

export const customerService = {
  async getCustomers(
    search?: string,
    kycStatus?: string
  ): Promise<{ success: boolean; customers: CustomerListItem[]; message?: string }> {
    try {
      const params = new URLSearchParams();
      if (search && search.trim()) params.append('search', search.trim());
      if (kycStatus && kycStatus !== 'ALL') params.append('kycStatus', kycStatus);
      const q = params.toString() ? `?${params.toString()}` : '';
      const response = await fetch(`${API_BASE_URL}/customers${q}`, {
        method: 'GET',
        headers: getAuthHeaders(false),
        credentials: 'include'
      });
      const data = await parseResponse(response);
      if (response.ok && data.success) {
        return { success: true, customers: data.data?.customers || [] };
      }
      return { success: false, customers: [], message: data.message || 'Failed to fetch customers' };
    } catch (err: any) {
      return { success: false, customers: [], message: err?.message || 'Network error' };
    }
  },

  async getCustomer(customerId: string): Promise<{ success: boolean; customer?: CustomerListItem; message?: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/customers/${encodeURIComponent(customerId)}`, {
        method: 'GET',
        headers: getAuthHeaders(false),
        credentials: 'include'
      });
      const data = await parseResponse(response);
      if (response.ok && data.success) {
        return { success: true, customer: data.data?.customer };
      }
      return { success: false, message: data.message || 'Failed to fetch customer details' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network error' };
    }
  },

  async getCustomerForProposal(customerId: string): Promise<{
    success: boolean;
    assured?: {
      customerCode: string;
      fullName: string;
      dob: string | null;
      age: number;
      gender: 'M' | 'F' | 'O';
      occupation: string | null;
      annualIncome: number;
      idType: string;
      idNo: string | null;
      mobile: string | null;
      email: string | null;
      address: string | null;
      kycStatus: string;
    };
    message?: string;
  }> {
    try {
      const response = await fetch(`${API_BASE_URL}/customers/${encodeURIComponent(customerId.trim())}/proposal-assured`, {
        method: 'GET',
        headers: getAuthHeaders(false),
        credentials: 'include'
      });
      const data = await parseResponse(response);
      if (response.ok && data.success) {
        return { success: true, assured: data.data?.assured, message: data.message };
      }
      return { success: false, message: data.message || 'Customer not found' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network error' };
    }
  },

  async scanKycDocument(
    file: File
  ): Promise<{ success: boolean; data?: KycOcrScanResponse; message?: string }> {
    try {
      const formData = new FormData();
      formData.append('document', file);
      const response = await fetch(`${API_BASE_URL}/customers/ocr-scan`, {
        method: 'POST',
        headers: getAuthHeaders(false),
        credentials: 'include',
        body: formData
      });
      const data = await parseResponse(response);
      if (response.ok && data.success) {
        return { success: true, data: data.data, message: data.message };
      }
      return { success: false, message: data.message || 'Failed to scan identity document' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network error while scanning document' };
    }
  },

  async createCustomer(
    input: CreateCustomerInput
  ): Promise<{ success: boolean; customer?: CustomerListItem; message?: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/customers`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify(input)
      });
      const data = await parseResponse(response);
      if (response.ok && data.success) {
        return { success: true, customer: data.data?.customer, message: data.message };
      }
      return { success: false, message: data.message || 'Failed to create customer' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network error' };
    }
  },

  async updateCustomer(
    customerId: string,
    input: UpdateCustomerInput
  ): Promise<{ success: boolean; customer?: CustomerListItem; message?: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/customers/${encodeURIComponent(customerId)}`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        credentials: 'include',
        body: JSON.stringify(input)
      });
      const data = await parseResponse(response);
      if (response.ok && data.success) {
        return { success: true, customer: data.data?.customer, message: data.message };
      }
      return { success: false, message: data.message || 'Failed to update customer' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network error' };
    }
  },

  async deleteCustomer(customerId: string): Promise<{ success: boolean; message?: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/customers/${encodeURIComponent(customerId)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(false),
        credentials: 'include'
      });
      const data = await parseResponse(response);
      if (response.ok && data.success) {
        return { success: true, message: data.message };
      }
      return { success: false, message: data.message || 'Failed to delete customer' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network error' };
    }
  }
};
