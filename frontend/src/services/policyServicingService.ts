import {
  PremiumReceiptRecord,
  GLJournalEntryRecord,
  PolicySurrenderRecord,
  PolicyMaturityRecord,
  PolicyLoanRecord,
  PolicyLoanRepaymentRecord,
  AutoLapseScanResult,
  ReinstatementCalculationResult,
  SurrenderValuationResult,
  LoanEligibilityResult,
  PayMode,
  PayrollCodeSummary,
  PayrollDuePolicyRow,
  PayrollBulkRowInput,
  PayrollBulkValidationRow,
  PayrollBulkBatchRecord,
  PayrollBulkItemRecord,
  ManualLapsePreviewResult,
  PolicyLapseRecord,
  MaturityPreviewResult,
  PaidUpCalculationResult,
  PolicyPaidUpRecord
} from '../types/policyServicing';

const API_BASE_URL = '/api/policy-servicing';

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

export const policyServicingService = {
  // 1. Premium Collections
  async recordFirstPremium(payload: {
    propNo: string;
    payMode: PayMode;
    scheduledDate?: string;
    paidDate?: string;
    transactionRef?: string;
    remarks?: string;
  }): Promise<{ success: boolean; message: string; data: { receipt: PremiumReceiptRecord; voucherNo: string } }> {
    const res = await fetch(`${API_BASE_URL}/collections/first-premium`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to record First Premium Receipt');
    return data;
  },

  async recordRenewalPremium(payload: {
    polNo: string;
    payMode: PayMode;
    scheduledDate?: string;
    paidDate?: string;
    transactionRef?: string;
    remarks?: string;
  }): Promise<{ success: boolean; message: string; data: { receipt: PremiumReceiptRecord; voucherNo: string; autoCommission?: any } }> {
    const res = await fetch(`${API_BASE_URL}/collections/renewal-premium`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to record Renewal Premium Receipt');
    return data;
  },

  async getPolicyPremiumSchedule(polNo: string): Promise<{
    policy: {
      polNo: string;
      propNo: string;
      insuredName: string;
      prodCode: string;
      prodName: string;
      inceptionDate: string;
      maturityDate: string | null;
      payFreq: string;
      policyTerm: number;
      premPayTerm: number;
      installmentPrem: number;
      totalInstallments: number;
      paidCount: number;
      unpaidCount: number;
      totalPaidAmount: number;
      totalRemainingAmount: number;
      nextDueDate: string | null;
      status: string;
    };
    dues: Array<{
      installmentNo: number;
      totalInstallments: number;
      dueType: 'FPR' | 'RPR';
      scheduledDate: string;
      paidDate: string | null;
      amount: number;
      status: 'PAID' | 'NEXT_DUE' | 'OVERDUE' | 'UNPAID';
      receiptNo: string | null;
      payMode: string | null;
      glVoucherNo: string | null;
      canCollect: boolean;
    }>;
  }> {
    const res = await fetch(`${API_BASE_URL}/collections/schedule/${encodeURIComponent(polNo.trim())}`, {
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load policy premium schedule');
    return data.data;
  },

  async getReceipts(search?: string, polNo?: string, propNo?: string): Promise<PremiumReceiptRecord[]> {
    const params = new URLSearchParams();
    if (search && search.trim()) params.append('search', search.trim());
    if (polNo && polNo.trim()) params.append('polNo', polNo.trim());
    if (propNo && propNo.trim()) params.append('propNo', propNo.trim());
    const qStr = params.toString() ? `?${params.toString()}` : '';

    const res = await fetch(`${API_BASE_URL}/receipts${qStr}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch receipts');
    return data.data || [];
  },

  async getReceiptByNo(receiptNo: string): Promise<PremiumReceiptRecord> {
    const res = await fetch(`${API_BASE_URL}/receipts/${encodeURIComponent(receiptNo)}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch receipt');
    return data.data;
  },

  async reverseReceipt(
    receiptNo: string,
    reason: string
  ): Promise<{
    success: boolean;
    message: string;
    data: {
      receipt: PremiumReceiptRecord;
      reversalVoucherNo: string;
      reversedAmount: number;
      contraEntriesCount: number;
    };
  }> {
    const res = await fetch(`${API_BASE_URL}/receipts/${encodeURIComponent(receiptNo)}/reverse`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ reason })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to reverse receipt');
    return data;
  },

  // 2. Auto-Lapse & Reinstatement
  async runAutoLapseScan(): Promise<AutoLapseScanResult> {
    const res = await fetch(`${API_BASE_URL}/lapse/scan`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to execute auto-lapse scan');
    return data.data;
  },

  async calculateReinstatement(polNo: string): Promise<ReinstatementCalculationResult> {
    const res = await fetch(`${API_BASE_URL}/reinstatement/calculate/${encodeURIComponent(polNo)}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to calculate reinstatement');
    return data.data;
  },

  async reinstatePolicy(polNo: string, payMode: PayMode, transactionRef?: string): Promise<{ receipt: PremiumReceiptRecord; voucherNo: string }> {
    const res = await fetch(`${API_BASE_URL}/reinstatement/process/${encodeURIComponent(polNo)}`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ payMode, transactionRef })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to reinstate policy');
    return data.data;
  },

  // 3. Surrenders
  async checkSurrenderEligibility(polNo: string, overrideMinYears: boolean = false): Promise<SurrenderValuationResult> {
    const q = overrideMinYears ? '?overrideMinYears=true' : '';
    const res = await fetch(`${API_BASE_URL}/surrender/eligibility/${encodeURIComponent(polNo)}${q}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to calculate surrender valuation');
    return data.data;
  },

  async createSurrenderRequest(polNo: string, overrideMinYears: boolean = false): Promise<PolicySurrenderRecord> {
    const res = await fetch(`${API_BASE_URL}/surrender/request`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ polNo, overrideMinYears })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to create surrender request');
    return data.data;
  },

  async approveSurrender(surrenderNo: string, remarks?: string): Promise<{ surrender: PolicySurrenderRecord; voucherNo: string }> {
    const res = await fetch(`${API_BASE_URL}/surrender/${encodeURIComponent(surrenderNo)}/approve`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ remarks })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to approve surrender');
    return data.data;
  },

  async getSurrenders(status?: string, search?: string): Promise<PolicySurrenderRecord[]> {
    const params = new URLSearchParams();
    if (status && status !== 'ALL') params.append('status', status);
    if (search && search.trim()) params.append('search', search.trim());
    const qStr = params.toString() ? `?${params.toString()}` : '';

    const res = await fetch(`${API_BASE_URL}/surrenders${qStr}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch surrenders');
    return data.data || [];
  },

  // 4. Maturities
  async checkMaturityDue(): Promise<any[]> {
    const res = await fetch(`${API_BASE_URL}/maturity/due`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to check maturity due');
    return data.data || [];
  },

  async processMaturitySettlement(
    polNo: string,
    remarks?: string,
    options?: { maturityDate?: string; vestedBonus?: number; terminalBonus?: number }
  ): Promise<{ maturity: PolicyMaturityRecord; voucherNo: string }> {
    const res = await fetch(`${API_BASE_URL}/maturity/settle`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ polNo, remarks, ...options })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to process maturity settlement');
    return data.data;
  },

  async getMaturities(status?: string, search?: string): Promise<PolicyMaturityRecord[]> {
    const params = new URLSearchParams();
    if (status && status !== 'ALL') params.append('status', status);
    if (search && search.trim()) params.append('search', search.trim());
    const qStr = params.toString() ? `?${params.toString()}` : '';

    const res = await fetch(`${API_BASE_URL}/maturities${qStr}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch maturities');
    return data.data || [];
  },

  // 5. Policy Loans
  async checkLoanEligibility(polNo: string, overrideMinYears: boolean = false): Promise<LoanEligibilityResult> {
    const q = overrideMinYears ? '?overrideMinYears=true' : '';
    const res = await fetch(`${API_BASE_URL}/loans/eligibility/${encodeURIComponent(polNo)}${q}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to check loan eligibility');
    return data.data;
  },

  async disburseLoan(
    polNo: string,
    loanAmount: number,
    remarks?: string,
    overrideMinYears: boolean = false
  ): Promise<{ loan: PolicyLoanRecord; voucherNo: string }> {
    const res = await fetch(`${API_BASE_URL}/loans/disburse`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ polNo, loanAmount, remarks, overrideMinYears })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to disburse policy loan');
    return data.data;
  },

  async repayLoan(loanNo: string, payload: { principalPaid: number; interestPaid: number; payMode: PayMode; transactionRef?: string }): Promise<{ repayment: PolicyLoanRepaymentRecord; loan: PolicyLoanRecord; voucherNo: string }> {
    const res = await fetch(`${API_BASE_URL}/loans/${encodeURIComponent(loanNo)}/repay`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to process loan repayment');
    return data.data;
  },

  async getLoans(status?: string, search?: string): Promise<PolicyLoanRecord[]> {
    const params = new URLSearchParams();
    if (status && status !== 'ALL') params.append('status', status);
    if (search && search.trim()) params.append('search', search.trim());
    const qStr = params.toString() ? `?${params.toString()}` : '';

    const res = await fetch(`${API_BASE_URL}/loans${qStr}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch loans');
    return data.data || [];
  },

  // 6. Accounting Entries
  async getJournalEntries(voucherNo?: string, sourceRefNo?: string, txnSource?: string): Promise<GLJournalEntryRecord[]> {
    const params = new URLSearchParams();
    if (voucherNo && voucherNo.trim()) params.append('voucherNo', voucherNo.trim());
    if (sourceRefNo && sourceRefNo.trim()) params.append('sourceRefNo', sourceRefNo.trim());
    if (txnSource && txnSource !== 'ALL') params.append('txnSource', txnSource);
    const qStr = params.toString() ? `?${params.toString()}` : '';

    const res = await fetch(`${API_BASE_URL}/journal-entries${qStr}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch journal entries');
    return data.data || [];
  },

  // 7. Payroll Bulk Premium Collection (IL Module - Upload & Download)
  async getPayrollCodes(): Promise<PayrollCodeSummary[]> {
    const res = await fetch(`${API_BASE_URL}/payroll/codes`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch payroll codes');
    return data.data || [];
  },

  async getPayrollDuePolicies(payrollCode?: string, asOfDate?: string): Promise<{
    payrollCode: string;
    asOfDate: string;
    summary: {
      totalEmployees: number;
      dueCount: number;
      overdueCount: number;
      alreadyPaidCount: number;
      totalDueAmount: number;
      totalSumAssured: number;
    };
    rows: PayrollDuePolicyRow[];
  }> {
    const params = new URLSearchParams();
    if (payrollCode && payrollCode.trim()) params.append('payrollCode', payrollCode.trim());
    if (asOfDate && asOfDate.trim()) params.append('asOfDate', asOfDate.trim());
    const qStr = params.toString() ? `?${params.toString()}` : '';

    const res = await fetch(`${API_BASE_URL}/payroll/due${qStr}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch payroll due policies');
    return data.data;
  },

  async assignPayrollCode(payrollCode: string, polNos: string[]): Promise<{
    success: boolean;
    message: string;
    data: { updatedCount: number; payrollCode: string };
  }> {
    const res = await fetch(`${API_BASE_URL}/payroll/assign`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ payrollCode, polNos })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to assign payroll code');
    return data;
  },

  async downloadPayrollTemplate(payrollCode: string, format: 'xlsx' | 'csv' = 'xlsx', asOfDate?: string): Promise<void> {
    const params = new URLSearchParams();
    params.append('payrollCode', payrollCode || 'ALL');
    params.append('format', format);
    if (asOfDate) params.append('asOfDate', asOfDate);

    const token = localStorage.getItem('kins_auth_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE_URL}/payroll/download?${params.toString()}`, {
      method: 'GET',
      headers,
      credentials: 'include'
    });
    if (!res.ok) {
      let msg = 'Failed to download payroll billing template';
      try {
        const err = await res.json();
        msg = err.message || msg;
      } catch { /* ignore */ }
      throw new Error(msg);
    }

    const blob = await res.blob();
    const disp = res.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="?([^"]+)"?/i);
    const fileName = match ? match[1] : `IL_Payroll_Billing_${payrollCode || 'ALL'}.${format}`;
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  async uploadAndParsePayrollFile(
    file: File,
    options?: { payrollCode?: string; paidDate?: string; payMode?: PayMode }
  ): Promise<{
    fileName: string;
    summary: {
      totalRows: number;
      readyCount: number;
      duplicateCount: number;
      invalidCount: number;
      totalReadyAmount: number;
    };
    rows: PayrollBulkValidationRow[];
  }> {
    const formData = new FormData();
    formData.append('file', file);
    if (options?.payrollCode && options.payrollCode !== 'ALL') {
      formData.append('payrollCode', options.payrollCode);
    }
    if (options?.paidDate) formData.append('paidDate', options.paidDate);
    if (options?.payMode) formData.append('payMode', options.payMode);

    const token = localStorage.getItem('kins_auth_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE_URL}/payroll/upload/parse`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to parse payroll deduction file');
    return {
      fileName: data.fileName || file.name,
      summary: data.data.summary,
      rows: data.data.rows
    };
  },

  async collectBulkPayroll(payload: {
    payrollCode: string;
    payMode?: PayMode;
    paymentRef?: string;
    paidDate?: string;
    sourceType: 'DIRECT' | 'UPLOAD';
    fileName?: string;
    remarks?: string;
    rows: PayrollBulkRowInput[];
  }): Promise<{
    success: boolean;
    message: string;
    data: { batch: PayrollBulkBatchRecord; items: PayrollBulkItemRecord[] };
  }> {
    const res = await fetch(`${API_BASE_URL}/payroll/collect`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to process bulk payroll collection');
    return data;
  },

  async getPayrollBatches(payrollCode?: string): Promise<PayrollBulkBatchRecord[]> {
    const params = new URLSearchParams();
    if (payrollCode && payrollCode !== 'ALL') params.append('payrollCode', payrollCode);
    const qStr = params.toString() ? `?${params.toString()}` : '';

    const res = await fetch(`${API_BASE_URL}/payroll/batches${qStr}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch payroll batches');
    return data.data || [];
  },

  async getPayrollBatchDetail(batchNo: string): Promise<{
    batch: PayrollBulkBatchRecord;
    items: PayrollBulkItemRecord[];
  }> {
    const res = await fetch(`${API_BASE_URL}/payroll/batches/${encodeURIComponent(batchNo)}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch batch details');
    return data.data;
  },

  async downloadPayrollBatchReport(batchNo: string, format: 'xlsx' | 'csv' = 'xlsx'): Promise<void> {
    const token = localStorage.getItem('kins_auth_token');
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE_URL}/payroll/batches/${encodeURIComponent(batchNo)}/download?format=${format}`, {
      method: 'GET',
      headers,
      credentials: 'include'
    });
    if (!res.ok) {
      throw new Error('Failed to download batch reconciliation report');
    }

    const blob = await res.blob();
    const disp = res.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="?([^"]+)"?/i);
    const fileName = match ? match[1] : `Payroll_Batch_Result_${batchNo}.${format}`;
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  // 8. Manual Lapse, Manual Maturity Preview & Paid-Up Conversion
  async previewManualLapse(polNo: string): Promise<ManualLapsePreviewResult> {
    const res = await fetch(`${API_BASE_URL}/lapse/preview/${encodeURIComponent(polNo)}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to preview manual lapse');
    return data.data;
  },

  async processManualLapse(payload: {
    polNo: string;
    effectiveDate?: string;
    reason?: string;
    remarks?: string;
  }): Promise<{ success: boolean; message: string; data: PolicyLapseRecord }> {
    const res = await fetch(`${API_BASE_URL}/lapse/manual`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to execute manual lapse');
    return data;
  },

  async getLapses(search?: string): Promise<PolicyLapseRecord[]> {
    const qStr = search && search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    const res = await fetch(`${API_BASE_URL}/lapses${qStr}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch lapse register');
    return data.data || [];
  },

  async previewManualMaturity(polNo: string): Promise<MaturityPreviewResult> {
    const res = await fetch(`${API_BASE_URL}/maturity/preview/${encodeURIComponent(polNo)}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to preview maturity calculation');
    return data.data;
  },

  async calculatePaidUp(polNo: string, overrideMinYears: boolean = false): Promise<PaidUpCalculationResult> {
    const q = overrideMinYears ? '?overrideMinYears=true' : '';
    const res = await fetch(`${API_BASE_URL}/paidup/calculate/${encodeURIComponent(polNo)}${q}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to calculate Paid-Up valuation');
    return data.data;
  },

  async processPaidUpConversion(payload: {
    polNo: string;
    effectiveDate?: string;
    reason?: string;
    remarks?: string;
    overrideMinYears?: boolean;
  }): Promise<{ success: boolean; message: string; data: { paidUp: PolicyPaidUpRecord; voucherNo: string } }> {
    const res = await fetch(`${API_BASE_URL}/paidup/process`, {
      method: 'POST',
      headers: getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to convert policy to Paid-Up');
    return data;
  },

  async getPaidUps(search?: string): Promise<PolicyPaidUpRecord[]> {
    const qStr = search && search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    const res = await fetch(`${API_BASE_URL}/paidups${qStr}`, {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to fetch Paid-Up register');
    return data.data || [];
  }
};
