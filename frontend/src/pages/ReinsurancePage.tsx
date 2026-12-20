import React, { useState, useEffect, useMemo } from 'react';
import { getCurrencyCode } from '../utils/currency';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/AuthContext';
import {
  Shield,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowLeft,
  Eye,
  BookOpen,
  X,
  Search,
  Lock,
  Receipt,
  Layers,
  ChevronDown,
  ChevronRight
} from 'lucide-react';
import { reinsuranceService } from '../services/reinsuranceService';
import { TablePagination, usePagination } from '../components/TablePagination';
import {
  RiPolicyAllocationRecord,
  RiAllocationDetail,
  RiPremiumAllocationRecord,
  RiPolicyQueryResult
} from '../types/reinsurance';

export const ReinsurancePage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const fromWorkbasket = searchParams.get('from') === 'workbasket';
  const { user } = useAuth();
  const userGroup = (user?.userGroup || 'ADMIN').toUpperCase();
  const canApproveRi = userGroup === 'RIUSER' || userGroup === 'ADMIN';

  const [activeTab, setActiveTab] = useState<'query' | 'allocations' | 'premiums' | 'detail'>('query');
  const [loading, setLoading] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Read-only ledgers
  const [allocations, setAllocations] = useState<RiPolicyAllocationRecord[]>([]);
  const allocPagination = usePagination(allocations, 10);
  const [premiumAllocations, setPremiumAllocations] = useState<RiPremiumAllocationRecord[]>([]);
  const premPagination = usePagination(premiumAllocations, 10);
  const [selectedDetail, setSelectedDetail] = useState<RiAllocationDetail | null>(null);

  // Policy Number Query State
  const [queryPolNo, setQueryPolNo] = useState<string>('');
  const [queryLoading, setQueryLoading] = useState<boolean>(false);
  const [queryResult, setQueryResult] = useState<RiPolicyQueryResult | null>(null);
  const [expandedPremAllocNo, setExpandedPremAllocNo] = useState<string | null>(null);

  // Ledger Filters
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [premSearchQuery, setPremSearchQuery] = useState<string>('');

  // Approval Remarks (for Workbasket authorization)
  const [approvalRemarks, setApprovalRemarks] = useState<string>('');

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [allocList, premList] = await Promise.all([
        reinsuranceService.listAllocations({ status: statusFilter, search: searchQuery }),
        reinsuranceService.listPremiumAllocations({ search: premSearchQuery })
      ]);
      setAllocations(allocList);
      setPremiumAllocations(premList);
    } catch (err: any) {
      setError(err.message || 'Failed to load Reinsurance data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [statusFilter, searchQuery, premSearchQuery]);

  // Auto-open specific allocation when redirected from Workbasket (?allocNo=...&from=workbasket)
  useEffect(() => {
    const allocNoParam = searchParams.get('allocNo');
    const polNoParam = searchParams.get('polNo');
    if (allocNoParam && allocNoParam !== selectedDetail?.allocation.ALLOC_NO) {
      handleOpenAllocation(allocNoParam);
    } else if (polNoParam) {
      setQueryPolNo(polNoParam);
      handleQueryByPolicyNo(polNoParam);
    }
  }, [searchParams]);

  const handleQueryByPolicyNo = async (polNoOverride?: string) => {
    const target = (polNoOverride ?? queryPolNo).trim();
    if (!target) {
      setError('Please enter a Policy Number to query Reinsurance allocations.');
      return;
    }
    setQueryLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await reinsuranceService.queryByPolicyNo(target);
      setQueryResult(res);
      setExpandedPremAllocNo(res.premiumAllocations[0]?.allocation.PREM_ALLOC_NO || null);
      setActiveTab('query');
      if (!res.found) {
        setError(`No policy or Reinsurance allocation records found for Policy Number "${target}".`);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to query Policy RI allocation');
    } finally {
      setQueryLoading(false);
    }
  };

  const handleOpenAllocation = async (allocNo: string) => {
    setActionLoading(true);
    setError(null);
    try {
      const d = await reinsuranceService.getAllocationDetail(allocNo);
      setSelectedDetail(d);
      setActiveTab('detail');
    } catch (err: any) {
      setError(err.message || 'Failed to load RI allocation');
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveAllocation = async () => {
    if (!selectedDetail) return;
    setActionLoading(true);
    setError(null);
    try {
      const res = await reinsuranceService.approveAllocation(selectedDetail.allocation.ALLOC_NO, approvalRemarks);
      setSelectedDetail(res.data);
      setApprovalRemarks('');
      setSuccessMsg(
        res.voucherNo === 'NO_CESSION'
          ? `RI Allocation ${res.data.allocation.ALLOC_NO} Approved (100% Retained).`
          : `RI Allocation ${res.data.allocation.ALLOC_NO} Approved & Balanced GL Voucher ${res.voucherNo} Posted!`
      );
      loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to approve RI allocation');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectAllocation = async () => {
    if (!selectedDetail) return;
    setActionLoading(true);
    setError(null);
    try {
      const updated = await reinsuranceService.rejectAllocation(
        selectedDetail.allocation.ALLOC_NO,
        approvalRemarks || 'Rejected by RIUSER'
      );
      setSelectedDetail(updated);
      setApprovalRemarks('');
      setSuccessMsg(`RI Allocation ${updated.allocation.ALLOC_NO} Rejected.`);
      loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to reject RI allocation');
    } finally {
      setActionLoading(false);
    }
  };

  // KPIs
  const metrics = useMemo(() => {
    const totalRetainedSa = allocations.reduce((a, b) => a + Number(b.RETAINED_SA || 0), 0);
    const totalCededSa = allocations.reduce((a, b) => a + Number(b.CEDED_SA || 0), 0);
    const totalCollectedPremRi = premiumAllocations.reduce((a, b) => a + Number(b.COLLECTED_PREMIUM || 0), 0);
    const totalNetCededPremRi = premiumAllocations.reduce((a, b) => a + Number(b.NET_CEDED_PREMIUM || 0), 0);
    return { totalRetainedSa, totalCededSa, totalCollectedPremRi, totalNetCededPremRi };
  }, [allocations, premiumAllocations]);

  // Unique policy numbers for datalist suggestions
  const policySuggestions = useMemo(() => {
    const set = new Set<string>();
    allocations.forEach((a) => set.add(a.POL_NO));
    premiumAllocations.forEach((p) => set.add(p.POL_NO));
    return Array.from(set);
  }, [allocations, premiumAllocations]);

  const currency = getCurrencyCode();

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <nav className="flex items-center space-x-2 text-xs font-medium text-slate-500 mb-1">
            <button onClick={() => navigate('/dashboard')} className="hover:text-navy">Dashboard</button>
            <span>/</span>
            <span className="text-indigo-700 font-semibold">Reinsurance Management</span>
          </nav>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy tracking-tight flex items-center gap-2.5">
            <Shield className="w-7 h-7 text-indigo-600" />
            <span>Reinsurance Allocation Inquiry</span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
              <Lock className="w-3 h-3" />
              Read-Only
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Automated Policy &amp; Premium Collection Reinsurance Allocations driven by Treaty Setup.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          {fromWorkbasket && (
            <button
              type="button"
              onClick={() => navigate('/workbasket')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Workbasket</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Read-Only Automation Notice */}
      <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 text-indigo-900 text-xs flex items-start gap-2.5">
        <Lock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Automated Treaty-Driven Allocation (Read-Only View): </span>
          Policy RI allocations are generated automatically upon Policy Approval, and Premium Collection RI allocations are generated automatically on every premium receipt (FPR, Renewal, Reinstatement) based on the Policy&apos;s configured RI Treaty. Use the Policy Number query below to inspect all allocations.
        </div>
      </div>

      {/* Feedback Banners */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Total Retained SA</div>
          <div className="text-xl font-extrabold text-navy mt-1">
            {currency} {metrics.totalRetainedSa.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{allocations.length} policy allocation(s)</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Total Ceded SA</div>
          <div className="text-xl font-extrabold text-indigo-700 mt-1">
            {currency} {metrics.totalCededSa.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Across active treaty layers</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Collected Premium (RI Tracked)</div>
          <div className="text-xl font-extrabold text-emerald-700 mt-1">
            {currency} {metrics.totalCollectedPremRi.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{premiumAllocations.length} receipt allocation(s)</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase text-slate-500">Net Ceded Premium (Receipts)</div>
          <div className="text-xl font-extrabold text-amber-700 mt-1">
            {currency} {metrics.totalNetCededPremRi.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">After RI commission</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('query')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            activeTab === 'query'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Search className="w-3.5 h-3.5" />
          <span>Policy RI Query</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('allocations')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            activeTab === 'allocations'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Policy RI Allocations ({allocations.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('premiums')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            activeTab === 'premiums'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>Premium Collection RI ({premiumAllocations.length})</span>
        </button>
        {selectedDetail && (
          <button
            type="button"
            onClick={() => setActiveTab('detail')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'detail'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Allocation Detail ({selectedDetail.allocation.ALLOC_NO})</span>
          </button>
        )}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: POLICY NUMBER RI QUERY (POLICY + PREMIUM COLLECTIONS)      */}
      {/* ================================================================= */}
      {activeTab === 'query' && (
        <div className="space-y-6">
          {/* Policy Number Search Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleQueryByPolicyNo();
            }}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-navy">Query Reinsurance Allocation by Policy Number</h2>
                <p className="text-xs text-slate-500">
                  Enter a Policy Number to view its automatic Policy RI Allocation and all Premium Collection RI Allocations in read-only mode.
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  list="ri-policy-suggestions"
                  value={queryPolNo}
                  onChange={(e) => setQueryPolNo(e.target.value)}
                  placeholder="Enter Policy Number (e.g. POL-20261220-0001)..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <datalist id="ri-policy-suggestions">
                  {policySuggestions.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>
              <button
                type="submit"
                disabled={queryLoading}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs disabled:opacity-50"
              >
                {queryLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>{queryLoading ? 'Searching...' : 'Query Policy RI'}</span>
              </button>
              {queryResult && (
                <button
                  type="button"
                  onClick={() => {
                    setQueryPolNo('');
                    setQueryResult(null);
                    setSearchParams({});
                  }}
                  className="px-4 py-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-600"
                >
                  Clear
                </button>
              )}
            </div>
          </form>

          {/* Query Results */}
          {queryResult && queryResult.found && (
            <div className="space-y-6">
              {/* Policy Header Summary */}
              {queryResult.policySummary && (
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-4">
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400">Policy Overview (Read-Only)</div>
                      <div className="text-lg font-extrabold text-navy font-mono flex items-center gap-2 mt-0.5">
                        <span>{queryResult.policySummary.polNo}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 font-sans">
                          {queryResult.policySummary.polStatus || 'ACTIVE'}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] font-bold uppercase text-slate-400">Configured RI Treaty</div>
                      <div className="text-sm font-bold text-indigo-700 font-mono mt-0.5">
                        {queryResult.policySummary.riTreatyCode ||
                          queryResult.policyAllocation?.allocation.TREATY_CODE ||
                          'No Treaty (100% Retained)'}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                    <div>
                      <div className="text-slate-400 font-semibold">Life Assured</div>
                      <div className="font-bold text-slate-800 mt-0.5">{queryResult.policySummary.insuredName || '—'}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-semibold">Product Code</div>
                      <div className="font-bold text-slate-800 mt-0.5 font-mono">{queryResult.policySummary.prodCode || '—'}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-semibold">Policy Sum Assured</div>
                      <div className="font-bold text-slate-800 mt-0.5">
                        {currency} {Number(queryResult.policySummary.sumAssured || 0).toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-semibold">Annualized Premium</div>
                      <div className="font-bold text-slate-800 mt-0.5">
                        {currency} {Number(queryResult.policySummary.annualPremium || 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Section A: Policy RI Allocation (Read-Only) */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-sm font-extrabold text-navy">Policy RI Allocation (Sum Assured &amp; Treaty Layers)</h3>
                  </div>
                  {queryResult.policyAllocation && (
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-indigo-700">
                        {queryResult.policyAllocation.allocation.ALLOC_NO}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          queryResult.policyAllocation.allocation.ALLOC_STATUS === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : queryResult.policyAllocation.allocation.ALLOC_STATUS === 'REJECTED'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {queryResult.policyAllocation.allocation.ALLOC_STATUS}
                      </span>
                    </div>
                  )}
                </div>

                {!queryResult.policyAllocation ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No Policy RI Allocation exists for this policy (100% retained or no RI treaty configured).
                  </div>
                ) : (
                  <div className="p-5 space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-slate-500 font-semibold">Retained SA</div>
                        <div className="text-sm font-extrabold text-navy mt-0.5">
                          {currency} {Number(queryResult.policyAllocation.allocation.RETAINED_SA || 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-200">
                        <div className="text-indigo-700 font-semibold">Ceded SA</div>
                        <div className="text-sm font-extrabold text-indigo-900 mt-0.5">
                          {currency} {Number(queryResult.policyAllocation.allocation.CEDED_SA || 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                        <div className="text-slate-500 font-semibold">Retained Annual Prem</div>
                        <div className="text-sm font-extrabold text-slate-800 mt-0.5">
                          {currency} {Number(queryResult.policyAllocation.allocation.RETAINED_PREMIUM || 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
                        <div className="text-emerald-700 font-semibold">RI Commission</div>
                        <div className="text-sm font-extrabold text-emerald-900 mt-0.5">
                          {currency} {Number(queryResult.policyAllocation.allocation.TOTAL_RI_COMMISSION || 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200">
                        <div className="text-amber-700 font-semibold">Net Ceded Annual Prem</div>
                        <div className="text-sm font-extrabold text-amber-900 mt-0.5">
                          {currency} {Number(queryResult.policyAllocation.allocation.NET_CEDED_PREMIUM || 0).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-bold">
                          <tr>
                            <th className="px-3 py-2 text-left">Layer</th>
                            <th className="px-3 py-2 text-left">Reinsurer</th>
                            <th className="px-3 py-2 text-right">Share %</th>
                            <th className="px-3 py-2 text-right">Allocated SA ({currency})</th>
                            <th className="px-3 py-2 text-right">Allocated Prem ({currency})</th>
                            <th className="px-3 py-2 text-right">RI Comm ({currency})</th>
                            <th className="px-3 py-2 text-right">Net Payable RI ({currency})</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {queryResult.policyAllocation.layers.map((l) => (
                            <tr key={l.ALLOC_LAYER_ID} className="hover:bg-slate-50/60">
                              <td className="px-3 py-2 font-semibold text-slate-800">
                                {l.LAYER_ORDER}. {l.LAYER_NAME}
                                <span className="ml-1.5 text-[10px] text-slate-400">({l.LAYER_TYPE})</span>
                              </td>
                              <td className="px-3 py-2 text-slate-700">{l.REINSURER_NAME}</td>
                              <td className="px-3 py-2 text-right font-mono">{Number(l.SHARE_PCT || 0).toFixed(2)}%</td>
                              <td className="px-3 py-2 text-right font-mono font-semibold">
                                {Number(l.ALLOCATED_SA || 0).toLocaleString()}
                              </td>
                              <td className="px-3 py-2 text-right font-mono">
                                {Number(l.ALLOCATED_PREMIUM || 0).toLocaleString()}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-emerald-700">
                                {Number(l.RI_COMMISSION_AMT || 0).toLocaleString()}
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-bold text-indigo-700">
                                {Number(l.NET_PAYABLE_RI || 0).toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* Section B: Premium Collection RI Allocations (Read-Only) */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-sm font-extrabold text-navy">
                      Premium Collection RI Allocations ({queryResult.totals.receiptCount} Receipt{queryResult.totals.receiptCount === 1 ? '' : 's'})
                    </h3>
                  </div>
                  <div className="text-xs font-semibold text-slate-600">
                    Total Collected: <span className="font-bold text-navy">{currency} {queryResult.totals.totalCollectedPremium.toLocaleString()}</span>
                    {' | '}
                    Total Net Ceded: <span className="font-bold text-indigo-700">{currency} {queryResult.totals.totalNetCededPremium.toLocaleString()}</span>
                  </div>
                </div>

                {queryResult.premiumAllocations.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No Premium Collection RI Allocations recorded yet for this policy. They are generated automatically whenever a premium receipt is collected.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {queryResult.premiumAllocations.map((item) => {
                      const rec = item.allocation;
                      const isExpanded = expandedPremAllocNo === rec.PREM_ALLOC_NO;
                      return (
                        <div key={rec.PREM_ALLOC_NO} className="p-4 hover:bg-slate-50/40">
                          <div
                            className="flex flex-wrap items-center justify-between gap-3 cursor-pointer"
                            onClick={() =>
                              setExpandedPremAllocNo(isExpanded ? null : rec.PREM_ALLOC_NO)
                            }
                          >
                            <div className="flex items-center gap-2.5">
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-indigo-600" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-slate-400" />
                              )}
                              <div>
                                <div className="text-xs font-extrabold text-navy font-mono flex items-center gap-2">
                                  <span>{rec.PREM_ALLOC_NO}</span>
                                  <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-sans font-bold">
                                    {rec.RECEIPT_TYPE}
                                  </span>
                                  <span className="text-slate-500 font-normal">Receipt: {rec.RECEIPT_NO}</span>
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  Receipt Date: {rec.RECEIPT_DATE || '—'} &middot; Treaty: <span className="font-mono font-semibold">{rec.TREATY_CODE}</span>
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-right text-xs">
                              <div>
                                <div className="text-[10px] text-slate-400 uppercase font-bold">Collected</div>
                                <div className="font-mono font-bold text-slate-900">
                                  {currency} {Number(rec.COLLECTED_PREMIUM || 0).toLocaleString()}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] text-slate-400 uppercase font-bold">Retained</div>
                                <div className="font-mono font-bold text-slate-700">
                                  {currency} {Number(rec.RETAINED_PREMIUM || 0).toLocaleString()}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] text-slate-400 uppercase font-bold">RI Comm</div>
                                <div className="font-mono font-bold text-emerald-700">
                                  {currency} {Number(rec.TOTAL_RI_COMMISSION || 0).toLocaleString()}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] text-slate-400 uppercase font-bold">Net Ceded</div>
                                <div className="font-mono font-extrabold text-indigo-700">
                                  {currency} {Number(rec.NET_CEDED_PREMIUM || 0).toLocaleString()}
                                </div>
                              </div>
                            </div>
                          </div>

                          {isExpanded && item.layers.length > 0 && (
                            <div className="mt-3 pl-6 overflow-x-auto">
                              <table className="w-full text-xs border border-slate-200 rounded-lg overflow-hidden">
                                <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-bold">
                                  <tr>
                                    <th className="px-3 py-1.5 text-left">Treaty Layer</th>
                                    <th className="px-3 py-1.5 text-left">Reinsurer</th>
                                    <th className="px-3 py-1.5 text-right">Share %</th>
                                    <th className="px-3 py-1.5 text-right">Allocated Prem ({currency})</th>
                                    <th className="px-3 py-1.5 text-right">Comm %</th>
                                    <th className="px-3 py-1.5 text-right">RI Comm ({currency})</th>
                                    <th className="px-3 py-1.5 text-right">Net Payable RI ({currency})</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 bg-white">
                                  {item.layers.map((ly) => (
                                    <tr key={ly.PREM_ALLOC_LAYER_ID}>
                                      <td className="px-3 py-1.5 font-semibold text-slate-800">
                                        {ly.LAYER_ORDER}. {ly.LAYER_NAME}
                                      </td>
                                      <td className="px-3 py-1.5 text-slate-600">{ly.REINSURER_NAME}</td>
                                      <td className="px-3 py-1.5 text-right font-mono">{Number(ly.SHARE_PCT || 0).toFixed(2)}%</td>
                                      <td className="px-3 py-1.5 text-right font-mono font-semibold">
                                        {Number(ly.ALLOCATED_PREMIUM || 0).toLocaleString()}
                                      </td>
                                      <td className="px-3 py-1.5 text-right font-mono">{Number(ly.RI_COMMISSION_PCT || 0).toFixed(2)}%</td>
                                      <td className="px-3 py-1.5 text-right font-mono text-emerald-700">
                                        {Number(ly.RI_COMMISSION_AMT || 0).toLocaleString()}
                                      </td>
                                      <td className="px-3 py-1.5 text-right font-mono font-bold text-indigo-700">
                                        {Number(ly.NET_PAYABLE_RI || 0).toLocaleString()}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: ALL POLICY RI ALLOCATIONS (READ-ONLY LEDGER)               */}
      {/* ================================================================= */}
      {activeTab === 'allocations' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by Policy No, Allocation No, Insured, or Treaty..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING_RI_APPROVAL">Pending RI Approval</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Alloc No</th>
                  <th className="px-4 py-3 text-left">Policy No</th>
                  <th className="px-4 py-3 text-left">Insured</th>
                  <th className="px-4 py-3 text-left">Treaty</th>
                  <th className="px-4 py-3 text-right">Policy SA ({currency})</th>
                  <th className="px-4 py-3 text-right">Retained SA</th>
                  <th className="px-4 py-3 text-right">Ceded SA</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allocPagination.pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      No Policy RI allocations found.
                    </td>
                  </tr>
                ) : (
                  allocPagination.pageItems.map((a) => (
                    <tr key={a.ALLOC_NO} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-indigo-700">{a.ALLOC_NO}</td>
                      <td className="px-4 py-3 font-mono font-semibold text-navy">{a.POL_NO}</td>
                      <td className="px-4 py-3 text-slate-700">{a.INSURED_NAME || '—'}</td>
                      <td className="px-4 py-3 font-mono text-slate-600">{a.TREATY_CODE}</td>
                      <td className="px-4 py-3 text-right font-mono">{Number(a.POLICY_SUM_ASSURED || 0).toLocaleString()}</td>
                      <td className="px-4 py-3 text-right font-mono">{Number(a.RETAINED_SA || 0).toLocaleString()}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-indigo-700">
                        {Number(a.CEDED_SA || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            a.ALLOC_STATUS === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : a.ALLOC_STATUS === 'REJECTED'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {a.ALLOC_STATUS}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setQueryPolNo(a.POL_NO);
                              handleQueryByPolicyNo(a.POL_NO);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold"
                          >
                            <Search className="w-3 h-3" />
                            <span>Policy &amp; Prem</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenAllocation(a.ALLOC_NO)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Detail</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={allocPagination.page}
            totalPages={allocPagination.totalPages}
            totalItems={allocations.length}
            pageSize={10}
            onPageChange={allocPagination.setPage}
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: ALL PREMIUM COLLECTION RI ALLOCATIONS (READ-ONLY LEDGER)   */}
      {/* ================================================================= */}
      {activeTab === 'premiums' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={premSearchQuery}
                onChange={(e) => setPremSearchQuery(e.target.value)}
                placeholder="Search by Policy No, Receipt No, RI Alloc No, or Treaty..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left">Prem RI No</th>
                  <th className="px-4 py-3 text-left">Policy No</th>
                  <th className="px-4 py-3 text-left">Receipt No</th>
                  <th className="px-4 py-3 text-center">Type</th>
                  <th className="px-4 py-3 text-left">Date</th>
                  <th className="px-4 py-3 text-left">Treaty</th>
                  <th className="px-4 py-3 text-right">Collected ({currency})</th>
                  <th className="px-4 py-3 text-right">Retained</th>
                  <th className="px-4 py-3 text-right">Net Ceded</th>
                  <th className="px-4 py-3 text-right">Query</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {premPagination.pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                      No Premium Collection RI allocations recorded yet.
                    </td>
                  </tr>
                ) : (
                  premPagination.pageItems.map((p) => (
                    <tr key={p.PREM_ALLOC_NO} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-indigo-700">{p.PREM_ALLOC_NO}</td>
                      <td className="px-4 py-3 font-mono font-semibold text-navy">{p.POL_NO}</td>
                      <td className="px-4 py-3 font-mono text-slate-700">{p.RECEIPT_NO}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                          {p.RECEIPT_TYPE}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{p.RECEIPT_DATE || '—'}</td>
                      <td className="px-4 py-3 font-mono text-slate-600">{p.TREATY_CODE}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold">
                        {Number(p.COLLECTED_PREMIUM || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {Number(p.RETAINED_PREMIUM || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-indigo-700">
                        {Number(p.NET_CEDED_PREMIUM || 0).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setQueryPolNo(p.POL_NO);
                            handleQueryByPolicyNo(p.POL_NO);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Layers</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={premPagination.page}
            totalPages={premPagination.totalPages}
            totalItems={premiumAllocations.length}
            pageSize={10}
            onPageChange={premPagination.setPage}
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: SINGLE ALLOCATION DETAIL & WORKBASKET APPROVAL             */}
      {/* ================================================================= */}
      {activeTab === 'detail' && selectedDetail && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase text-slate-400">Policy RI Allocation Detail (Read-Only)</div>
                <div className="text-lg font-extrabold text-navy font-mono mt-0.5">
                  {selectedDetail.allocation.ALLOC_NO} &mdash; {selectedDetail.allocation.POL_NO}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQueryPolNo(selectedDetail.allocation.POL_NO);
                    handleQueryByPolicyNo(selectedDetail.allocation.POL_NO);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>View Premium RI Allocations</span>
                </button>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                    selectedDetail.allocation.ALLOC_STATUS === 'APPROVED'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : selectedDetail.allocation.ALLOC_STATUS === 'REJECTED'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {selectedDetail.allocation.ALLOC_STATUS}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-bold">
                  <tr>
                    <th className="px-3 py-2 text-left">Layer</th>
                    <th className="px-3 py-2 text-left">Reinsurer</th>
                    <th className="px-3 py-2 text-right">Share %</th>
                    <th className="px-3 py-2 text-right">Allocated SA ({currency})</th>
                    <th className="px-3 py-2 text-right">Allocated Prem ({currency})</th>
                    <th className="px-3 py-2 text-right">RI Comm ({currency})</th>
                    <th className="px-3 py-2 text-right">Net Payable RI ({currency})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedDetail.layers.map((l) => (
                    <tr key={l.ALLOC_LAYER_ID}>
                      <td className="px-3 py-2 font-semibold text-slate-800">
                        {l.LAYER_ORDER}. {l.LAYER_NAME} ({l.LAYER_TYPE})
                      </td>
                      <td className="px-3 py-2 text-slate-700">{l.REINSURER_NAME}</td>
                      <td className="px-3 py-2 text-right font-mono">{Number(l.SHARE_PCT || 0).toFixed(2)}%</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">
                        {Number(l.ALLOCATED_SA || 0).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {Number(l.ALLOCATED_PREMIUM || 0).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-emerald-700">
                        {Number(l.RI_COMMISSION_AMT || 0).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-indigo-700">
                        {Number(l.NET_PAYABLE_RI || 0).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Authorization Bar (strictly when Pending RI Approval for RIUSER / ADMIN) */}
            {selectedDetail.allocation.ALLOC_STATUS === 'PENDING_RI_APPROVAL' && canApproveRi && (
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center gap-3">
                <input
                  type="text"
                  value={approvalRemarks}
                  onChange={(e) => setApprovalRemarks(e.target.value)}
                  placeholder="Optional RI authorization remarks..."
                  className="flex-1 px-3 py-2 rounded-lg border border-amber-300 bg-white text-xs"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleApproveAllocation}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve &amp; Post GL</span>
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleRejectAllocation}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            )}

            {/* Posted GL Entries */}
            {selectedDetail.journalEntries.length > 0 && (
              <div className="space-y-2 pt-2">
                <h4 className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Posted GL Accounting Entries ({selectedDetail.allocation.GL_VOUCHER_NO})</span>
                </h4>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-bold">
                      <tr>
                        <th className="px-3 py-2 text-left">GL Account</th>
                        <th className="px-3 py-2 text-center">Dr/Cr</th>
                        <th className="px-3 py-2 text-right">Amount ({currency})</th>
                        <th className="px-3 py-2 text-left">Narration</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedDetail.journalEntries.map((j) => (
                        <tr key={j.ENTRY_ID}>
                          <td className="px-3 py-2 font-mono">
                            {j.GL_ACCOUNT_CODE} — {j.GL_ACCOUNT_NAME}
                          </td>
                          <td className="px-3 py-2 text-center font-bold">
                            <span className={j.DR_CR_FLAG === 'D' ? 'text-blue-700' : 'text-emerald-700'}>
                              {j.DR_CR_FLAG === 'D' ? 'DR' : 'CR'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold">
                            {Number(j.AMOUNT || 0).toLocaleString()}
                          </td>
                          <td className="px-3 py-2 text-slate-600">{j.NARRATION}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
