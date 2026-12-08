import React, { useState, useEffect, useMemo } from 'react';
import { getCurrencyCode } from '../utils/currency';
import {
  HeartPulse,
  ClipboardList,
  Receipt,
  Building2,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  ArrowRight,
  AlertTriangle,
  FileText,
  DollarSign,
  ShieldCheck,
  Clock,
  CreditCard,
  X,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { medicalTestPaymentService } from '../services/medicalTestPaymentService';
import { proposalService } from '../services/proposalService';
import {
  MedicalVendorRecord,
  MedicalUwRequestRecord,
  MedicalVendorInvoiceRecord,
  MedicalTestPaymentSummary,
  MedicalUwStage,
  MedicalUwDecision,
  VendorPaymentStage
} from '../types/medicalTestPayment';
import { ProposalInfoItem } from '../types/proposal';

const PAGE_SIZE = 10;

const UW_STAGE_META: Record<MedicalUwStage, { label: string; step: number; badge: string }> = {
  MEDICAL_REQUESTED: { label: '1. Medical Request', step: 1, badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  TEST_COMPLETED: { label: '2. Test Completed', step: 2, badge: 'bg-blue-100 text-blue-800 border-blue-200' },
  REPORT_RECEIVED: { label: '3. Report Received', step: 3, badge: 'bg-purple-100 text-purple-800 border-purple-200' },
  UW_DECIDED: { label: '4. UW Decision', step: 4, badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
};

const PAY_STAGE_META: Record<VendorPaymentStage, { label: string; step: number; badge: string }> = {
  INVOICE_RECEIVED: { label: '1. Invoice Received', step: 1, badge: 'bg-slate-100 text-slate-800 border-slate-200' },
  VERIFIED: { label: '2. Verified', step: 2, badge: 'bg-blue-100 text-blue-800 border-blue-200' },
  APPROVED: { label: '3. Approved', step: 3, badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  PAYMENT_PROCESSING: { label: '4. Payment Processing', step: 4, badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  PAYMENT_COMPLETED: { label: '5. Payment Completed', step: 5, badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  REJECTED: { label: 'Rejected', step: 0, badge: 'bg-red-100 text-red-700 border-red-200' }
};

const STANDARD_TEST_PRESETS = [
  'MER (Medical Examiner Report), Routine Urine Analysis (RUA)',
  'MER, CBC, Fasting Blood Sugar (FBS), Lipid Profile, Resting ECG, RUA',
  'MER, CBC, FBS, HbA1c, Lipid Profile, LFT, RFT, Resting ECG, TMT (Stress Test), RUA',
  'MER, CBC, FBS, HbA1c, Lipid Profile, LFT, RFT, Resting ECG, TMT, 2D Echo, Chest X-Ray'
];

export const MedicalTestPaymentPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'underwriting' | 'payment' | 'vendors'>('underwriting');
  const [loading, setLoading] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Master & Workflow data
  const [summary, setSummary] = useState<MedicalTestPaymentSummary | null>(null);
  const [vendors, setVendors] = useState<MedicalVendorRecord[]>([]);
  const [proposals, setProposals] = useState<ProposalInfoItem[]>([]);
  const [uwRequests, setUwRequests] = useState<MedicalUwRequestRecord[]>([]);
  const [invoices, setInvoices] = useState<MedicalVendorInvoiceRecord[]>([]);

  // Filters & Pagination
  const [uwStageFilter, setUwStageFilter] = useState<string>('ALL');
  const [uwSearch, setUwSearch] = useState<string>('');
  const [uwPage, setUwPage] = useState<number>(1);

  const [payStageFilter, setPayStageFilter] = useState<string>('ALL');
  const [paySearch, setPaySearch] = useState<string>('');
  const [payPage, setPayPage] = useState<number>(1);

  // Modals — Workflow 1 (Medical Underwriting)
  const [showNewReqModal, setShowNewReqModal] = useState<boolean>(false);
  const [reqPropNo, setReqPropNo] = useState<string>('');
  const [reqAssuredName, setReqAssuredName] = useState<string>('');
  const [reqVendorId, setReqVendorId] = useState<number>(0);
  const [reqTests, setReqTests] = useState<string>(STANDARD_TEST_PRESETS[0]);
  const [reqFee, setReqFee] = useState<number>(25);
  const [reqScheduledDate, setReqScheduledDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [reqRemarks, setReqRemarks] = useState<string>('');

  const [uwActionModal, setUwActionModal] = useState<{
    type: 'complete-test' | 'report-received' | 'decision';
    record: MedicalUwRequestRecord;
  } | null>(null);
  const [examDate, setExamDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [clinicRefNo, setClinicRefNo] = useState<string>('');
  const [reportRefNo, setReportRefNo] = useState<string>('');
  const [reportSummary, setReportSummary] = useState<string>('');
  const [medicalFindings, setMedicalFindings] = useState<string>('');
  const [uwDecision, setUwDecision] = useState<MedicalUwDecision>('STANDARD');
  const [emrLoadingPct, setEmrLoadingPct] = useState<number>(0);
  const [actionRemarks, setActionRemarks] = useState<string>('');

  // Modals — Workflow 2 (Medical Vendor Payment)
  const [showNewInvModal, setShowNewInvModal] = useState<boolean>(false);
  const [invVendorInvoiceNo, setInvVendorInvoiceNo] = useState<string>('');
  const [invDate, setInvDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [invMedReqId, setInvMedReqId] = useState<string>('');
  const [invVendorId, setInvVendorId] = useState<number>(0);
  const [invPropNo, setInvPropNo] = useState<string>('');
  const [invTestsBilled, setInvTestsBilled] = useState<string>('');
  const [invAmount, setInvAmount] = useState<number>(0);
  const [invTaxAmount, setInvTaxAmount] = useState<number>(0);

  const [payActionModal, setPayActionModal] = useState<{
    type: 'verify' | 'approve' | 'process' | 'complete';
    record: MedicalVendorInvoiceRecord;
  } | null>(null);
  const [payApprovedAmt, setPayApprovedAmt] = useState<number>(0);
  const [payMode, setPayMode] = useState<string>('BANK_TRANSFER');
  const [payRefNo, setPayRefNo] = useState<string>('');
  const [payRemarks, setPayRemarks] = useState<string>('');

  // Modal — New Vendor
  const [showNewVendorModal, setShowNewVendorModal] = useState<boolean>(false);
  const [vName, setVName] = useState<string>('');
  const [vLicense, setVLicense] = useState<string>('');
  const [vContact, setVContact] = useState<string>('');
  const [vPhone, setVPhone] = useState<string>('');
  const [vEmail, setVEmail] = useState<string>('');
  const [vCity, setVCity] = useState<string>('Muscat');
  const [vBankName, setVBankName] = useState<string>('');
  const [vIban, setVIban] = useState<string>('');
  const [vFeeMer, setVFeeMer] = useState<number>(25);
  const [vFeeBlood, setVFeeBlood] = useState<number>(45);
  const [vFeeCardiac, setVFeeCardiac] = useState<number>(85);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumData, vndData, reqData, invData, propRes] = await Promise.all([
        medicalTestPaymentService.getSummary(),
        medicalTestPaymentService.getVendors(),
        medicalTestPaymentService.getMedicalRequests(),
        medicalTestPaymentService.getVendorInvoices(),
        proposalService.getProposals().catch(() => ({ proposals: [] as ProposalInfoItem[] }))
      ]);
      setSummary(sumData);
      setVendors(vndData);
      setUwRequests(reqData);
      setInvoices(invData);
      setProposals(propRes.proposals || []);
      if (vndData.length > 0 && reqVendorId === 0) {
        setReqVendorId(vndData[0].VENDOR_ID);
        setInvVendorId(vndData[0].VENDOR_ID);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load Medical Test & Payment data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    setUwPage(1);
  }, [uwStageFilter, uwSearch]);

  useEffect(() => {
    setPayPage(1);
  }, [payStageFilter, paySearch]);

  // Filtered & Paginated Workflow 1 rows
  const filteredUwRequests = useMemo(() => {
    const q = uwSearch.trim().toLowerCase();
    return uwRequests.filter((r) => {
      const matchStage = uwStageFilter === 'ALL' || r.UW_STAGE === uwStageFilter;
      const matchSearch =
        !q ||
        r.REQ_NO.toLowerCase().includes(q) ||
        r.PROP_NO.toLowerCase().includes(q) ||
        r.ASSURED_NAME.toLowerCase().includes(q) ||
        r.VENDOR_NAME.toLowerCase().includes(q);
      return matchStage && matchSearch;
    });
  }, [uwRequests, uwStageFilter, uwSearch]);

  const uwTotalPages = Math.max(1, Math.ceil(filteredUwRequests.length / PAGE_SIZE));
  const paginatedUw = useMemo(() => {
    const start = (uwPage - 1) * PAGE_SIZE;
    return filteredUwRequests.slice(start, start + PAGE_SIZE);
  }, [filteredUwRequests, uwPage]);

  // Filtered & Paginated Workflow 2 rows
  const filteredInvoices = useMemo(() => {
    const q = paySearch.trim().toLowerCase();
    return invoices.filter((i) => {
      const matchStage = payStageFilter === 'ALL' || i.PAYMENT_STAGE === payStageFilter;
      const matchSearch =
        !q ||
        i.INVOICE_REF_NO.toLowerCase().includes(q) ||
        i.VENDOR_INVOICE_NO.toLowerCase().includes(q) ||
        i.VENDOR_NAME.toLowerCase().includes(q) ||
        (i.REQ_NO && i.REQ_NO.toLowerCase().includes(q)) ||
        (i.PROP_NO && i.PROP_NO.toLowerCase().includes(q));
      return matchStage && matchSearch;
    });
  }, [invoices, payStageFilter, paySearch]);

  const payTotalPages = Math.max(1, Math.ceil(filteredInvoices.length / PAGE_SIZE));
  const paginatedInvoices = useMemo(() => {
    const start = (payPage - 1) * PAGE_SIZE;
    return filteredInvoices.slice(start, start + PAGE_SIZE);
  }, [filteredInvoices, payPage]);

  // =========================================================================
  // HANDLERS — WORKFLOW 1: MEDICAL UNDERWRITING
  // =========================================================================

  const handleCreateMedicalRequest = async () => {
    setActionLoading(true);
    setError(null);
    try {
      const res = await medicalTestPaymentService.createMedicalRequest({
        propNo: reqPropNo,
        assuredName: reqAssuredName || undefined,
        vendorId: reqVendorId,
        requiredTests: reqTests,
        estimatedFee: reqFee,
        scheduledDate: reqScheduledDate,
        remarks: reqRemarks
      });
      setSuccessMsg(res.message);
      setShowNewReqModal(false);
      setReqPropNo('');
      setReqAssuredName('');
      setReqRemarks('');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to create medical request');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitUwAction = async () => {
    if (!uwActionModal) return;
    setActionLoading(true);
    setError(null);
    try {
      const { type, record } = uwActionModal;
      let res: { message: string };
      if (type === 'complete-test') {
        res = await medicalTestPaymentService.markTestCompleted(record.REQ_NO, {
          examDate,
          clinicRefNo,
          remarks: actionRemarks
        });
      } else if (type === 'report-received') {
        res = await medicalTestPaymentService.recordReportReceived(record.REQ_NO, {
          reportRefNo,
          reportSummary,
          medicalFindings
        });
      } else {
        res = await medicalTestPaymentService.recordUnderwritingDecision(record.REQ_NO, {
          uwDecision,
          emrLoadingPct: uwDecision === 'LOADED' ? emrLoadingPct : 0,
          uwDecisionRemarks: actionRemarks
        });
      }
      setSuccessMsg(res.message);
      setUwActionModal(null);
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to advance underwriting workflow');
    } finally {
      setActionLoading(false);
    }
  };

  // =========================================================================
  // HANDLERS — WORKFLOW 2: MEDICAL VENDOR PAYMENT
  // =========================================================================

  const handleLinkMedRequestChange = (medReqIdStr: string) => {
    setInvMedReqId(medReqIdStr);
    const found = uwRequests.find((r) => String(r.MED_REQ_ID) === medReqIdStr);
    if (found) {
      setInvVendorId(found.VENDOR_ID);
      setInvPropNo(found.PROP_NO);
      setInvTestsBilled(found.REQUIRED_TESTS);
      setInvAmount(Number(found.ESTIMATED_FEE || 0));
    }
  };

  const handleCreateVendorInvoice = async () => {
    setActionLoading(true);
    setError(null);
    try {
      const res = await medicalTestPaymentService.createVendorInvoice({
        vendorInvoiceNo: invVendorInvoiceNo,
        invoiceDate: invDate,
        medReqId: invMedReqId ? Number(invMedReqId) : undefined,
        vendorId: invVendorId,
        propNo: invPropNo || undefined,
        testsBilled: invTestsBilled,
        invoiceAmount: invAmount,
        taxAmount: invTaxAmount
      });
      setSuccessMsg(res.message);
      setShowNewInvModal(false);
      setInvVendorInvoiceNo('');
      setInvMedReqId('');
      setInvPropNo('');
      setInvTestsBilled('');
      setInvAmount(0);
      setInvTaxAmount(0);
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to log vendor invoice');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitPayAction = async (rejectFlag: boolean = false) => {
    if (!payActionModal) return;
    setActionLoading(true);
    setError(null);
    try {
      const { type, record } = payActionModal;
      let res: { message: string };
      if (type === 'verify') {
        res = await medicalTestPaymentService.verifyVendorInvoice(record.INVOICE_REF_NO, {
          action: rejectFlag ? 'REJECT' : 'VERIFY',
          verificationRemarks: payRemarks
        });
      } else if (type === 'approve') {
        res = await medicalTestPaymentService.approveVendorInvoice(record.INVOICE_REF_NO, {
          action: rejectFlag ? 'REJECT' : 'APPROVE',
          approvedAmount: payApprovedAmt,
          approvalRemarks: payRemarks
        });
      } else if (type === 'process') {
        res = await medicalTestPaymentService.initiateVendorPayment(record.INVOICE_REF_NO, {
          paymentMode: payMode,
          paymentRefNo: payRefNo,
          paymentRemarks: payRemarks
        });
      } else {
        res = await medicalTestPaymentService.completeVendorPayment(record.INVOICE_REF_NO, {
          paymentRefNo: payRefNo,
          paymentRemarks: payRemarks
        });
      }
      setSuccessMsg(res.message);
      setPayActionModal(null);
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to update vendor payment workflow');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateVendor = async () => {
    setActionLoading(true);
    setError(null);
    try {
      const res = await medicalTestPaymentService.createVendor({
        vendorName: vName,
        licenseNo: vLicense,
        contactPerson: vContact,
        phone: vPhone,
        email: vEmail,
        city: vCity,
        bankName: vBankName,
        iban: vIban,
        standardFeeMer: vFeeMer,
        standardFeeBlood: vFeeBlood,
        standardFeeCardiac: vFeeCardiac
      });
      setSuccessMsg(res.message);
      setShowNewVendorModal(false);
      setVName('');
      setVLicense('');
      setVContact('');
      setVPhone('');
      setVEmail('');
      setVBankName('');
      setVIban('');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to register vendor');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-teal-50 text-teal-700 border border-teal-200">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-black text-navy">Medical Test &amp; Vendor Payment</h1>
              <p className="text-xs text-text-secondary">
                Separated dual workflows: independent <strong>Medical Underwriting</strong> pipeline and <strong>Medical Vendor Payment</strong> settlement with automated GL posting.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {activeTab === 'underwriting' && (
            <button
              type="button"
              onClick={() => {
                setShowNewReqModal(true);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy text-white text-xs font-bold hover:bg-slate-800 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>New Medical Request</span>
            </button>
          )}

          {activeTab === 'payment' && (
            <button
              type="button"
              onClick={() => {
                setShowNewInvModal(true);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Log Vendor Invoice</span>
            </button>
          )}

          {activeTab === 'vendors' && (
            <button
              type="button"
              onClick={() => {
                setShowNewVendorModal(true);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy text-white text-xs font-bold hover:bg-slate-800 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Add Medical Vendor</span>
            </button>
          )}
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span className="font-semibold">{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Primary Workflow Switcher Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-1.5 shadow-xs inline-flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('underwriting')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all ${
            activeTab === 'underwriting'
              ? 'bg-navy text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-navy'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          <span>Workflow 1: Medical Underwriting</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${activeTab === 'underwriting' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
            {summary?.underwriting.total ?? uwRequests.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payment')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all ${
            activeTab === 'payment'
              ? 'bg-teal-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-teal-700'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>Workflow 2: Medical Vendor Payment</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${activeTab === 'payment' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
            {summary?.vendorPayment.total ?? invoices.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('vendors')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all ${
            activeTab === 'vendors'
              ? 'bg-slate-800 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-800'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Empaneled Medical Vendors ({vendors.length})</span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: WORKFLOW 1 — MEDICAL UNDERWRITING WORKFLOW                     */}
      {/* Medical Request -> Test Completion -> Report Received -> UW Decision  */}
      {/* ===================================================================== */}
      {activeTab === 'underwriting' && (
        <div className="space-y-5">
          {/* 4-Stage Visual Pipeline Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { key: 'MEDICAL_REQUESTED', label: '1. Medical Request', count: summary?.underwriting.medicalRequested ?? 0, sub: 'Scheduled at clinic', color: 'border-amber-200 bg-amber-50/50 text-amber-800' },
              { key: 'TEST_COMPLETED', label: '2. Test Completion', count: summary?.underwriting.testCompleted ?? 0, sub: 'Awaiting medical report', color: 'border-blue-200 bg-blue-50/50 text-blue-800' },
              { key: 'REPORT_RECEIVED', label: '3. Report Received', count: summary?.underwriting.reportReceived ?? 0, sub: 'Pending UW evaluation', color: 'border-purple-200 bg-purple-50/50 text-purple-800' },
              { key: 'UW_DECIDED', label: '4. Underwriting Decision', count: summary?.underwriting.uwDecided ?? 0, sub: 'Decision finalized', color: 'border-emerald-200 bg-emerald-50/50 text-emerald-800' }
            ].map((stage) => (
              <button
                key={stage.key}
                type="button"
                onClick={() => setUwStageFilter(uwStageFilter === stage.key ? 'ALL' : stage.key)}
                className={`text-left p-4 rounded-xl border transition-all ${
                  uwStageFilter === stage.key
                    ? `${stage.color} ring-2 ring-navy/20 shadow-xs`
                    : 'bg-white border-slate-200/80 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span>{stage.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 opacity-50" />
                </div>
                <div className="mt-1.5 text-2xl font-black text-navy">{stage.count}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{stage.sub}</div>
              </button>
            ))}
          </div>

          {/* Requests Table Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-navy">Medical Underwriting Queue</h2>
                <p className="text-[11px] text-slate-500">
                  Track life assured medical exams independently of vendor invoice settlement.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={uwSearch}
                    onChange={(e) => setUwSearch(e.target.value)}
                    placeholder="Search request, proposal, assured..."
                    className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/20 w-56"
                  />
                </div>
                <select
                  value={uwStageFilter}
                  onChange={(e) => setUwStageFilter(e.target.value)}
                  className="text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
                >
                  <option value="ALL">All Stages</option>
                  <option value="MEDICAL_REQUESTED">1. Medical Request</option>
                  <option value="TEST_COMPLETED">2. Test Completed</option>
                  <option value="REPORT_RECEIVED">3. Report Received</option>
                  <option value="UW_DECIDED">4. UW Decision</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-3">Request No</th>
                    <th className="py-3 px-3">Proposal / Assured</th>
                    <th className="py-3 px-3">Diagnostic Vendor</th>
                    <th className="py-3 px-3">Required Tests</th>
                    <th className="py-3 px-3 text-center">UW Stage</th>
                    <th className="py-3 px-3 text-center">UW Decision</th>
                    <th className="py-3 px-3 text-center">Vendor Billing</th>
                    <th className="py-3 px-3 text-right">Next Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedUw.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        No medical underwriting requests found. Click <strong>New Medical Request</strong> to initiate one.
                      </td>
                    </tr>
                  ) : (
                    paginatedUw.map((r) => {
                      const stageMeta = UW_STAGE_META[r.UW_STAGE];
                      return (
                        <tr key={r.MED_REQ_ID} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3">
                            <div className="font-mono font-bold text-navy">{r.REQ_NO}</div>
                            <div className="text-[10px] text-slate-400">Sched: {r.SCHEDULED_DATE || '—'}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-800">{r.ASSURED_NAME}</div>
                            <div className="font-mono text-[10px] text-teal-700">{r.PROP_NO}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-700">{r.VENDOR_NAME}</div>
                            <div className="text-[10px] text-slate-400">Est. {getCurrencyCode()} {Number(r.ESTIMATED_FEE || 0).toFixed(2)}</div>
                          </td>
                          <td className="py-2.5 px-3 max-w-[220px] truncate text-slate-600" title={r.REQUIRED_TESTS}>
                            {r.REQUIRED_TESTS}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${stageMeta.badge}`}>
                              {stageMeta.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {r.UW_DECISION ? (
                              <div>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                  r.UW_DECISION === 'STANDARD'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : r.UW_DECISION === 'LOADED'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-red-100 text-red-700'
                                }`}>
                                  {r.UW_DECISION}{r.EMR_LOADING_PCT > 0 ? ` (+${r.EMR_LOADING_PCT}%)` : ''}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {r.LINKED_INVOICE_NO ? (
                              <div className="text-[10px]">
                                <div className="font-mono font-bold text-slate-600">{r.LINKED_INVOICE_NO}</div>
                                <span className="text-teal-700 font-semibold">{r.LINKED_PAYMENT_STAGE?.replace(/_/g, ' ')}</span>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-400">Not billed yet</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {r.UW_STAGE === 'MEDICAL_REQUESTED' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setUwActionModal({ type: 'complete-test', record: r });
                                  setExamDate(new Date().toISOString().slice(0, 10));
                                  setClinicRefNo('');
                                  setActionRemarks('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold hover:bg-blue-700"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Mark Test Completed</span>
                              </button>
                            )}
                            {r.UW_STAGE === 'TEST_COMPLETED' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setUwActionModal({ type: 'report-received', record: r });
                                  setReportRefNo('');
                                  setReportSummary('');
                                  setMedicalFindings('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600 text-white text-[11px] font-bold hover:bg-purple-700"
                              >
                                <FileText className="w-3 h-3" />
                                <span>Record Report</span>
                              </button>
                            )}
                            {r.UW_STAGE === 'REPORT_RECEIVED' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setUwActionModal({ type: 'decision', record: r });
                                  setUwDecision('STANDARD');
                                  setEmrLoadingPct(0);
                                  setActionRemarks('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
                              >
                                <ShieldCheck className="w-3 h-3" />
                                <span>UW Decision</span>
                              </button>
                            )}
                            {r.UW_STAGE === 'UW_DECIDED' && (
                              <span className="text-[11px] font-bold text-emerald-700">Completed</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredUwRequests.length > 0 && (
              <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
                <span className="text-slate-600">
                  Showing <strong>{(uwPage - 1) * PAGE_SIZE + 1}</strong> to{' '}
                  <strong>{Math.min(uwPage * PAGE_SIZE, filteredUwRequests.length)}</strong> of{' '}
                  <strong>{filteredUwRequests.length}</strong> requests
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={uwPage <= 1}
                    onClick={() => setUwPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold disabled:opacity-40"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <span className="px-2 font-bold text-navy">
                    Page {uwPage} / {uwTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={uwPage >= uwTotalPages}
                    onClick={() => setUwPage((p) => Math.min(uwTotalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold disabled:opacity-40"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: WORKFLOW 2 — MEDICAL VENDOR PAYMENT WORKFLOW                   */}
      {/* Invoice Received -> Verification -> Approval -> Processing -> Paid    */}
      {/* ===================================================================== */}
      {activeTab === 'payment' && (
        <div className="space-y-5">
          {/* Financial KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Total Vendor Invoices Billed</span>
                <Receipt className="w-4 h-4 text-slate-600" />
              </div>
              <p className="mt-1.5 text-xl font-black text-navy">
                {getCurrencyCode()} {(summary?.vendorPayment.totalBilledAmount ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Total Approved Payable</span>
                <DollarSign className="w-4 h-4 text-indigo-600" />
              </div>
              <p className="mt-1.5 text-xl font-black text-indigo-700">
                {getCurrencyCode()} {(summary?.vendorPayment.totalApprovedAmount ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
            </div>
            <div className="bg-emerald-50/70 rounded-xl border border-emerald-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-800">
                <span>Total Paid &amp; Posted to GL</span>
                <CreditCard className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="mt-1.5 text-xl font-black text-emerald-700">
                {getCurrencyCode()} {(summary?.vendorPayment.totalPaidAmount ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
            </div>
          </div>

          {/* 5-Stage Payment Pipeline Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { key: 'INVOICE_RECEIVED', label: '1. Invoice Received', count: summary?.vendorPayment.invoiceReceived ?? 0, color: 'border-slate-300 bg-slate-50 text-slate-800' },
              { key: 'VERIFIED', label: '2. Verification', count: summary?.vendorPayment.verified ?? 0, color: 'border-blue-200 bg-blue-50/50 text-blue-800' },
              { key: 'APPROVED', label: '3. Approval', count: summary?.vendorPayment.approved ?? 0, color: 'border-indigo-200 bg-indigo-50/50 text-indigo-800' },
              { key: 'PAYMENT_PROCESSING', label: '4. Payment Processing', count: summary?.vendorPayment.paymentProcessing ?? 0, color: 'border-amber-200 bg-amber-50/50 text-amber-800' },
              { key: 'PAYMENT_COMPLETED', label: '5. Payment Completed', count: summary?.vendorPayment.paymentCompleted ?? 0, color: 'border-emerald-200 bg-emerald-50/50 text-emerald-800' }
            ].map((stage) => (
              <button
                key={stage.key}
                type="button"
                onClick={() => setPayStageFilter(payStageFilter === stage.key ? 'ALL' : stage.key)}
                className={`text-left p-3.5 rounded-xl border transition-all ${
                  payStageFilter === stage.key
                    ? `${stage.color} ring-2 ring-teal-500/20 shadow-xs`
                    : 'bg-white border-slate-200/80 hover:border-slate-300'
                }`}
              >
                <div className="text-[11px] font-extrabold">{stage.label}</div>
                <div className="mt-1 text-2xl font-black text-navy">{stage.count}</div>
              </button>
            ))}
          </div>

          {/* Invoices Table Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-navy">Medical Vendor Payment Ledger</h2>
                <p className="text-[11px] text-slate-500">
                  Independent accounts-payable flow from vendor invoice receipt through verification, approval, bank processing, and GL posting.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={paySearch}
                    onChange={(e) => setPaySearch(e.target.value)}
                    placeholder="Search invoice, vendor, req..."
                    className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/20 w-56"
                  />
                </div>
                <select
                  value={payStageFilter}
                  onChange={(e) => setPayStageFilter(e.target.value)}
                  className="text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
                >
                  <option value="ALL">All Stages</option>
                  <option value="INVOICE_RECEIVED">1. Invoice Received</option>
                  <option value="VERIFIED">2. Verified</option>
                  <option value="APPROVED">3. Approved</option>
                  <option value="PAYMENT_PROCESSING">4. Payment Processing</option>
                  <option value="PAYMENT_COMPLETED">5. Payment Completed</option>
                  <option value="REJECTED">Rejected</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-3">Invoice Ref / Vendor Bill</th>
                    <th className="py-3 px-3">Medical Vendor</th>
                    <th className="py-3 px-3">Linked Request / Proposal</th>
                    <th className="py-3 px-3 text-right">Billed ({getCurrencyCode()})</th>
                    <th className="py-3 px-3 text-right">Payable ({getCurrencyCode()})</th>
                    <th className="py-3 px-3 text-center">Payment Stage</th>
                    <th className="py-3 px-3 text-center">GL / Payment Ref</th>
                    <th className="py-3 px-3 text-right">Next Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        No medical vendor invoices logged yet. Click <strong>Log Vendor Invoice</strong> to start payment processing.
                      </td>
                    </tr>
                  ) : (
                    paginatedInvoices.map((inv) => {
                      const stageMeta = PAY_STAGE_META[inv.PAYMENT_STAGE];
                      return (
                        <tr key={inv.MED_INV_ID} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3">
                            <div className="font-mono font-bold text-navy">{inv.INVOICE_REF_NO}</div>
                            <div className="text-[10px] text-slate-500">Bill: {inv.VENDOR_INVOICE_NO} ({inv.INVOICE_DATE})</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-800">{inv.VENDOR_NAME}</div>
                            <div className="text-[10px] text-slate-400">{inv.BANK_NAME || '—'}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-mono text-[11px] font-semibold text-teal-700">{inv.REQ_NO || 'Standalone'}</div>
                            <div className="text-[10px] text-slate-500">{inv.PROP_NO || '—'}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-700">
                            {(Number(inv.INVOICE_AMOUNT) + Number(inv.TAX_AMOUNT || 0)).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-black text-teal-700">
                            {Number(inv.TOTAL_PAYABLE).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${stageMeta.badge}`}>
                              {stageMeta.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-[10px]">
                            {inv.GL_VOUCHER_NO ? (
                              <span className="font-bold text-emerald-700">{inv.GL_VOUCHER_NO}</span>
                            ) : inv.PAYMENT_REF_NO ? (
                              <span className="text-amber-700">{inv.PAYMENT_REF_NO}</span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {inv.PAYMENT_STAGE === 'INVOICE_RECEIVED' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayActionModal({ type: 'verify', record: inv });
                                  setPayRemarks('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold hover:bg-blue-700"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Verify</span>
                              </button>
                            )}
                            {inv.PAYMENT_STAGE === 'VERIFIED' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayActionModal({ type: 'approve', record: inv });
                                  setPayApprovedAmt(Number(inv.INVOICE_AMOUNT));
                                  setPayRemarks('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold hover:bg-indigo-700"
                              >
                                <ShieldCheck className="w-3 h-3" />
                                <span>Approve</span>
                              </button>
                            )}
                            {inv.PAYMENT_STAGE === 'APPROVED' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayActionModal({ type: 'process', record: inv });
                                  setPayMode('BANK_TRANSFER');
                                  setPayRefNo('');
                                  setPayRemarks('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold hover:bg-amber-700"
                              >
                                <Clock className="w-3 h-3" />
                                <span>Process Payment</span>
                              </button>
                            )}
                            {inv.PAYMENT_STAGE === 'PAYMENT_PROCESSING' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayActionModal({ type: 'complete', record: inv });
                                  setPayRefNo(inv.PAYMENT_REF_NO || '');
                                  setPayRemarks('');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
                              >
                                <CreditCard className="w-3 h-3" />
                                <span>Complete &amp; Post GL</span>
                              </button>
                            )}
                            {inv.PAYMENT_STAGE === 'PAYMENT_COMPLETED' && (
                              <span className="text-[11px] font-bold text-emerald-700">Paid</span>
                            )}
                            {inv.PAYMENT_STAGE === 'REJECTED' && (
                              <span className="text-[11px] font-bold text-red-600" title={inv.REJECTION_REASON || ''}>
                                Rejected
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

            {filteredInvoices.length > 0 && (
              <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
                <span className="text-slate-600">
                  Showing <strong>{(payPage - 1) * PAGE_SIZE + 1}</strong> to{' '}
                  <strong>{Math.min(payPage * PAGE_SIZE, filteredInvoices.length)}</strong> of{' '}
                  <strong>{filteredInvoices.length}</strong> invoices
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={payPage <= 1}
                    onClick={() => setPayPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold disabled:opacity-40"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <span className="px-2 font-bold text-navy">
                    Page {payPage} / {payTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={payPage >= payTotalPages}
                    onClick={() => setPayPage((p) => Math.min(payTotalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold disabled:opacity-40"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: EMPANELED MEDICAL VENDORS MASTER                               */}
      {/* ===================================================================== */}
      {activeTab === 'vendors' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200/80">
            <h2 className="text-sm font-extrabold text-navy">Empaneled Diagnostic Centers &amp; Clinics</h2>
            <p className="text-[11px] text-slate-500">
              Standard tariff schedule and bank settlement details for medical underwriting providers.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-3">Code</th>
                  <th className="py-3 px-3">Vendor Name / License</th>
                  <th className="py-3 px-3">Contact &amp; City</th>
                  <th className="py-3 px-3">Bank / IBAN</th>
                  <th className="py-3 px-3 text-right">MER Fee</th>
                  <th className="py-3 px-3 text-right">Blood Panel</th>
                  <th className="py-3 px-3 text-right">Cardiac / TMT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vendors.map((v) => (
                  <tr key={v.VENDOR_ID} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono font-bold text-navy">{v.VENDOR_CODE}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-800">{v.VENDOR_NAME}</div>
                      <div className="text-[10px] text-slate-400">License: {v.LICENSE_NO || '—'}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-700">{v.CONTACT_PERSON || '—'}</div>
                      <div className="text-[10px] text-slate-400">{v.CITY || '—'} &bull; {v.PHONE || '—'}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-700">{v.BANK_NAME || '—'}</div>
                      <div className="font-mono text-[10px] text-slate-500">{v.IBAN || '—'}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-navy">{getCurrencyCode()} {Number(v.STANDARD_FEE_MER).toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-navy">{getCurrencyCode()} {Number(v.STANDARD_FEE_BLOOD).toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-teal-700">{getCurrencyCode()} {Number(v.STANDARD_FEE_CARDIAC).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: NEW MEDICAL REQUEST (WORKFLOW 1, STAGE 1)                      */}
      {/* ===================================================================== */}
      {showNewReqModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-navy uppercase">New Medical Underwriting Request</h3>
              <button onClick={() => setShowNewReqModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Proposal *</label>
                <select
                  value={reqPropNo}
                  onChange={(e) => {
                    const val = e.target.value;
                    setReqPropNo(val);
                    const p = proposals.find((x) => x.PROP_NO === val);
                    if (p) setReqAssuredName(p.PAS_NAME || '');
                  }}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  <option value="">-- Choose Proposal --</option>
                  {proposals.map((p) => (
                    <option key={p.PROP_NO} value={p.PROP_NO}>
                      {p.PROP_NO} — {p.PAS_NAME || 'Assured'} (SA: {getCurrencyCode()} {Number(p.PROP_SUM_ASSURED || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Or Enter Proposal No *</label>
                  <input
                    type="text"
                    value={reqPropNo}
                    onChange={(e) => setReqPropNo(e.target.value)}
                    placeholder="PROP-..."
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Life Assured Name</label>
                  <input
                    type="text"
                    value={reqAssuredName}
                    onChange={(e) => setReqAssuredName(e.target.value)}
                    placeholder="Auto-filled from proposal"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Empaneled Medical Vendor *</label>
                  <select
                    value={reqVendorId}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      setReqVendorId(id);
                      const v = vendors.find((x) => x.VENDOR_ID === id);
                      if (v) setReqFee(Number(v.STANDARD_FEE_MER));
                    }}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  >
                    {vendors.map((v) => (
                      <option key={v.VENDOR_ID} value={v.VENDOR_ID}>
                        {v.VENDOR_NAME} ({v.CITY})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Scheduled Exam Date</label>
                  <input
                    type="date"
                    value={reqScheduledDate}
                    onChange={(e) => setReqScheduledDate(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Required Medical Tests *</label>
                <select
                  value={STANDARD_TEST_PRESETS.includes(reqTests) ? reqTests : ''}
                  onChange={(e) => e.target.value && setReqTests(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-1.5 mb-1.5 text-[11px] bg-slate-50"
                >
                  <option value="">-- Quick Test Package Preset --</option>
                  {STANDARD_TEST_PRESETS.map((t, i) => (
                    <option key={i} value={t}>{t}</option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  value={reqTests}
                  onChange={(e) => setReqTests(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Estimated Fee ({getCurrencyCode()})</label>
                  <input
                    type="number"
                    step="0.5"
                    value={reqFee}
                    onChange={(e) => setReqFee(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Remarks</label>
                  <input
                    type="text"
                    value={reqRemarks}
                    onChange={(e) => setReqRemarks(e.target.value)}
                    placeholder="Optional instructions..."
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button onClick={() => setShowNewReqModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold">
                Cancel
              </button>
              <button
                onClick={handleCreateMedicalRequest}
                disabled={actionLoading || !reqPropNo.trim() || !reqVendorId || !reqTests.trim()}
                className="px-4 py-2 rounded-lg bg-navy text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
              >
                {actionLoading ? 'Creating...' : 'Create Medical Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: WORKFLOW 1 STAGE TRANSITIONS                                   */}
      {/* ===================================================================== */}
      {uwActionModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-navy uppercase">
                  {uwActionModal.type === 'complete-test'
                    ? 'Stage 2: Mark Test Completed'
                    : uwActionModal.type === 'report-received'
                    ? 'Stage 3: Record Medical Report Received'
                    : 'Stage 4: Finalize Underwriting Decision'}
                </h3>
                <span className="text-xs font-mono text-teal-700 font-bold">
                  {uwActionModal.record.REQ_NO} &bull; {uwActionModal.record.ASSURED_NAME}
                </span>
              </div>
              <button onClick={() => setUwActionModal(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {uwActionModal.type === 'complete-test' && (
                <>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Actual Exam Date *</label>
                    <input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Clinic Reference / Token No</label>
                    <input type="text" value={clinicRefNo} onChange={(e) => setClinicRefNo(e.target.value)} placeholder="e.g., CLN-2026-0891" className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Remarks</label>
                    <textarea rows={2} value={actionRemarks} onChange={(e) => setActionRemarks(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                  </div>
                </>
              )}

              {uwActionModal.type === 'report-received' && (
                <>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Lab / Report Reference No</label>
                    <input type="text" value={reportRefNo} onChange={(e) => setReportRefNo(e.target.value)} placeholder="e.g., LAB-RPT-4420" className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Medical Report Summary *</label>
                    <textarea rows={3} value={reportSummary} onChange={(e) => setReportSummary(e.target.value)} placeholder="Summarize vitals, blood panel, ECG/TMT findings..." className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Key Clinical Findings / Flags</label>
                    <input type="text" value={medicalFindings} onChange={(e) => setMedicalFindings(e.target.value)} placeholder="e.g., Normal / Mild hypertension / Elevated HbA1c" className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                  </div>
                </>
              )}

              {uwActionModal.type === 'decision' && (
                <>
                  <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 text-[11px] text-purple-900">
                    <strong>Report Summary:</strong> {uwActionModal.record.REPORT_SUMMARY || '—'}
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Underwriting Decision *</label>
                    <select value={uwDecision} onChange={(e) => setUwDecision(e.target.value as MedicalUwDecision)} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-bold">
                      <option value="STANDARD">STANDARD (Accept at Standard Rates)</option>
                      <option value="LOADED">LOADED (Accept with Extra Mortality Loading)</option>
                      <option value="FURTHER_TESTS">FURTHER_TESTS (Request Additional Medical Tests)</option>
                      <option value="POSTPONED">POSTPONED</option>
                      <option value="DECLINED">DECLINED</option>
                    </select>
                  </div>
                  {uwDecision === 'LOADED' && (
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">EMR Loading Percentage (%)</label>
                      <input type="number" step="5" value={emrLoadingPct} onChange={(e) => setEmrLoadingPct(Number(e.target.value))} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold" />
                    </div>
                  )}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Underwriter Decision Remarks *</label>
                    <textarea rows={3} value={actionRemarks} onChange={(e) => setActionRemarks(e.target.value)} placeholder="Basis for underwriting decision..." className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button onClick={() => setUwActionModal(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold">
                Cancel
              </button>
              <button
                onClick={handleSubmitUwAction}
                disabled={actionLoading}
                className="px-4 py-2 rounded-lg bg-navy text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
              >
                {actionLoading ? 'Saving...' : 'Confirm & Advance'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: LOG VENDOR INVOICE (WORKFLOW 2, STAGE 1)                       */}
      {/* ===================================================================== */}
      {showNewInvModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-teal-800 uppercase">Stage 1: Log Medical Vendor Invoice</h3>
              <button onClick={() => setShowNewInvModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Link to Medical Request (Optional)</label>
                <select
                  value={invMedReqId}
                  onChange={(e) => handleLinkMedRequestChange(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                >
                  <option value="">-- Standalone / Consolidated Vendor Invoice --</option>
                  {uwRequests.map((r) => (
                    <option key={r.MED_REQ_ID} value={String(r.MED_REQ_ID)}>
                      {r.REQ_NO} — {r.ASSURED_NAME} ({r.VENDOR_NAME}) [{UW_STAGE_META[r.UW_STAGE].label}]
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Vendor Invoice / Bill No *</label>
                  <input type="text" value={invVendorInvoiceNo} onChange={(e) => setInvVendorInvoiceNo(e.target.value)} placeholder="e.g., INV-MDC-2026-901" className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Invoice Date *</label>
                  <input type="date" value={invDate} onChange={(e) => setInvDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Medical Vendor *</label>
                  <select value={invVendorId} onChange={(e) => setInvVendorId(Number(e.target.value))} className="w-full border border-slate-300 rounded-lg px-3 py-2">
                    {vendors.map((v) => (
                      <option key={v.VENDOR_ID} value={v.VENDOR_ID}>{v.VENDOR_NAME}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Proposal Ref</label>
                  <input type="text" value={invPropNo} onChange={(e) => setInvPropNo(e.target.value)} placeholder="Optional" className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Tests Billed *</label>
                <textarea rows={2} value={invTestsBilled} onChange={(e) => setInvTestsBilled(e.target.value)} placeholder="List billed examinations..." className="w-full border border-slate-300 rounded-lg px-3 py-2" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Invoice Amount ({getCurrencyCode()}) *</label>
                  <input type="number" step="0.5" value={invAmount} onChange={(e) => setInvAmount(Number(e.target.value))} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">VAT / Tax Amount ({getCurrencyCode()})</label>
                  <input type="number" step="0.5" value={invTaxAmount} onChange={(e) => setInvTaxAmount(Number(e.target.value))} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button onClick={() => setShowNewInvModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold">
                Cancel
              </button>
              <button
                onClick={handleCreateVendorInvoice}
                disabled={actionLoading || !invVendorInvoiceNo.trim() || invAmount <= 0 || !invTestsBilled.trim()}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 disabled:opacity-50"
              >
                {actionLoading ? 'Logging...' : 'Log Vendor Invoice'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: WORKFLOW 2 STAGE TRANSITIONS                                   */}
      {/* ===================================================================== */}
      {payActionModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-navy uppercase">
                  {payActionModal.type === 'verify'
                    ? 'Stage 2: Invoice Verification'
                    : payActionModal.type === 'approve'
                    ? 'Stage 3: Payment Approval'
                    : payActionModal.type === 'process'
                    ? 'Stage 4: Initiate Payment Processing'
                    : 'Stage 5: Complete Payment & Post GL'}
                </h3>
                <span className="text-xs font-mono text-teal-700 font-bold">
                  {payActionModal.record.INVOICE_REF_NO} &bull; {payActionModal.record.VENDOR_NAME}
                </span>
              </div>
              <button onClick={() => setPayActionModal(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Vendor Bill No:</span>
                <span className="font-mono font-bold text-navy">{payActionModal.record.VENDOR_INVOICE_NO}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tests Billed:</span>
                <span className="font-semibold text-slate-700 truncate max-w-[220px]">{payActionModal.record.TESTS_BILLED}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Payable:</span>
                <span className="font-mono font-black text-teal-700">{getCurrencyCode()} {Number(payActionModal.record.TOTAL_PAYABLE).toFixed(2)}</span>
              </div>
              {payActionModal.record.IBAN && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Vendor IBAN:</span>
                  <span className="font-mono text-[11px] text-slate-700">{payActionModal.record.IBAN}</span>
                </div>
              )}
            </div>

            <div className="space-y-3 text-xs">
              {payActionModal.type === 'approve' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Approved Net Amount ({getCurrencyCode()}) *</label>
                  <input
                    type="number"
                    step="0.5"
                    value={payApprovedAmt}
                    onChange={(e) => setPayApprovedAmt(Number(e.target.value))}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono font-bold text-indigo-800"
                  />
                </div>
              )}

              {payActionModal.type === 'process' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Payment Mode *</label>
                  <select value={payMode} onChange={(e) => setPayMode(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-semibold">
                    <option value="BANK_TRANSFER">Bank Transfer / Wire</option>
                    <option value="EFT">Electronic Funds Transfer (EFT)</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
              )}

              {(payActionModal.type === 'process' || payActionModal.type === 'complete') && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank / Payment Reference No</label>
                  <input
                    type="text"
                    value={payRefNo}
                    onChange={(e) => setPayRefNo(e.target.value)}
                    placeholder="e.g., UTR / Bank Transfer Ref"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {payActionModal.type === 'verify'
                    ? 'Verification Remarks *'
                    : payActionModal.type === 'approve'
                    ? 'Approval Remarks *'
                    : 'Payment Remarks'}
                </label>
                <textarea
                  rows={2}
                  value={payRemarks}
                  onChange={(e) => setPayRemarks(e.target.value)}
                  placeholder="Enter audit trail remarks..."
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              {payActionModal.type === 'complete' && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-900">
                  Completing payment will automatically post balanced GL Journal Entries (<strong>DR Medical Exam Expense</strong> / <strong>CR Bank Disbursement</strong>).
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              {(payActionModal.type === 'verify' || payActionModal.type === 'approve') ? (
                <button
                  type="button"
                  onClick={() => handleSubmitPayAction(true)}
                  disabled={actionLoading || !payRemarks.trim()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100 disabled:opacity-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject</span>
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button onClick={() => setPayActionModal(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold">
                  Cancel
                </button>
                <button
                  onClick={() => handleSubmitPayAction(false)}
                  disabled={actionLoading}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 disabled:opacity-50"
                >
                  {actionLoading ? 'Processing...' : 'Confirm'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: ADD EMPANELED MEDICAL VENDOR                                   */}
      {/* ===================================================================== */}
      {showNewVendorModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-navy uppercase">Register Empaneled Medical Vendor</h3>
              <button onClick={() => setShowNewVendorModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Vendor / Clinic Name *</label>
                  <input type="text" value={vName} onChange={(e) => setVName(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">MOH License No</label>
                  <input type="text" value={vLicense} onChange={(e) => setVLicense(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Contact Person</label>
                  <input type="text" value={vContact} onChange={(e) => setVContact(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Phone</label>
                  <input type="text" value={vPhone} onChange={(e) => setVPhone(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">City</label>
                  <input type="text" value={vCity} onChange={(e) => setVCity(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Name</label>
                  <input type="text" value={vBankName} onChange={(e) => setVBankName(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">IBAN</label>
                  <input type="text" value={vIban} onChange={(e) => setVIban(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">MER Fee ({getCurrencyCode()})</label>
                  <input type="number" value={vFeeMer} onChange={(e) => setVFeeMer(Number(e.target.value))} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Blood Panel ({getCurrencyCode()})</label>
                  <input type="number" value={vFeeBlood} onChange={(e) => setVFeeBlood(Number(e.target.value))} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Cardiac ({getCurrencyCode()})</label>
                  <input type="number" value={vFeeCardiac} onChange={(e) => setVFeeCardiac(Number(e.target.value))} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button onClick={() => setShowNewVendorModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold">
                Cancel
              </button>
              <button
                onClick={handleCreateVendor}
                disabled={actionLoading || !vName.trim()}
                className="px-4 py-2 rounded-lg bg-navy text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
              >
                {actionLoading ? 'Saving...' : 'Register Vendor'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
