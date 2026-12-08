import React, { useState, useEffect, useMemo, useRef } from 'react';
import { getCurrencyCode } from '../utils/currency';
import {
  Building2,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  FileSpreadsheet,
  Users,
  DollarSign,
  Calendar,
  Search,
  History,
  Eye,
  Plus,
  X,
  Check,
  FileText,
  Receipt
} from 'lucide-react';
import { policyServicingService } from '../services/policyServicingService';
import { policyService } from '../services/policyService';
import {
  PayMode,
  PayrollCodeSummary,
  PayrollDuePolicyRow,
  PayrollBulkValidationRow,
  PayrollBulkBatchRecord,
  PayrollBulkItemRecord
} from '../types/policyServicing';
import { PolicyInfoRecord } from '../types/policy';

interface BulkPayrollCollectionPanelProps {
  onCollectionComplete?: () => void;
}

export const BulkPayrollCollectionPanel: React.FC<BulkPayrollCollectionPanelProps> = ({
  onCollectionComplete
}) => {
  // Active sub-tab: 'roster' | 'upload' | 'history'
  const [activeSubTab, setActiveSubTab] = useState<'roster' | 'upload' | 'history'>('roster');

  // Payroll codes & filters
  const [payrollCodes, setPayrollCodes] = useState<PayrollCodeSummary[]>([]);
  const [selectedPayrollCode, setSelectedPayrollCode] = useState<string>('ALL');
  const [asOfDate, setAsOfDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [rowSearch, setRowSearch] = useState<string>('');

  // Roster data
  const [dueSummary, setDueSummary] = useState({
    totalEmployees: 0,
    dueCount: 0,
    overdueCount: 0,
    alreadyPaidCount: 0,
    totalDueAmount: 0,
    totalSumAssured: 0
  });
  const [dueRows, setDueRows] = useState<PayrollDuePolicyRow[]>([]);
  const [selectedPolNos, setSelectedPolNos] = useState<Set<string>>(new Set());

  // Direct collection form
  const [paidDate, setPaidDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [payMode, setPayMode] = useState<PayMode>('PAYROLL');
  const [paymentRef, setPaymentRef] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');

  // Upload & validation states
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [validationSummary, setValidationSummary] = useState<{
    totalRows: number;
    readyCount: number;
    duplicateCount: number;
    invalidCount: number;
    totalReadyAmount: number;
  } | null>(null);
  const [validationRows, setValidationRows] = useState<PayrollBulkValidationRow[]>([]);
  const [isParsingUpload, setIsParsingUpload] = useState<boolean>(false);

  // Batch execution result & history
  const [lastBatchResult, setLastBatchResult] = useState<{
    batch: PayrollBulkBatchRecord;
    items: PayrollBulkItemRecord[];
  } | null>(null);
  const [batches, setBatches] = useState<PayrollBulkBatchRecord[]>([]);
  const [viewingBatch, setViewingBatch] = useState<{
    batch: PayrollBulkBatchRecord;
    items: PayrollBulkItemRecord[];
  } | null>(null);

  // Assign Payroll Code Modal (for tagging existing IL policies)
  const [isAssignModalOpen, setIsAssignModalOpen] = useState<boolean>(false);
  const [allPolicies, setAllPolicies] = useState<PolicyInfoRecord[]>([]);
  const [assignCodeInput, setAssignCodeInput] = useState<string>('');
  const [assignSelectedPols, setAssignSelectedPols] = useState<Set<string>>(new Set());
  const [assignSearch, setAssignSearch] = useState<string>('');
  const [isAssigning, setIsAssigning] = useState<boolean>(false);

  // Global loading & alerts
  const [loading, setLoading] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadAll = async (codeOverride?: string) => {
    setLoading(true);
    setError(null);
    try {
      const targetCode = codeOverride !== undefined ? codeOverride : selectedPayrollCode;
      const [codesRes, dueRes, batchesRes] = await Promise.all([
        policyServicingService.getPayrollCodes(),
        policyServicingService.getPayrollDuePolicies(targetCode, asOfDate),
        policyServicingService.getPayrollBatches(targetCode)
      ]);
      setPayrollCodes(codesRes);
      setDueSummary(dueRes.summary);
      setDueRows(dueRes.rows);
      setBatches(batchesRes);
      // Pre-select all collectible due rows
      const collectible = dueRes.rows.filter(r => !r.ALREADY_PAID_FOR_DUE).map(r => r.POL_NO);
      setSelectedPolNos(new Set(collectible));
    } catch (err: any) {
      setError(err.message || 'Failed to load payroll bulk collection data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [selectedPayrollCode, asOfDate]);

  // Filtered due rows
  const filteredDueRows = useMemo(() => {
    if (!rowSearch.trim()) return dueRows;
    const q = rowSearch.trim().toLowerCase();
    return dueRows.filter(
      r =>
        r.POL_NO.toLowerCase().includes(q) ||
        r.INSURED_NAME.toLowerCase().includes(q) ||
        r.PAYROLL_CODE.toLowerCase().includes(q) ||
        (r.ID_NO || '').toLowerCase().includes(q) ||
        r.PROD_NAME.toLowerCase().includes(q)
    );
  }, [dueRows, rowSearch]);

  const collectibleFilteredRows = useMemo(
    () => filteredDueRows.filter(r => !r.ALREADY_PAID_FOR_DUE),
    [filteredDueRows]
  );

  const selectedDueRows = useMemo(
    () => dueRows.filter(r => !r.ALREADY_PAID_FOR_DUE && selectedPolNos.has(r.POL_NO)),
    [dueRows, selectedPolNos]
  );

  const selectedTotalAmount = useMemo(
    () => Math.round(selectedDueRows.reduce((acc, r) => acc + r.INSTALLMENT_PREM, 0) * 100) / 100,
    [selectedDueRows]
  );

  const toggleSelectPol = (polNo: string) => {
    setSelectedPolNos(prev => {
      const next = new Set(prev);
      if (next.has(polNo)) next.delete(polNo);
      else next.add(polNo);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (collectibleFilteredRows.length === 0) return;
    const allSelected = collectibleFilteredRows.every(r => selectedPolNos.has(r.POL_NO));
    if (allSelected) {
      setSelectedPolNos(prev => {
        const next = new Set(prev);
        collectibleFilteredRows.forEach(r => next.delete(r.POL_NO));
        return next;
      });
    } else {
      setSelectedPolNos(prev => {
        const next = new Set(prev);
        collectibleFilteredRows.forEach(r => next.add(r.POL_NO));
        return next;
      });
    }
  };

  // Download Excel / CSV billing file
  const handleDownloadBilling = async (format: 'xlsx' | 'csv') => {
    setIsDownloading(true);
    setError(null);
    try {
      await policyServicingService.downloadPayrollTemplate(selectedPayrollCode, format, asOfDate);
      setSuccessMsg(
        `Downloaded Payroll Billing file ({getCurrencyCode()} {format.toUpperCase()}) for ${
          selectedPayrollCode === 'ALL' ? 'All Payroll Codes' : selectedPayrollCode
        }.`
      );
    } catch (err: any) {
      setError(err.message || 'Download failed');
    } finally {
      setIsDownloading(false);
    }
  };

  // Direct bulk collection for selected roster rows
  const handleDirectBulkCollect = async () => {
    if (selectedDueRows.length === 0) {
      setError('Please select at least one due employee policy to collect.');
      return;
    }
    setIsProcessing(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const targetCode =
        selectedPayrollCode !== 'ALL'
          ? selectedPayrollCode
          : selectedDueRows[0]?.PAYROLL_CODE || 'MULTI';
      const res = await policyServicingService.collectBulkPayroll({
        payrollCode: targetCode,
        payMode,
        paymentRef: paymentRef.trim() || `${targetCode}-{getCurrencyCode()} {paidDate.replace(/-/g, '')}`,
        paidDate,
        sourceType: 'DIRECT',
        remarks: remarks.trim() || `Direct Bulk Payroll Collection for ${targetCode}`,
        rows: selectedDueRows.map((r, idx) => ({
          rowNo: idx + 1,
          payrollCode: r.PAYROLL_CODE,
          polNo: r.POL_NO,
          insuredName: r.INSURED_NAME,
          dueDate: r.NEXT_DUE_DATE,
          paidDate,
          paidAmount: r.INSTALLMENT_PREM,
          payMode,
          transactionRef: paymentRef.trim() || `${r.PAYROLL_CODE}-{getCurrencyCode()} {paidDate.replace(/-/g, '')}`,
          remarks: remarks.trim() || `Bulk Payroll Collection ({getCurrencyCode()} {r.PAYROLL_CODE})`
        }))
      });
      setLastBatchResult(res.data);
      setSuccessMsg(res.message);
      await loadAll();
      if (onCollectionComplete) onCollectionComplete();
    } catch (err: any) {
      setError(err.message || 'Bulk payroll collection failed');
    } finally {
      setIsProcessing(false);
    }
  };

  // Upload & Parse Excel / CSV File
  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsingUpload(true);
    setError(null);
    setSuccessMsg(null);
    setLastBatchResult(null);
    try {
      const parsed = await policyServicingService.uploadAndParsePayrollFile(file, {
        payrollCode: selectedPayrollCode,
        paidDate,
        payMode
      });
      setUploadedFileName(parsed.fileName);
      setValidationSummary(parsed.summary);
      setValidationRows(parsed.rows);
      setSuccessMsg(
        `Parsed "${parsed.fileName}": ${parsed.summary.readyCount} row(s) ready for collection, ${parsed.summary.duplicateCount} duplicate(s), ${parsed.summary.invalidCount} invalid row(s).`
      );
    } catch (err: any) {
      setError(err.message || 'Failed to parse uploaded file');
      setValidationRows([]);
      setValidationSummary(null);
    } finally {
      setIsParsingUpload(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Post Validated Uploaded File
  const handlePostUploadedBatch = async () => {
    const readyRows = validationRows.filter(r => r.valid);
    if (readyRows.length === 0) {
      setError('There are no validated READY rows to post. Please correct the file and re-upload.');
      return;
    }
    setIsProcessing(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const targetCode =
        selectedPayrollCode !== 'ALL'
          ? selectedPayrollCode
          : readyRows[0]?.payrollCode || 'UPLOAD';
      const res = await policyServicingService.collectBulkPayroll({
        payrollCode: targetCode,
        payMode,
        paymentRef: paymentRef.trim() || `${targetCode}-UPL-{getCurrencyCode()} {paidDate.replace(/-/g, '')}`,
        paidDate,
        sourceType: 'UPLOAD',
        fileName: uploadedFileName || 'payroll_upload.xlsx',
        remarks: remarks.trim() || `Uploaded Payroll File: ${uploadedFileName}`,
        rows: readyRows.map(r => ({
          rowNo: r.rowNo,
          payrollCode: r.payrollCode,
          polNo: r.polNo,
          insuredName: r.insuredName,
          dueDate: r.dueDate,
          paidDate: r.paidDate || paidDate,
          paidAmount: r.paidAmount,
          payMode: r.payMode || payMode,
          transactionRef: r.transactionRef || paymentRef.trim() || `${r.payrollCode}-{getCurrencyCode()} {paidDate.replace(/-/g, '')}`,
          remarks: r.remarks
        }))
      });
      setLastBatchResult(res.data);
      setSuccessMsg(res.message);
      setValidationRows([]);
      setValidationSummary(null);
      setUploadedFileName('');
      await loadAll();
      if (onCollectionComplete) onCollectionComplete();
    } catch (err: any) {
      setError(err.message || 'Failed to post uploaded payroll batch');
    } finally {
      setIsProcessing(false);
    }
  };

  // Open Assign Payroll Modal
  const handleOpenAssignModal = async () => {
    setIsAssignModalOpen(true);
    setAssignCodeInput(selectedPayrollCode !== 'ALL' ? selectedPayrollCode : '');
    setAssignSelectedPols(new Set());
    setAssignSearch('');
    try {
      const res = await policyService.getPolicies();
      if (res.success && res.policies) {
        setAllPolicies(
          res.policies.filter(p => ['IN_FORCE', 'APPROVED', 'LAPSED'].includes(p.POL_STATUS))
        );
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load policies for assignment');
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignCodeInput.trim()) {
      setError('Enter a Payroll Code to assign (e.g. PAY-CORP-001).');
      return;
    }
    if (assignSelectedPols.size === 0) {
      setError('Select at least one policy to enroll under this Payroll Code.');
      return;
    }
    setIsAssigning(true);
    setError(null);
    try {
      const code = assignCodeInput.trim().toUpperCase();
      const res = await policyServicingService.assignPayrollCode(code, Array.from(assignSelectedPols));
      setSuccessMsg(res.message);
      setIsAssignModalOpen(false);
      setSelectedPayrollCode(code);
      await loadAll(code);
    } catch (err: any) {
      setError(err.message || 'Failed to assign payroll code');
    } finally {
      setIsAssigning(false);
    }
  };

  const handleViewBatch = async (batchNo: string) => {
    try {
      const detail = await policyServicingService.getPayrollBatchDetail(batchNo);
      setViewingBatch(detail);
    } catch (err: any) {
      setError(err.message || 'Failed to load batch details');
    }
  };

  const handleDownloadBatchReport = async (batchNo: string, format: 'xlsx' | 'csv') => {
    try {
      await policyServicingService.downloadPayrollBatchReport(batchNo, format);
    } catch (err: any) {
      setError(err.message || 'Failed to download batch report');
    }
  };

  const filteredAssignPolicies = useMemo(() => {
    if (!assignSearch.trim()) return allPolicies;
    const q = assignSearch.trim().toLowerCase();
    return allPolicies.filter(
      p =>
        p.POL_NO.toLowerCase().includes(q) ||
        (p.PAS_NAME || '').toLowerCase().includes(q) ||
        (p.PAS_PAYROLL_CODE || '').toLowerCase().includes(q) ||
        (p.PROD_NAME || '').toLowerCase().includes(q)
    );
  }, [allPolicies, assignSearch]);

  return (
    <div className="space-y-5">
      {/* Feedback Alerts */}
      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 text-red-800 rounded-xl flex items-start justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span className="font-medium">{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-start justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">{successMsg}</span>
          </div>
          <button type="button" onClick={() => setSuccessMsg(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Payroll Filter & Export Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            {/* Payroll Code Selector */}
            <div className="min-w-[230px]">
              <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                Payroll Code (Employer Group)
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-blue-600 absolute left-3 top-2.5 pointer-events-none" />
                <select
                  value={selectedPayrollCode}
                  onChange={e => setSelectedPayrollCode(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-300 rounded-lg text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                >
                  <option value="ALL">All Payroll Codes ({payrollCodes.length})</option>
                  {payrollCodes.map(c => (
                    <option key={c.PAYROLL_CODE} value={c.PAYROLL_CODE}>
                      {c.PAYROLL_CODE} ({c.IN_FORCE_COUNT} policies &bull; {c.DUE_COUNT} due)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* As-of Date */}
            <div>
              <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
                Billing As-Of Date
              </label>
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="date"
                  value={asOfDate}
                  onChange={e => setAsOfDate(e.target.value)}
                  className="pl-8 pr-3 py-2 bg-gray-50 border border-gray-300 rounded-lg text-xs font-mono text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => loadAll()}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-2 border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 rounded-lg text-xs font-semibold transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {/* Right: Download & Enroll Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOpenAssignModal}
              className="flex items-center gap-1.5 px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold transition-colors"
              title="Enroll or update Payroll Code on existing Individual Life policies"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Enroll Policies to Payroll</span>
            </button>

            <button
              type="button"
              disabled={isDownloading}
              onClick={() => handleDownloadBilling('xlsx')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              disabled={isDownloading}
              onClick={() => handleDownloadBilling('csv')}
              className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 rounded-lg text-xs font-bold transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Download CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white rounded-xl border border-gray-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span className="font-semibold uppercase tracking-wider text-[10px]">Enrolled Employees</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-extrabold text-gray-900 mt-1">{dueSummary.totalEmployees}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">
            {selectedPayrollCode === 'ALL' ? `Across ${payrollCodes.length} payroll group(s)` : `Payroll: ${selectedPayrollCode}`}
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-gray-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span className="font-semibold uppercase tracking-wider text-[10px]">Collectible Due Policies</span>
            <Receipt className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold text-amber-700 mt-1">{dueSummary.dueCount}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">
            {dueSummary.overdueCount} overdue &bull; {dueSummary.alreadyPaidCount} already paid
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-gray-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span className="font-semibold uppercase tracking-wider text-[10px]">Total Due Premium</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 font-mono mt-1">
            {getCurrencyCode()} {dueSummary.totalDueAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-gray-500 mt-0.5">Installments ready for bulk deduction</div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-gray-200 shadow-xs">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span className="font-semibold uppercase tracking-wider text-[10px]">Batch Runs Recorded</span>
            <History className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-extrabold text-indigo-700 mt-1">{batches.length}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">
            Covered SA: {getCurrencyCode()} {dueSummary.totalSumAssured.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Sub-Navigation Pills */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-xl border border-gray-200 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveSubTab('roster')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeSubTab === 'roster'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>1. Payroll Due Roster & Direct Collect ({dueRows.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('upload')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeSubTab === 'upload'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Upload className="w-4 h-4" />
          <span>2. Upload Payroll File (Excel / CSV)</span>
          {validationRows.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-white/20">
              {validationRows.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('history')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeSubTab === 'history'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <History className="w-4 h-4" />
          <span>3. Bulk Batch History & Reconciliation ({batches.length})</span>
        </button>
      </div>

      {/* ================================================================= */}
      {/* LAST BATCH RESULT BANNER (shown immediately after bulk execution) */}
      {/* ================================================================= */}
      {lastBatchResult && (
        <div className="bg-white rounded-xl border-2 border-emerald-300 shadow-sm overflow-hidden">
          <div className="bg-emerald-50 px-5 py-3.5 border-b border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-emerald-950">
                  Bulk Batch {lastBatchResult.batch.BATCH_NO} Completed ({lastBatchResult.batch.STATUS})
                </h3>
                <p className="text-xs text-emerald-800">
                  Payroll: <strong className="font-mono">{lastBatchResult.batch.PAYROLL_CODE}</strong> &bull; Collected:{' '}
                  <strong>{lastBatchResult.batch.SUCCESS_ROWS}</strong> &bull; Failed:{' '}
                  <strong>{lastBatchResult.batch.FAILED_ROWS}</strong> &bull; Total Amount:{' '}
                  <strong className="font-mono">{getCurrencyCode()} {Number(lastBatchResult.batch.TOTAL_COLLECTED_AMOUNT || 0).toLocaleString()}</strong>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadBatchReport(lastBatchResult.batch.BATCH_NO, 'xlsx')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Result (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => setLastBatchResult(null)}
                className="p-1.5 text-emerald-700 hover:bg-emerald-100 rounded-lg"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 text-gray-600 uppercase font-semibold border-b border-gray-200 sticky top-0">
                <tr>
                  <th className="py-2 px-3">#</th>
                  <th className="py-2 px-3">Policy No</th>
                  <th className="py-2 px-3">Employee</th>
                  <th className="py-2 px-3">Due Date</th>
                  <th className="py-2 px-3 text-right">Collected</th>
                  <th className="py-2 px-3">Receipt No</th>
                  <th className="py-2 px-3">GL Voucher</th>
                  <th className="py-2 px-3">Commission</th>
                  <th className="py-2 px-3">Status / Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {lastBatchResult.items.map(it => (
                  <tr key={it.ITEM_ID} className="hover:bg-gray-50">
                    <td className="py-2 px-3 font-mono text-gray-400">{it.ROW_NO}</td>
                    <td className="py-2 px-3 font-mono font-bold text-gray-900">{it.POL_NO}</td>
                    <td className="py-2 px-3 text-gray-800">{it.INSURED_NAME || '-'}</td>
                    <td className="py-2 px-3 font-mono text-gray-600">{it.DUE_DATE || '-'}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                      {getCurrencyCode()} {Number(it.PAID_AMOUNT || 0).toLocaleString()}
                    </td>
                    <td className="py-2 px-3 font-mono text-blue-700">{it.RECEIPT_NO || '-'}</td>
                    <td className="py-2 px-3 font-mono text-indigo-700">{it.GL_VOUCHER_NO || '-'}</td>
                    <td className="py-2 px-3 font-mono text-purple-700">{it.COMM_NO || '-'}</td>
                    <td className="py-2 px-3">
                      {it.STATUS === 'COLLECTED' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          COLLECTED
                        </span>
                      ) : (
                        <span className="text-red-600 font-medium" title={it.ERROR_MESSAGE || ''}>
                          FAILED: {it.ERROR_MESSAGE}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 1: PAYROLL DUE ROSTER & DIRECT BULK COLLECTION */}
      {/* ================================================================= */}
      {activeSubTab === 'roster' && (
        <div className="space-y-4">
          {/* Direct Collection Controls Bar */}
          <div className="bg-blue-50/70 p-4 rounded-xl border border-blue-200 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-blue-950">
                  Direct Bulk Payroll Deduction Posting
                </h3>
                <p className="text-[11px] text-blue-800">
                  Select employees below and post renewal premiums in bulk (generates individual RPR receipts, GL journals, and auto-commissions).
                </p>
              </div>
              <div className="text-xs font-bold text-blue-900 bg-white px-3 py-1.5 rounded-lg border border-blue-200">
                Selected: <span className="text-blue-700">{selectedDueRows.length}</span> policy(ies) &bull; Total:{' '}
                <span className="font-mono text-emerald-700">{getCurrencyCode()} {selectedTotalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-[10px] font-bold text-blue-900 uppercase mb-1">Paid Date</label>
                <input
                  type="date"
                  value={paidDate}
                  onChange={e => setPaidDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-blue-200 rounded-lg text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-blue-900 uppercase mb-1">Payment Mode</label>
                <select
                  value={payMode}
                  onChange={e => setPayMode(e.target.value as PayMode)}
                  className="w-full px-3 py-2 bg-white border border-blue-200 rounded-lg text-xs font-semibold"
                >
                  <option value="PAYROLL">PAYROLL DEDUCTION</option>
                  <option value="BANK_TRANSFER">BANK TRANSFER</option>
                  <option value="CHEQUE">CHEQUE</option>
                  <option value="CASH">CASH</option>
                  <option value="CARD">CARD</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-blue-900 uppercase mb-1">Employer Remittance Ref</label>
                <input
                  type="text"
                  placeholder="e.g. EFT-DEC-2026"
                  value={paymentRef}
                  onChange={e => setPaymentRef(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-blue-200 rounded-lg text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-blue-900 uppercase mb-1">Batch Remarks</label>
                <input
                  type="text"
                  placeholder="Monthly payroll remittance"
                  value={remarks}
                  onChange={e => setRemarks(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-blue-200 rounded-lg text-xs"
                />
              </div>

              <button
                type="button"
                disabled={isProcessing || selectedDueRows.length === 0}
                onClick={handleDirectBulkCollect}
                className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs transition-all"
              >
                {isProcessing ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>{isProcessing ? 'Posting Batch...' : `Collect Selected ({getCurrencyCode()} {selectedDueRows.length})`}</span>
              </button>
            </div>
          </div>

          {/* Search Bar & Employee Policies Table */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="p-3.5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Filter by Policy No, Employee Name, Payroll Code..."
                  value={rowSearch}
                  onChange={e => setRowSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
                />
              </div>
              <div className="text-xs text-gray-500">
                Showing <strong>{filteredDueRows.length}</strong> employee policy record(s)
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 text-gray-700 uppercase font-semibold border-b border-gray-200">
                  <tr>
                    <th className="py-3 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          collectibleFilteredRows.length > 0 &&
                          collectibleFilteredRows.every(r => selectedPolNos.has(r.POL_NO))
                        }
                        onChange={toggleSelectAll}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                    </th>
                    <th className="py-3 px-3">Payroll Code</th>
                    <th className="py-3 px-3">Policy No</th>
                    <th className="py-3 px-3">Employee Name & ID</th>
                    <th className="py-3 px-3">Product & Mode</th>
                    <th className="py-3 px-3">Next Due Date</th>
                    <th className="py-3 px-3 text-right">Installment Prem</th>
                    <th className="py-3 px-3 text-center">Due Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-gray-500">
                        <RefreshCw className="w-5 h-5 animate-spin text-blue-600 mx-auto mb-2" />
                        <span>Loading payroll enrolled policies...</span>
                      </td>
                    </tr>
                  ) : filteredDueRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-gray-500">
                        <Building2 className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                        <p className="font-semibold text-gray-700">No Individual Life Policies Found for Payroll Collection</p>
                        <p className="text-[11px] text-gray-400 mt-1">
                          Enter a Payroll Code in Proposal Step 2, or click &ldquo;Enroll Policies to Payroll&rdquo; above to assign existing policies to a payroll code.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredDueRows.map(r => {
                      const isChecked = selectedPolNos.has(r.POL_NO);
                      return (
                        <tr
                          key={r.POL_NO}
                          className={`hover:bg-blue-50/30 transition-colors ${
                            r.ALREADY_PAID_FOR_DUE ? 'opacity-60 bg-gray-50/60' : ''
                          }`}
                        >
                          <td className="py-3 px-3 text-center">
                            <input
                              type="checkbox"
                              disabled={r.ALREADY_PAID_FOR_DUE}
                              checked={!r.ALREADY_PAID_FOR_DUE && isChecked}
                              onChange={() => toggleSelectPol(r.POL_NO)}
                              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 disabled:opacity-40"
                            />
                          </td>
                          <td className="py-3 px-3">
                            <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono font-bold text-[11px]">
                              {r.PAYROLL_CODE}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-mono font-bold text-gray-900">{r.POL_NO}</div>
                            <div className="text-[10px] text-gray-400 font-mono">{r.POL_STATUS}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-gray-900">{r.INSURED_NAME}</div>
                            <div className="text-[10px] text-gray-500 font-mono">
                              ID: {r.ID_NO || '-'} {r.MOBILE ? `• ${r.MOBILE}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="text-gray-800 font-medium">{r.PROD_NAME}</div>
                            <div className="text-[10px] text-gray-500">{r.PAY_FREQ}</div>
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-gray-900">
                            {r.NEXT_DUE_DATE}
                            {r.DAYS_OVERDUE > 0 && !r.ALREADY_PAID_FOR_DUE && (
                              <span className="block text-[10px] text-red-600 font-sans">
                                {r.DAYS_OVERDUE} day(s) overdue
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700">
                            {getCurrencyCode()} {Number(r.INSTALLMENT_PREM || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {r.DUE_STATUS === 'PAID' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                PAID
                              </span>
                            )}
                            {r.DUE_STATUS === 'OVERDUE' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800 border border-red-200">
                                OVERDUE
                              </span>
                            )}
                            {r.DUE_STATUS === 'DUE_TODAY' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                DUE TODAY
                              </span>
                            )}
                            {r.DUE_STATUS === 'UPCOMING' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                NEXT DUE
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: UPLOAD EXCEL / CSV PAYROLL DEDUCTION FILE */}
      {/* ================================================================= */}
      {activeSubTab === 'upload' && (
        <div className="space-y-5">
          {/* Upload Dropzone & Template Download */}
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Upload className="w-4 h-4 text-blue-600" />
                  Upload Employer Payroll Deduction File (.xlsx, .xls, .csv)
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Download the pre-filled Payroll Billing Excel/CSV, confirm employee deductions, and upload it here for validation and bulk posting.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadBilling('xlsx')}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Template (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadBilling('csv')}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 rounded-lg text-xs font-bold"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Template (.csv)</span>
                </button>
              </div>
            </div>

            {/* Defaults for Uploaded File */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">
                  Default Paid Date (if blank in file)
                </label>
                <input
                  type="date"
                  value={paidDate}
                  onChange={e => setPaidDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">
                  Default Pay Mode
                </label>
                <select
                  value={payMode}
                  onChange={e => setPayMode(e.target.value as PayMode)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-semibold"
                >
                  <option value="PAYROLL">PAYROLL DEDUCTION</option>
                  <option value="BANK_TRANSFER">BANK TRANSFER</option>
                  <option value="CHEQUE">CHEQUE</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">
                  Employer Batch Reference
                </label>
                <input
                  type="text"
                  placeholder="e.g. PAYROLL-EFT-202612"
                  value={paymentRef}
                  onChange={e => setPaymentRef(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono"
                />
              </div>
            </div>

            {/* File Dropzone */}
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-blue-300 hover:border-blue-500 bg-blue-50/40 hover:bg-blue-50/80 rounded-xl p-8 text-center cursor-pointer transition-all"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileSelected}
                className="hidden"
              />
              {isParsingUpload ? (
                <div className="space-y-2">
                  <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
                  <p className="text-sm font-bold text-blue-900">Parsing & Validating Payroll File...</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <FileSpreadsheet className="w-10 h-10 text-blue-600 mx-auto" />
                  <p className="text-sm font-bold text-gray-900">
                    Click to select Excel (.xlsx / .xls) or CSV (.csv) Payroll File
                  </p>
                  <p className="text-xs text-gray-500">
                    Expected columns: <code className="bg-white px-1.5 py-0.5 rounded border border-gray-200">POL_NO</code>,{' '}
                    <code className="bg-white px-1.5 py-0.5 rounded border border-gray-200">PAYROLL_CODE</code>,{' '}
                    <code className="bg-white px-1.5 py-0.5 rounded border border-gray-200">DUE_DATE</code>,{' '}
                    <code className="bg-white px-1.5 py-0.5 rounded border border-gray-200">PAID_AMOUNT</code>,{' '}
                    <code className="bg-white px-1.5 py-0.5 rounded border border-gray-200">PAID_DATE</code>,{' '}
                    <code className="bg-white px-1.5 py-0.5 rounded border border-gray-200">REFERENCE_NO</code>
                  </p>
                  {uploadedFileName && (
                    <p className="text-xs font-semibold text-blue-700 mt-1">
                      Loaded file: {uploadedFileName}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Pre-Posting Validation Preview Table */}
          {validationSummary && validationRows.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
              <div className="p-4 bg-gray-50 border-b border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-bold text-gray-900">Validation Preview ({uploadedFileName}):</span>
                  <span className="px-2.5 py-1 rounded-full font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Ready: {validationSummary.readyCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-full font-bold bg-amber-100 text-amber-800 border border-amber-200">
                    Duplicates: {validationSummary.duplicateCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-full font-bold bg-red-100 text-red-800 border border-red-200">
                    Invalid: {validationSummary.invalidCount}
                  </span>
                  <span className="font-mono font-bold text-blue-800">
                    Total Ready: {getCurrencyCode()} {validationSummary.totalReadyAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setValidationRows([]);
                      setValidationSummary(null);
                      setUploadedFileName('');
                    }}
                    className="px-3 py-2 border border-gray-300 text-gray-600 hover:bg-gray-100 rounded-lg text-xs font-semibold"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing || validationSummary.readyCount === 0}
                    onClick={handlePostUploadedBatch}
                    className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs"
                  >
                    {isProcessing ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>
                      {isProcessing
                        ? 'Posting Batch...'
                        : `Post ${validationSummary.readyCount} Validated Row(s)`}
                    </span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 text-gray-600 uppercase font-semibold border-b border-gray-200 sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3">Row</th>
                      <th className="py-2.5 px-3">Payroll Code</th>
                      <th className="py-2.5 px-3">Policy No</th>
                      <th className="py-2.5 px-3">Employee</th>
                      <th className="py-2.5 px-3">Due Date</th>
                      <th className="py-2.5 px-3 text-right">Expected</th>
                      <th className="py-2.5 px-3 text-right">Uploaded Amt</th>
                      <th className="py-2.5 px-3">Paid Date</th>
                      <th className="py-2.5 px-3">Validation Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {validationRows.map(vr => (
                      <tr
                        key={`${vr.rowNo}-{getCurrencyCode()} {vr.polNo}`}
                        className={
                          vr.status === 'READY'
                            ? 'bg-emerald-50/20'
                            : vr.status === 'DUPLICATE'
                            ? 'bg-amber-50/30'
                            : 'bg-red-50/30'
                        }
                      >
                        <td className="py-2.5 px-3 font-mono text-gray-500">{vr.rowNo}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-indigo-800">{vr.payrollCode || '-'}</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-gray-900">{vr.polNo || '(blank)'}</td>
                        <td className="py-2.5 px-3 text-gray-800">{vr.insuredName || '-'}</td>
                        <td className="py-2.5 px-3 font-mono text-gray-700">{vr.dueDate || '-'}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-gray-700">
                          {getCurrencyCode()} {Number(vr.expectedAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-gray-900">
                          {getCurrencyCode()} {Number(vr.paidAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-gray-600">{vr.paidDate}</td>
                        <td className="py-2.5 px-3">
                          {vr.status === 'READY' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              <Check className="w-3 h-3" /> READY
                            </span>
                          ) : vr.status === 'DUPLICATE' ? (
                            <div className="text-amber-800">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                                DUPLICATE
                              </span>
                              <span className="block text-[10px] mt-0.5">{vr.reason}</span>
                            </div>
                          ) : (
                            <div className="text-red-700">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800">
                                <XCircle className="w-3 h-3" /> INVALID
                              </span>
                              <span className="block text-[10px] mt-0.5">{vr.reason}</span>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 3: BATCH HISTORY & RECONCILIATION */}
      {/* ================================================================= */}
      {activeSubTab === 'history' && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 text-gray-700 uppercase font-semibold border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Batch No</th>
                  <th className="py-3 px-4">Payroll Code</th>
                  <th className="py-3 px-4">Collection Date</th>
                  <th className="py-3 px-4">Source / File</th>
                  <th className="py-3 px-4 text-center">Rows (OK / Fail)</th>
                  <th className="py-3 px-4 text-right">Collected Amount</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {batches.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-gray-500">
                      <History className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                      <p className="font-semibold text-gray-700">No Payroll Bulk Batches Recorded Yet</p>
                      <p className="text-[11px] text-gray-400 mt-1">
                        Executed direct or uploaded payroll bulk collections will appear here for reconciliation and download.
                      </p>
                    </td>
                  </tr>
                ) : (
                  batches.map(b => (
                    <tr key={b.BATCH_ID} className="hover:bg-blue-50/20">
                      <td className="py-3 px-4 font-mono font-bold text-gray-900">{b.BATCH_NO}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono font-bold text-[11px]">
                          {b.PAYROLL_CODE}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-gray-700">{b.COLLECTION_DATE}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-semibold text-[10px]">
                          {b.SOURCE_TYPE}
                        </span>
                        {b.FILE_NAME && (
                          <div className="text-[10px] text-gray-500 truncate max-w-[180px]" title={b.FILE_NAME}>
                            {b.FILE_NAME}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center font-mono">
                        <span className="text-emerald-700 font-bold">{b.SUCCESS_ROWS}</span>
                        {' / '}
                        <span className={b.FAILED_ROWS > 0 ? 'text-red-600 font-bold' : 'text-gray-400'}>
                          {b.FAILED_ROWS}
                        </span>
                        <span className="text-gray-400"> (of {b.TOTAL_ROWS})</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                        {getCurrencyCode()} {Number(b.TOTAL_COLLECTED_AMOUNT || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            b.STATUS === 'COMPLETED'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : b.STATUS === 'PARTIAL'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-red-50 text-red-800 border-red-200'
                          }`}
                        >
                          {b.STATUS}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleViewBatch(b.BATCH_NO)}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"
                            title="View Line-by-Line Batch Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadBatchReport(b.BATCH_NO, 'xlsx')}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg"
                            title="Download Excel Reconciliation Report"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: VIEW HISTORICAL BATCH DETAILS */}
      {/* ================================================================= */}
      {viewingBatch && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[88vh] flex flex-col overflow-hidden border border-gray-200">
            <div className="bg-gradient-to-r from-blue-900 to-indigo-900 px-5 py-4 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold font-mono">
                  Payroll Batch {viewingBatch.batch.BATCH_NO} &mdash; {viewingBatch.batch.PAYROLL_CODE}
                </h3>
                <p className="text-xs text-blue-100 mt-0.5">
                  Date: {viewingBatch.batch.COLLECTION_DATE} &bull; Mode: {viewingBatch.batch.PAY_MODE} &bull; Ref: {viewingBatch.batch.PAYMENT_REF || '-'} &bull; Collected: {getCurrencyCode()} {Number(viewingBatch.batch.TOTAL_COLLECTED_AMOUNT || 0).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadBatchReport(viewingBatch.batch.BATCH_NO, 'xlsx')}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadBatchReport(viewingBatch.batch.BATCH_NO, 'csv')}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white rounded-lg text-xs font-bold"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingBatch(null)}
                  className="p-1.5 text-white/80 hover:text-white rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="overflow-auto flex-1">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 text-gray-600 uppercase font-semibold border-b border-gray-200 sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Policy No</th>
                    <th className="py-2.5 px-3">Employee Name</th>
                    <th className="py-2.5 px-3">Due Date</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-3">Receipt No</th>
                    <th className="py-2.5 px-3">GL Voucher</th>
                    <th className="py-2.5 px-3">Comm No</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {viewingBatch.items.map(it => (
                    <tr key={it.ITEM_ID} className="hover:bg-gray-50">
                      <td className="py-2.5 px-3 font-mono text-gray-400">{it.ROW_NO}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-gray-900">{it.POL_NO}</td>
                      <td className="py-2.5 px-3 text-gray-800">{it.INSURED_NAME || '-'}</td>
                      <td className="py-2.5 px-3 font-mono text-gray-600">{it.DUE_DATE || '-'}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                        {getCurrencyCode()} {Number(it.PAID_AMOUNT || 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-blue-700">{it.RECEIPT_NO || '-'}</td>
                      <td className="py-2.5 px-3 font-mono text-indigo-700">{it.GL_VOUCHER_NO || '-'}</td>
                      <td className="py-2.5 px-3 font-mono text-purple-700">{it.COMM_NO || '-'}</td>
                      <td className="py-2.5 px-3">
                        {it.STATUS === 'COLLECTED' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            COLLECTED
                          </span>
                        ) : (
                          <span className="text-red-600 text-[11px]">{it.ERROR_MESSAGE || 'FAILED'}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ENROLL / ASSIGN EXISTING POLICIES TO A PAYROLL CODE */}
      {/* ================================================================= */}
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAssignSubmit}
            className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden border border-gray-200"
          >
            <div className="bg-gradient-to-r from-indigo-900 to-blue-900 px-5 py-4 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Enroll Individual Life Policies into Payroll Group</h3>
                <p className="text-xs text-blue-100 mt-0.5">
                  Assign a Payroll Code to existing policies for employer bulk premium deduction
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAssignModalOpen(false)}
                className="p-1 text-white/80 hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                    Payroll Code <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    placeholder="e.g. PAY-CORP-001"
                    value={assignCodeInput}
                    onChange={e => setAssignCodeInput(e.target.value.toUpperCase())}
                    list="existing-payroll-codes-list"
                    className="w-full px-3 py-2 border border-indigo-300 rounded-lg text-sm font-mono font-bold uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <datalist id="existing-payroll-codes-list">
                    {payrollCodes.map(c => (
                      <option key={c.PAYROLL_CODE} value={c.PAYROLL_CODE} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                    Search Policies
                  </label>
                  <input
                    type="text"
                    placeholder="Filter by Policy No or Assured Name..."
                    value={assignSearch}
                    onChange={e => setAssignSearch(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="border border-gray-200 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 text-gray-600 uppercase font-semibold sticky top-0 border-b border-gray-200">
                    <tr>
                      <th className="py-2 px-3 w-10 text-center">Pick</th>
                      <th className="py-2 px-3">Policy No</th>
                      <th className="py-2 px-3">Life Assured</th>
                      <th className="py-2 px-3">Current Payroll</th>
                      <th className="py-2 px-3 text-right">Installment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredAssignPolicies.map(p => {
                      const checked = assignSelectedPols.has(p.POL_NO);
                      return (
                        <tr
                          key={p.POL_NO}
                          onClick={() => {
                            setAssignSelectedPols(prev => {
                              const next = new Set(prev);
                              if (next.has(p.POL_NO)) next.delete(p.POL_NO);
                              else next.add(p.POL_NO);
                              return next;
                            });
                          }}
                          className={`cursor-pointer hover:bg-indigo-50/40 ${checked ? 'bg-indigo-50/60' : ''}`}
                        >
                          <td className="py-2 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {}}
                              className="rounded border-gray-300 text-indigo-600"
                            />
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-gray-900">{p.POL_NO}</td>
                          <td className="py-2 px-3 text-gray-800">{p.PAS_NAME || '-'}</td>
                          <td className="py-2 px-3 font-mono text-indigo-700">{p.PAS_PAYROLL_CODE || '-'}</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-gray-900">
                            {getCurrencyCode()} {Number(p.TOTAL_PAYABLE || 0).toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
              <span className="text-xs text-gray-600">
                Selected: <strong>{assignSelectedPols.size}</strong> policy(ies)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold hover:bg-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAssigning || assignSelectedPols.size === 0 || !assignCodeInput.trim()}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs"
                >
                  {isAssigning ? 'Assigning...' : 'Assign Payroll Code'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
