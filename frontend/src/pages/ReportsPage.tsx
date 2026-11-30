import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import {
  FileText,
  ShieldCheck,
  AlertCircle,
  Landmark,
  Calculator,
  TrendingDown,
  BarChart3,
  Download,
  Printer,
  RefreshCw,
  Filter,
  Percent,
  Users,
  ChevronDown,
  ChevronRight,
  Receipt
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { reportService } from '../services/reportService';

export type ReportTabKey =
  | 'proposal-register'
  | 'policy-register'
  | 'claims-register'
  | 'regulatory-returns'
  | 'actuarial-valuation'
  | 'lapse-analysis'
  | 'management-dashboard'
  | 'commission-statement'
  | 'premium-statement';

const REPORT_TABS: Array<{ key: ReportTabKey; label: string; short: string; icon: React.FC<any> }> = [
  { key: 'proposal-register', label: '1. Proposal Register', short: 'Proposals', icon: FileText },
  { key: 'policy-register', label: '2. Policy Register', short: 'Policies', icon: ShieldCheck },
  { key: 'claims-register', label: '3. Claims Register', short: 'Claims', icon: AlertCircle },
  { key: 'regulatory-returns', label: '4. Regulatory Returns', short: 'Regulatory', icon: Landmark },
  { key: 'actuarial-valuation', label: '5. Actuarial Valuation', short: 'Actuarial', icon: Calculator },
  { key: 'lapse-analysis', label: '6. Lapse Analysis', short: 'Lapse', icon: TrendingDown },
  { key: 'management-dashboard', label: '7. Management Dashboards', short: 'Dashboard', icon: BarChart3 },
  { key: 'commission-statement', label: '8. Commission Statement', short: 'Commission', icon: Percent },
  { key: 'premium-statement', label: '9. Premium Statement', short: 'Premiums', icon: Receipt }
];

const CHART_COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#8b5cf6'];

const fmt = (val: any, decimals = 2) =>
  Number(val || 0).toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

export const ReportsPage: React.FC<{ reportType: ReportTabKey }> = ({ reportType }) => {
  const navigate = useNavigate();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [lob, setLob] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [channelCode, setChannelCode] = useState('ALL');
  const [asOfDate, setAsOfDate] = useState(new Date().toISOString().slice(0, 10));
  const [polNoFilter, setPolNoFilter] = useState('');
  const [commViewMode, setCommViewMode] = useState<'policy' | 'agent'>('policy');
  const [expandedCommKey, setExpandedCommKey] = useState<string | null>(null);

  const loadReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const filters = {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        lob,
        status,
        channelCode,
        asOfDate: asOfDate || undefined,
        polNo: polNoFilter || undefined
      };
      let res: any;
      switch (reportType) {
        case 'proposal-register':
          res = await reportService.getProposalRegister(filters);
          break;
        case 'policy-register':
          res = await reportService.getPolicyRegister(filters);
          break;
        case 'claims-register':
          res = await reportService.getClaimsRegister(filters);
          break;
        case 'regulatory-returns':
          res = await reportService.getRegulatoryReturns();
          break;
        case 'actuarial-valuation':
          res = await reportService.getActuarialValuation(filters);
          break;
        case 'lapse-analysis':
          res = await reportService.getLapseAnalysis(filters);
          break;
        case 'management-dashboard':
          res = await reportService.getManagementDashboard();
          break;
        case 'commission-statement':
          res = await reportService.getCommissionStatement(filters);
          break;
        case 'premium-statement':
          res = await reportService.getPremiumStatement(filters);
          break;
      }
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to generate report');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setStatus('ALL');
    loadReport();
  }, [reportType]);

  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();
    if (reportType === 'commission-statement') {
      const polRows = (data.policyWise || []).map(({ hierarchyLines, ...rest }: any) => rest);
      const agRows = (data.agentWise || []).map(({ policyLines, ...rest }: any) => rest);
      if (polRows.length > 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(polRows), 'PolicyWise_Statement');
      }
      if (agRows.length > 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(agRows), 'AgentWise_Hierarchy');
      }
    } else if (reportType === 'premium-statement') {
      if (data.rows && data.rows.length > 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.rows), 'Premium_Statement');
      }
      if (data.policySummary && data.policySummary.length > 0) {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.policySummary), 'Policy_Summary');
      }
    } else {
      const rows =
        data.rows ||
        data.formL1 ||
        data.productPerformance ||
        [];
      if (rows.length > 0) {
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'ReportData');
      }
    }
    if (data.byProduct && data.byProduct.length > 0) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.byProduct), 'ByProduct');
    }
    if (data.glReconciliation && data.glReconciliation.length > 0) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.glReconciliation), 'GL_Summary');
    }
    if (wb.SheetNames.length === 0) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([data.summary || data.kpis || {}]), 'Summary');
    }
    XLSX.writeFile(wb, `KINS_${reportType}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const activeMeta = REPORT_TABS.find((t) => t.key === reportType) || REPORT_TABS[0];
  const ActiveIcon = activeMeta.icon;
  const showFilters = !['regulatory-returns', 'management-dashboard'].includes(reportType);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4 print:shadow-none print:border-none">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <ActiveIcon className="w-6 h-6 text-indigo-600" />
            {activeMeta.label}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            KINS Enterprise Life Insurance Core Reporting Suite · Live Oracle 19c Data · Generated {new Date().toLocaleDateString()}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            onClick={loadReport}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={handleExportExcel}
            disabled={!data}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
          >
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      {/* Quick Switcher Pills */}
      <div className="flex flex-wrap gap-1.5 bg-white p-2 rounded-xl border border-slate-200 shadow-sm print:hidden">
        {REPORT_TABS.map((t) => {
          const Icon = t.icon;
          const active = t.key === reportType;
          return (
            <button
              key={t.key}
              onClick={() => navigate(`/reports/${t.key}`)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      {showFilters && (
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-end gap-3 print:hidden">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 mr-1">
            <Filter className="w-4 h-4 text-indigo-500" /> Filters:
          </div>
          {!['actuarial-valuation', 'lapse-analysis', 'premium-statement'].includes(reportType) && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">From Date</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">To Date</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </>
          )}
          {reportType === 'premium-statement' && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">As Of Date</label>
                <input
                  type="date"
                  value={asOfDate}
                  onChange={(e) => setAsOfDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Policy No</label>
                <input
                  type="text"
                  placeholder="e.g. POL-20261128-0022"
                  value={polNoFilter}
                  onChange={(e) => setPolNoFilter(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') loadReport(); }}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Payment Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">All (Paid & Unpaid)</option>
                  <option value="PAID">Paid Only</option>
                  <option value="UNPAID">Unpaid / Overdue Only</option>
                </select>
              </div>
            </>
          )}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Line of Business</label>
            <select
              value={lob}
              onChange={(e) => setLob(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">All (IL + GL)</option>
              <option value="IL">Individual Life (IL)</option>
              <option value="GL">Group Life (GL)</option>
            </select>
          </div>
          {reportType === 'commission-statement' && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Channel</label>
                <select
                  value={channelCode}
                  onChange={(e) => setChannelCode(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">All Channels</option>
                  <option value="AGENT">Agent (Hierarchy)</option>
                  <option value="BROKER">Broker</option>
                  <option value="BANCASSURANCE">Bancassurance</option>
                  <option value="CORPORATE_AGENCY">Corporate Agency</option>
                  <option value="DIRECT_SALES">Direct Sales</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">All Status</option>
                  <option value="CALCULATED">Calculated</option>
                  <option value="APPROVED">Approved</option>
                  <option value="PAID">Paid</option>
                </select>
              </div>
            </>
          )}
          <button
            onClick={loadReport}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
          >
            Apply Filters
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {loading && !data && (
        <div className="bg-white p-12 rounded-xl border border-slate-200 text-center text-slate-500 text-sm">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
          Generating live report from Oracle...
        </div>
      )}

      {/* ================================================================= */}
      {/* 1. PROPOSAL REGISTER                                              */}
      {/* ================================================================= */}
      {reportType === 'proposal-register' && data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <KpiCard title="Total Proposals" value={data.summary.totalProposals} sub={`IL: ${data.summary.ilCount} | GL: ${data.summary.glCount}`} />
            <KpiCard title="Approved / Issued" value={data.summary.approvedCount} color="text-emerald-700" />
            <KpiCard title="Pending / UW" value={data.summary.pendingCount} color="text-amber-700" />
            <KpiCard title="Total Sum Assured" value={`OMR ${fmt(data.summary.totalSumAssured, 0)}`} color="text-indigo-700" />
            <KpiCard title="Total Annual Prem" value={`OMR ${fmt(data.summary.totalAnnualPremium)}`} color="text-slate-900" />
          </div>
          <ReportTable
            headers={['LOB', 'Proposal / Quote No', 'Date', 'Applicant / Corporate', 'Product', 'Sum Assured', 'Annual Prem', 'Mode', 'FPR', 'Status']}
            rows={(data.rows || []).map((r: any) => [
              <LobBadge lob={r.LOB_TYPE} />,
              <span className="font-mono font-bold text-indigo-700">{r.REF_NO}</span>,
              r.PROP_DATE,
              r.APPLICANT_NAME,
              `${r.PROD_CODE} — ${r.PROD_NAME}`,
              <span className="font-mono">{fmt(r.SUM_ASSURED)}</span>,
              <span className="font-mono font-semibold">{fmt(r.ANNUAL_PREMIUM)}</span>,
              r.PAY_FREQ,
              r.FPR_STATUS,
              <StatusBadge status={r.STATUS} />
            ])}
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. POLICY REGISTER                                                */}
      {/* ================================================================= */}
      {reportType === 'policy-register' && data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <KpiCard title="Total Policies" value={data.summary.totalPolicies} sub={`IL: ${data.summary.ilCount} | GL: ${data.summary.glCount}`} />
            <KpiCard title="In-Force Policies" value={data.summary.inForceCount} color="text-emerald-700" />
            <KpiCard title="Total Lives Covered" value={data.summary.totalLivesCovered} color="text-indigo-700" />
            <KpiCard title="Total Sum Assured" value={`OMR ${fmt(data.summary.totalSumAssured, 0)}`} color="text-indigo-700" />
            <KpiCard title="Annualized Premium" value={`OMR ${fmt(data.summary.totalAnnualPremium)}`} color="text-emerald-700" />
          </div>
          <ReportTable
            headers={['LOB', 'Policy No', 'Insured / Corporate', 'Product', 'Inception', 'Maturity', 'Lives', 'Sum Assured', 'Annual Prem', 'Status']}
            rows={(data.rows || []).map((r: any) => [
              <LobBadge lob={r.LOB_TYPE} />,
              <span className="font-mono font-bold text-indigo-700">{r.POL_NO}</span>,
              r.INSURED_NAME,
              `${r.PROD_CODE} — ${r.PROD_NAME}`,
              r.INCEPTION_DATE,
              r.MATURITY_DATE || '—',
              r.MEMBER_COUNT,
              <span className="font-mono">{fmt(r.SUM_ASSURED)}</span>,
              <span className="font-mono font-semibold">{fmt(r.ANNUAL_PREMIUM)}</span>,
              <StatusBadge status={r.STATUS} />
            ])}
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* 3. CLAIMS REGISTER                                                */}
      {/* ================================================================= */}
      {reportType === 'claims-register' && data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <KpiCard title="Total Claims" value={data.summary.totalClaims} sub={`Pending: ${data.summary.intimatedCount}`} />
            <KpiCard title="Settled Claims" value={data.summary.settledCount} color="text-emerald-700" />
            <KpiCard title="Total Claimed" value={`OMR ${fmt(data.summary.totalClaimed)}`} color="text-slate-900" />
            <KpiCard title="Claims Reserve" value={`OMR ${fmt(data.summary.totalReserve)}`} color="text-amber-700" />
            <KpiCard title="Total Settled" value={`OMR ${fmt(data.summary.totalSettled)}`} color="text-emerald-700" />
          </div>
          <ReportTable
            headers={['Claim No', 'LOB', 'Policy No', 'Insured', 'Claim Type', 'Loss Date', 'Claimed Amt', 'Assessed Amt', 'Settled Amt', 'GL Voucher', 'Status']}
            rows={(data.rows || []).map((r: any) => [
              <span className="font-mono font-bold text-indigo-700">{r.CLAIM_NO}</span>,
              <LobBadge lob={r.LOB_TYPE} />,
              <span className="font-mono">{r.POL_NO}</span>,
              r.INSURED_NAME,
              r.CLAIM_TYPE,
              r.DATE_OF_LOSS,
              <span className="font-mono">{fmt(r.CLAIMED_AMOUNT)}</span>,
              <span className="font-mono">{fmt(r.ASSESSED_AMOUNT)}</span>,
              <span className="font-mono font-bold text-emerald-700">{fmt(r.SETTLED_AMOUNT)}</span>,
              <span className="font-mono text-[11px]">{r.GL_VOUCHER_NO || '—'}</span>,
              <StatusBadge status={r.STATUS} />
            ])}
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* 4. REGULATORY RETURNS (CMA / STATUTORY FORMS L-1 & L-2)           */}
      {/* ================================================================= */}
      {reportType === 'regulatory-returns' && data && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <KpiCard title="Gross Written Prem" value={`OMR ${fmt(data.summary.totalGwp)}`} color="text-indigo-700" />
            <KpiCard title="RI Ceded Premium" value={`OMR ${fmt(data.summary.totalRiCeded)}`} color="text-amber-700" />
            <KpiCard title="Net Retained Prem" value={`OMR ${fmt(data.summary.totalNetPrem)}`} color="text-emerald-700" />
            <KpiCard title="Req. Solvency Margin" value={`OMR ${fmt(data.summary.requiredSolvencyMargin)}`} />
            <KpiCard title="Solvency Ratio" value={`${data.summary.solvencyRatioPct}%`} color="text-emerald-700" sub="Min Statutory: 150%" />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 font-bold text-sm text-slate-800">
              Form L-1: Statutory Revenue & Technical Account by Line of Business & Product (As of {data.reportingDate})
            </div>
            <ReportTable
              headers={['LOB', 'Product', 'Policies', 'Gross SA', 'GWP', 'RI Ceded Prem', 'Net Retained Prem', 'Commission', 'Claims Incurred', 'Net Tech Result']}
              rows={(data.formL1 || []).map((r: any) => [
                <LobBadge lob={r.LOB_TYPE} />,
                `${r.PROD_CODE} — ${r.PROD_NAME}`,
                r.POLICY_COUNT,
                <span className="font-mono">{fmt(r.GROSS_SUM_ASSURED, 0)}</span>,
                <span className="font-mono">{fmt(r.GROSS_WRITTEN_PREMIUM)}</span>,
                <span className="font-mono text-amber-700">{fmt(r.RI_CEDED_PREMIUM)}</span>,
                <span className="font-mono font-semibold">{fmt(r.NET_RETAINED_PREMIUM)}</span>,
                <span className="font-mono">{fmt(r.COMMISSION_INCURRED)}</span>,
                <span className="font-mono text-rose-700">{fmt(r.CLAIMS_INCURRED)}</span>,
                <span className={`font-mono font-bold ${r.NET_TECHNICAL_RESULT >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {fmt(r.NET_TECHNICAL_RESULT)}
                </span>
              ])}
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 font-bold text-sm text-slate-800">
              Form L-2: General Ledger Control & Trial Balance Reconciliation (T_GL_JOURNAL_ENTRY)
            </div>
            <ReportTable
              headers={['Transaction Source', 'Vouchers Posted', 'Total Debit (OMR)', 'Total Credit (OMR)', 'Balance Status']}
              rows={(data.glReconciliation || []).map((g: any) => [
                <span className="font-bold text-slate-800">{g.TXN_SOURCE}</span>,
                g.VOUCHER_COUNT,
                <span className="font-mono">{fmt(g.TOTAL_DEBIT)}</span>,
                <span className="font-mono">{fmt(g.TOTAL_CREDIT)}</span>,
                Math.abs(Number(g.TOTAL_DEBIT) - Number(g.TOTAL_CREDIT)) < 0.05 ? (
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">BALANCED</span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800">VARIANCE</span>
                )
              ])}
            />
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 5. ACTUARIAL VALUATION REPORTS                                    */}
      {/* ================================================================= */}
      {reportType === 'actuarial-valuation' && data && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <KpiCard title="Valued Policies" value={data.summary.totalPolicies} sub={`Basis: ${data.summary.discountRatePct}% | ${data.summary.mortalityTable}`} />
            <KpiCard title="Gross Math Reserve" value={`OMR ${fmt(data.summary.totalGrossReserve)}`} color="text-indigo-700" />
            <KpiCard title="Net Math Reserve" value={`OMR ${fmt(data.summary.totalNetReserve)}`} color="text-emerald-700" />
            <KpiCard title="Net Sum at Risk" value={`OMR ${fmt(data.summary.totalNsar, 0)}`} color="text-amber-700" />
            <KpiCard title="Expected Annual Claims" value={`OMR ${fmt(data.summary.totalExpectedClaims)}`} color="text-rose-700" />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 font-bold text-sm text-slate-800">
              Product-wise Actuarial Reserve Summary (Valuation Date: {data.summary.valuationDate})
            </div>
            <ReportTable
              headers={['LOB', 'Product', 'Policies', 'Total SA', 'Annual Prem', 'Gross Reserve', 'Net Reserve', 'Net Sum at Risk', 'Expected Claims']}
              rows={(data.byProduct || []).map((p: any) => [
                <LobBadge lob={p.LOB_TYPE} />,
                `${p.PROD_CODE} — ${p.PROD_NAME}`,
                p.POLICY_COUNT,
                <span className="font-mono">{fmt(p.TOTAL_SA, 0)}</span>,
                <span className="font-mono">{fmt(p.TOTAL_PREM)}</span>,
                <span className="font-mono font-bold text-indigo-700">{fmt(p.GROSS_RESERVE)}</span>,
                <span className="font-mono font-bold text-emerald-700">{fmt(p.NET_RESERVE)}</span>,
                <span className="font-mono">{fmt(p.NET_SUM_AT_RISK, 0)}</span>,
                <span className="font-mono text-rose-700">{fmt(p.EXPECTED_CLAIMS)}</span>
              ])}
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 font-bold text-sm text-slate-800">
              Policy-level Actuarial Valuation Schedule
            </div>
            <ReportTable
              headers={['LOB', 'Policy No', 'Insured', 'Age', 'Rem Term', 'Sum Assured', 'qx (‰)', 'UPR', 'Gross Reserve', 'Net Reserve', 'NSAR']}
              rows={(data.rows || []).map((r: any) => [
                <LobBadge lob={r.LOB_TYPE} />,
                <span className="font-mono font-bold text-indigo-700">{r.POL_NO}</span>,
                r.INSURED_NAME,
                r.ATTAINED_AGE,
                `${r.REMAINING_TERM}y`,
                <span className="font-mono">{fmt(r.SUM_ASSURED, 0)}</span>,
                r.QX_PER_MILLE,
                <span className="font-mono">{fmt(r.UPR)}</span>,
                <span className="font-mono font-semibold text-indigo-700">{fmt(r.GROSS_MATH_RESERVE)}</span>,
                <span className="font-mono font-bold text-emerald-700">{fmt(r.NET_MATH_RESERVE)}</span>,
                <span className="font-mono">{fmt(r.NET_SUM_AT_RISK, 0)}</span>
              ])}
            />
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 6. LAPSE ANALYSIS & PERSISTENCY                                   */}
      {/* ================================================================= */}
      {reportType === 'lapse-analysis' && data && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <KpiCard title="Persistency Rate" value={`${data.summary.persistencyRatePct}%`} color="text-emerald-700" sub={`${data.summary.persistentCount} of ${data.summary.totalPolicies} policies`} />
            <KpiCard title="Lapse / Surrender Rate" value={`${data.summary.lapseRatePct}%`} color="text-rose-700" sub={`Lapsed: ${data.summary.lapsedCount} | Surr: ${data.summary.surrenderedCount}`} />
            <KpiCard title="Grace Period (At Risk)" value={data.summary.graceCount} color="text-amber-700" />
            <KpiCard title="Persistent Premium" value={`OMR ${fmt(data.summary.persistentPremium)}`} color="text-emerald-700" />
            <KpiCard title="Lapsed Premium Lost" value={`OMR ${fmt(data.summary.lapsedPremium)}`} color="text-rose-700" />
          </div>

          {data.byFrequency && data.byFrequency.length > 0 && (
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="text-sm font-bold text-slate-800 mb-3">Persistency & Lapse Distribution by Payment Frequency</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.byFrequency}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="PAY_FREQ" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="PERSISTENT" name="Persistent" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="GRACE" name="Grace Period" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="LAPSED" name="Lapsed" fill="#ef4444" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="SURRENDERED" name="Surrendered" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <ReportTable
            headers={['LOB', 'Policy No', 'Insured', 'Product', 'Mode', 'Next Due Date', 'Days Overdue', 'Annual Prem', 'Policy Status', 'Persistency Bucket']}
            rows={(data.rows || []).map((r: any) => [
              <LobBadge lob={r.LOB_TYPE} />,
              <span className="font-mono font-bold text-indigo-700">{r.POL_NO}</span>,
              r.INSURED_NAME,
              r.PROD_CODE,
              r.PAY_FREQ,
              r.NEXT_DUE_DATE || '—',
              <span className={r.DAYS_OVERDUE > 0 ? 'font-bold text-rose-600' : 'text-slate-500'}>{r.DAYS_OVERDUE}d</span>,
              <span className="font-mono">{fmt(r.ANNUAL_PREMIUM)}</span>,
              <StatusBadge status={r.POL_STATUS} />,
              <StatusBadge status={r.PERSISTENCY_BUCKET} />
            ])}
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* 7. MANAGEMENT DASHBOARDS                                          */}
      {/* ================================================================= */}
      {reportType === 'management-dashboard' && data && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <KpiCard title="Gross Written Premium" value={`OMR ${fmt(data.kpis.grossWrittenPremium)}`} color="text-indigo-700" sub={`Net Retained: OMR ${fmt(data.kpis.netRetainedPremium)}`} />
            <KpiCard title="Total In-Force Sum Assured" value={`OMR ${fmt(data.kpis.totalInForceSa, 0)}`} color="text-slate-900" sub={`${data.kpis.totalPolicies} Policies | ${data.kpis.totalLivesCovered} Lives`} />
            <KpiCard title="Persistency & Conversion" value={`${data.kpis.persistencyRatePct}%`} color="text-emerald-700" sub={`Proposal Conversion: ${data.kpis.conversionRatePct}%`} />
            <KpiCard title="Solvency Ratio" value={`${data.kpis.solvencyRatioPct}%`} color="text-emerald-700" sub={`Loss Ratio: ${data.kpis.lossRatioPct}% | RI Ceded: ${data.kpis.riCessionPct}%`} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* GWP vs Net Retained by Product */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="text-sm font-bold text-slate-800 mb-3">Product-wise Gross Written vs Net Retained Premium (OMR)</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.productPerformance || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="PROD_CODE" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="GROSS_WRITTEN_PREMIUM" name="GWP" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="NET_RETAINED_PREMIUM" name="Net Retained" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="COMMISSION_INCURRED" name="Commission" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* LOB Premium Split Pie */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="text-sm font-bold text-slate-800 mb-3">Individual Life vs Group Life Premium Mix</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.lobSplit || []}
                      dataKey="premium"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={95}
                      label={(entry: any) => `${entry.name}: OMR ${fmt(entry.premium, 0)}`}
                    >
                      {(data.lobSplit || []).map((_: any, idx: number) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: any) => `OMR ${fmt(val)}`} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Commission by Channel */}
          {data.commissionByChannel && data.commissionByChannel.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 font-bold text-sm text-slate-800">
                Distribution Channel Commission Performance
              </div>
              <ReportTable
                headers={['Channel', 'Policies', 'Direct Commission (OMR)', 'Hierarchy ORC (OMR)', 'Total Commission (OMR)']}
                rows={data.commissionByChannel.map((c: any) => [
                  <span className="font-bold text-indigo-700">{c.CHANNEL_CODE}</span>,
                  c.POLICY_COUNT,
                  <span className="font-mono">{fmt(c.DIRECT_COMM)}</span>,
                  <span className="font-mono text-amber-700">{fmt(c.ORC_COMM)}</span>,
                  <span className="font-mono font-bold text-slate-900">{fmt(c.TOTAL_COMM)}</span>
                ])}
              />
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 8. COMMISSION STATEMENT (1. Policy-wise & 2. Agent-wise Hierarchy) */}
      {/* ================================================================= */}
      {reportType === 'commission-statement' && data && (
        <div className="space-y-4">
          {/* KPI Summary Row */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <KpiCard
              title="Commissioned Policies"
              value={data.summary.totalPolicies}
              sub={`Approved: ${data.summary.approvedCount} | Recipients: ${data.summary.uniqueRecipients}`}
            />
            <KpiCard
              title="Total Policy Premium"
              value={`OMR ${fmt(data.summary.totalPolicyPremium, 3)}`}
            />
            <KpiCard
              title="Direct Commission"
              value={`OMR ${fmt(data.summary.totalDirectComm, 3)}`}
              color="text-indigo-700"
            />
            <KpiCard
              title="Hierarchy ORC"
              value={`OMR ${fmt(data.summary.totalOverrideComm, 3)}`}
              color="text-amber-700"
            />
            <KpiCard
              title="Total Commission Payable"
              value={`OMR ${fmt(data.summary.totalCommission, 3)}`}
              color="text-emerald-700"
            />
          </div>

          {/* 2-Way Statement Mode Toggle */}
          <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm inline-flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => {
                setCommViewMode('policy');
                setExpandedCommKey(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition ${
                commViewMode === 'policy'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <FileText className="w-4 h-4" />
              1. Policy-wise Commission Statement ({(data.policyWise || []).length})
            </button>
            <button
              type="button"
              onClick={() => {
                setCommViewMode('agent');
                setExpandedCommKey(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition ${
                commViewMode === 'agent'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Users className="w-4 h-4" />
              2. Agent-wise Statement with Hierarchy ({(data.agentWise || []).length})
            </button>
          </div>

          {/* MODE 1: POLICY-WISE COMMISSION STATEMENT */}
          {commViewMode === 'policy' && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800">
                  Policy-wise Commission Statement (Click any policy to expand Agent / Hierarchy split)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 text-left w-8"></th>
                      <th className="px-3 py-2.5 text-left">Comm No / Date</th>
                      <th className="px-3 py-2.5 text-left">LOB / Policy No</th>
                      <th className="px-3 py-2.5 text-left">Insured & Product</th>
                      <th className="px-3 py-2.5 text-left">Channel / Writing Producer</th>
                      <th className="px-3 py-2.5 text-right">Policy Prem</th>
                      <th className="px-3 py-2.5 text-right">Direct Comm</th>
                      <th className="px-3 py-2.5 text-right">Hierarchy ORC</th>
                      <th className="px-3 py-2.5 text-right">Total Comm (%)</th>
                      <th className="px-3 py-2.5 text-center">Status / GL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data.policyWise || []).map((p: any) => {
                      const key = `pol-${p.COMM_ID}`;
                      const isExp = expandedCommKey === key;
                      return (
                        <React.Fragment key={key}>
                          <tr
                            onClick={() => setExpandedCommKey(isExp ? null : key)}
                            className="hover:bg-indigo-50/40 cursor-pointer"
                          >
                            <td className="px-3 py-2.5 text-slate-500">
                              {isExp ? <ChevronDown className="w-4 h-4 text-indigo-600" /> : <ChevronRight className="w-4 h-4" />}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-mono font-bold text-indigo-700">{p.COMM_NO}</div>
                              <div className="text-[10px] text-slate-500">{p.COMM_DATE} ({p.PREM_TYPE})</div>
                            </td>
                            <td className="px-3 py-2.5">
                              <LobBadge lob={p.LOB_TYPE} />
                              <span className="ml-1.5 font-mono font-bold text-slate-800">{p.POL_NO}</span>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-slate-800">{p.INSURED_NAME}</div>
                              <div className="text-[11px] text-slate-500">{p.PROD_CODE} — {p.PROD_NAME}</div>
                            </td>
                            <td className="px-3 py-2.5">
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px]">
                                {p.CHANNEL_CODE}
                              </span>
                              <div className="text-[11px] text-slate-700 mt-0.5">
                                {p.INTERMEDIARY_CODE} — {p.INTERMEDIARY_NAME}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono">{fmt(p.POLICY_PREMIUM, 3)}</td>
                            <td className="px-3 py-2.5 text-right font-mono text-indigo-700">{fmt(p.DIRECT_COMM_AMOUNT, 3)}</td>
                            <td className="px-3 py-2.5 text-right font-mono text-amber-700">{fmt(p.OVERRIDE_COMM_AMOUNT, 3)}</td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-700">
                              {fmt(p.TOTAL_COMM_AMOUNT, 3)}
                              <span className="text-[10px] text-slate-500 ml-1">({fmt(p.TOTAL_COMM_PCT, 2)}%)</span>
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <StatusBadge status={p.COMM_STATUS} />
                              {p.GL_VOUCHER_NO && (
                                <div className="text-[10px] font-mono text-emerald-700 mt-0.5">{p.GL_VOUCHER_NO}</div>
                              )}
                            </td>
                          </tr>
                          {isExp && (
                            <tr className="bg-slate-50/90">
                              <td colSpan={10} className="px-6 py-3 border-t border-b border-indigo-100">
                                <div className="text-[11px] font-bold uppercase text-indigo-800 mb-2">
                                  Hierarchy & Cover Distribution for {p.POL_NO} ({p.COMM_NO})
                                </div>
                                <table className="w-full text-[11px] bg-white border border-slate-200 rounded-lg overflow-hidden">
                                  <thead className="bg-slate-100 text-slate-600 uppercase">
                                    <tr>
                                      <th className="px-3 py-1.5 text-left">Recipient</th>
                                      <th className="px-3 py-1.5 text-left">Hierarchy Level</th>
                                      <th className="px-3 py-1.5 text-left">Reports To</th>
                                      <th className="px-3 py-1.5 text-left">Cover / Scope</th>
                                      <th className="px-3 py-1.5 text-right">Base Prem</th>
                                      <th className="px-3 py-1.5 text-right">Rate %</th>
                                      <th className="px-3 py-1.5 text-right">Commission Amt</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {(p.hierarchyLines || []).map((l: any) => (
                                      <tr key={l.DETAIL_ID}>
                                        <td className="px-3 py-1.5 font-semibold text-slate-800">
                                          {l.INTERMEDIARY_CODE} — {l.INTERMEDIARY_NAME}
                                        </td>
                                        <td className="px-3 py-1.5">
                                          <span
                                            className={`px-2 py-0.5 rounded-full font-bold ${
                                              l.IS_OVERRIDE_YN === 'Y'
                                                ? 'bg-amber-100 text-amber-800'
                                                : 'bg-indigo-100 text-indigo-800'
                                            }`}
                                          >
                                            {l.HIERARCHY_LEVEL} {l.IS_OVERRIDE_YN === 'Y' ? '(ORC)' : '(Direct)'}
                                          </span>
                                        </td>
                                        <td className="px-3 py-1.5 text-slate-500">
                                          {l.PARENT_CODE ? `${l.PARENT_CODE} (${l.PARENT_NAME})` : 'Top Level'}
                                        </td>
                                        <td className="px-3 py-1.5 text-slate-600">
                                          {l.COVER_CODE ? `${l.COVER_CODE} — ${l.COVER_NAME}` : l.COVER_NAME || 'Product Default'}
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-mono">{fmt(l.BASE_PREMIUM, 3)}</td>
                                        <td className="px-3 py-1.5 text-right font-bold">{fmt(l.COMM_PCT, 2)}%</td>
                                        <td className="px-3 py-1.5 text-right font-mono font-bold text-indigo-700">
                                          {fmt(l.COMM_AMOUNT, 3)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                    {(data.policyWise || []).length === 0 && (
                      <tr>
                        <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                          No policy commission records found for the selected filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MODE 2: AGENT-WISE COMMISSION STATEMENT WITH HIERARCHY */}
          {commViewMode === 'agent' && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800">
                  Agent / Intermediary-wise Commission Statement with Reporting Hierarchy (Click any row to view contributing policies)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 text-left w-8"></th>
                      <th className="px-3 py-2.5 text-left">Agent / Intermediary</th>
                      <th className="px-3 py-2.5 text-left">Channel & Level</th>
                      <th className="px-3 py-2.5 text-left">Hierarchy Chain (Upline → Self)</th>
                      <th className="px-3 py-2.5 text-center">Policies</th>
                      <th className="px-3 py-2.5 text-right">Direct Comm</th>
                      <th className="px-3 py-2.5 text-right">Override (ORC)</th>
                      <th className="px-3 py-2.5 text-right">Total Earned</th>
                      <th className="px-3 py-2.5 text-right">Approved / Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data.agentWise || []).map((a: any) => {
                      const key = `ag-${a.INTERMEDIARY_ID}`;
                      const isExp = expandedCommKey === key;
                      return (
                        <React.Fragment key={key}>
                          <tr
                            onClick={() => setExpandedCommKey(isExp ? null : key)}
                            className="hover:bg-indigo-50/40 cursor-pointer"
                          >
                            <td className="px-3 py-2.5 text-slate-500">
                              {isExp ? <ChevronDown className="w-4 h-4 text-indigo-600" /> : <ChevronRight className="w-4 h-4" />}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-bold text-slate-900">{a.INTERMEDIARY_CODE}</div>
                              <div className="text-[11px] text-slate-600">{a.INTERMEDIARY_NAME}</div>
                            </td>
                            <td className="px-3 py-2.5">
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px]">
                                {a.CHANNEL_CODE}
                              </span>
                              <div className="text-[11px] font-semibold text-slate-700 mt-0.5">{a.HIERARCHY_LEVEL}</div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-mono text-[11px] text-indigo-800 font-semibold">
                                {a.HIERARCHY_PATH}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {a.PARENT_CODE ? `Reports to: ${a.PARENT_CODE} (${a.PARENT_NAME})` : 'Top-level Principal'}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-center font-bold text-slate-800">{a.POLICY_COUNT}</td>
                            <td className="px-3 py-2.5 text-right font-mono text-indigo-700">
                              {fmt(a.DIRECT_COMM_AMOUNT, 3)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-amber-700">
                              {fmt(a.OVERRIDE_COMM_AMOUNT, 3)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-700">
                              OMR {fmt(a.TOTAL_EARNED_COMM, 3)}
                            </td>
                            <td className="px-3 py-2.5 text-right text-[11px]">
                              <div className="text-emerald-700 font-mono">App: {fmt(a.APPROVED_COMM_AMOUNT, 3)}</div>
                              {Number(a.PENDING_COMM_AMOUNT) > 0 && (
                                <div className="text-amber-700 font-mono">Pend: {fmt(a.PENDING_COMM_AMOUNT, 3)}</div>
                              )}
                            </td>
                          </tr>
                          {isExp && (
                            <tr className="bg-slate-50/90">
                              <td colSpan={9} className="px-6 py-3 border-t border-b border-indigo-100">
                                <div className="text-[11px] font-bold uppercase text-indigo-800 mb-2">
                                  Policy-wise Commission Statement Lines for {a.INTERMEDIARY_CODE} — {a.INTERMEDIARY_NAME}
                                </div>
                                <table className="w-full text-[11px] bg-white border border-slate-200 rounded-lg overflow-hidden">
                                  <thead className="bg-slate-100 text-slate-600 uppercase">
                                    <tr>
                                      <th className="px-3 py-1.5 text-left">Comm No / Date</th>
                                      <th className="px-3 py-1.5 text-left">Policy No</th>
                                      <th className="px-3 py-1.5 text-left">Insured</th>
                                      <th className="px-3 py-1.5 text-left">Cover / Basis</th>
                                      <th className="px-3 py-1.5 text-center">Type</th>
                                      <th className="px-3 py-1.5 text-right">Base Prem</th>
                                      <th className="px-3 py-1.5 text-right">Rate %</th>
                                      <th className="px-3 py-1.5 text-right">Earned Comm</th>
                                      <th className="px-3 py-1.5 text-center">Status / GL</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {(a.policyLines || []).map((pl: any, idx: number) => (
                                      <tr key={idx}>
                                        <td className="px-3 py-1.5 font-mono">
                                          <div className="font-bold text-indigo-700">{pl.COMM_NO}</div>
                                          <div className="text-[10px] text-slate-400">{pl.COMM_DATE}</div>
                                        </td>
                                        <td className="px-3 py-1.5 font-mono font-bold">
                                          <LobBadge lob={pl.LOB_TYPE} /> <span className="ml-1">{pl.POL_NO}</span>
                                        </td>
                                        <td className="px-3 py-1.5">{pl.INSURED_NAME}</td>
                                        <td className="px-3 py-1.5 text-slate-600">{pl.COVER_NAME}</td>
                                        <td className="px-3 py-1.5 text-center">
                                          <span
                                            className={`px-2 py-0.5 rounded-full font-bold ${
                                              pl.IS_OVERRIDE_YN === 'Y'
                                                ? 'bg-amber-100 text-amber-800'
                                                : 'bg-indigo-100 text-indigo-800'
                                            }`}
                                          >
                                            {pl.IS_OVERRIDE_YN === 'Y' ? 'ORC' : 'DIRECT'}
                                          </span>
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-mono">{fmt(pl.BASE_PREMIUM, 3)}</td>
                                        <td className="px-3 py-1.5 text-right font-bold">{fmt(pl.COMM_PCT, 2)}%</td>
                                        <td className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700">
                                          {fmt(pl.COMM_AMOUNT, 3)}
                                        </td>
                                        <td className="px-3 py-1.5 text-center">
                                          <StatusBadge status={pl.COMM_STATUS} />
                                          {pl.GL_VOUCHER_NO && (
                                            <div className="text-[10px] font-mono text-emerald-700">{pl.GL_VOUCHER_NO}</div>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                    {(data.agentWise || []).length === 0 && (
                      <tr>
                        <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                          No agent/intermediary commission records found for the selected filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
      {/* ================================================================= */}
      {/* 9. PREMIUM STATEMENT (Paid & Unpaid as of Today by MAX(Paid, Due)) */}
      {/* ================================================================= */}
      {reportType === 'premium-statement' && data && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <KpiCard
              title="Statement As Of"
              value={data.asOfDate}
              sub={`${data.summary.totalPolicies} Policies | ${data.summary.totalRecords} Dues`}
            />
            <KpiCard
              title="Paid Installments"
              value={data.summary.paidCount}
              color="text-emerald-700"
              sub={`OMR ${fmt(data.summary.totalPaidAmount, 2)}`}
            />
            <KpiCard
              title="Unpaid / Overdue Dues"
              value={data.summary.unpaidCount}
              color="text-rose-700"
              sub={`OMR ${fmt(data.summary.totalUnpaidAmount, 2)}`}
            />
            <KpiCard
              title="Total Paid Premium"
              value={`OMR ${fmt(data.summary.totalPaidAmount, 2)}`}
              color="text-emerald-700"
            />
            <KpiCard
              title="Collection Efficiency"
              value={`${data.summary.collectionPct}%`}
              color="text-indigo-700"
              sub="By Max(Paid Date, Due Date)"
            />
          </div>

          {/* Policy-wise Paid vs Unpaid Summary */}
          {data.policySummary && data.policySummary.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 font-bold text-sm text-slate-800">
                Policy-wise Premium Summary (As of {data.asOfDate})
              </div>
              <ReportTable
                headers={['LOB', 'Policy No', 'Life Assured', 'Product', 'Mode', 'Paid Dues', 'Unpaid Dues', 'Paid Amount (OMR)', 'Unpaid Balance (OMR)', 'Max(Paid / Due Date)']}
                rows={data.policySummary.map((p: any) => [
                  <LobBadge lob={p.LOB_TYPE || 'IL'} />,
                  <span className="font-mono font-bold text-indigo-700">{p.POL_NO}</span>,
                  p.INSURED_NAME,
                  `${p.PROD_CODE} — ${p.PROD_NAME}`,
                  p.PAY_FREQ,
                  <span className="font-bold text-emerald-700">{p.PAID_COUNT}</span>,
                  <span className={p.UNPAID_COUNT > 0 ? 'font-bold text-rose-700' : 'text-slate-400'}>{p.UNPAID_COUNT}</span>,
                  <span className="font-mono font-bold text-emerald-700">{fmt(p.PAID_AMOUNT, 2)}</span>,
                  <span className="font-mono font-bold text-rose-700">{fmt(p.UNPAID_AMOUNT, 2)}</span>,
                  <span className="font-mono font-bold text-slate-800">{p.MAX_DATE}</span>
                ])}
              />
            </div>
          )}

          {/* Detailed Paid & Unpaid Premium Statement */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 font-bold text-sm text-slate-800">
              Detailed Paid &amp; Unpaid Premium Statement — Sorted by Max(Paid Date, Due Date) Descending
            </div>
            <ReportTable
              headers={['LOB', 'Policy No', 'Insured', 'Inst #', 'Type', 'Scheduled Due Date', 'Paid Date', 'Max(Due / Paid Date)', 'Installment (OMR)', 'Paid Amt (OMR)', 'Unpaid Bal (OMR)', 'Receipt / GL Voucher', 'Status']}
              rows={(data.rows || []).map((r: any) => [
                <LobBadge lob={r.LOB_TYPE || 'IL'} />,
                <span className="font-mono font-bold text-indigo-700">{r.POL_NO}</span>,
                r.INSURED_NAME,
                <span className="font-mono font-semibold">#{r.INSTALLMENT_NO}/{r.TOTAL_INSTALLMENTS}</span>,
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${r.DUE_TYPE === 'FPR' ? 'bg-teal-100 text-teal-800' : 'bg-indigo-100 text-indigo-800'}`}>{r.DUE_TYPE}</span>,
                <span className="font-mono">{r.SCHEDULED_DATE}</span>,
                <span className="font-mono text-emerald-700 font-semibold">{r.PAID_DATE || '—'}</span>,
                <span className="font-mono font-bold text-indigo-800">{r.MAX_DATE}</span>,
                <span className="font-mono">{fmt(r.INSTALLMENT_AMOUNT, 2)}</span>,
                <span className="font-mono font-bold text-emerald-700">{fmt(r.PAID_AMOUNT, 2)}</span>,
                <span className={`font-mono font-bold ${r.UNPAID_AMOUNT > 0 ? 'text-rose-700' : 'text-slate-400'}`}>{fmt(r.UNPAID_AMOUNT, 2)}</span>,
                <span className="font-mono text-[11px]">{r.RECEIPT_NO ? `${r.RECEIPT_NO}${r.GL_VOUCHER_NO ? ` (${r.GL_VOUCHER_NO})` : ''}` : '—'}</span>,
                <StatusBadge status={r.STATEMENT_STATUS} />
              ])}
            />
          </div>
        </div>
      )}
    </div>
  );
};

// Reusable helper components
const KpiCard: React.FC<{ title: string; value: any; sub?: string; color?: string }> = ({
  title,
  value,
  sub,
  color = 'text-slate-900'
}) => (
  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">{title}</div>
    <div className={`text-xl font-bold mt-1 ${color}`}>{value}</div>
    {sub && <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>}
  </div>
);

const LobBadge: React.FC<{ lob: string }> = ({ lob }) => (
  <span
    className={`px-2 py-0.5 rounded text-[11px] font-bold ${
      lob === 'GL' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
    }`}
  >
    {lob}
  </span>
);

const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const s = String(status || '').toUpperCase();
  let cls = 'bg-slate-100 text-slate-700';
  if (['IN_FORCE', 'ACTIVE', 'APPROVED', 'SETTLED', 'PERSISTENT', 'ISSUED', 'CONVERTED'].includes(s)) {
    cls = 'bg-emerald-100 text-emerald-800';
  } else if (['PENDING', 'SUBMITTED', 'PENDING_UW', 'PENDING_APPROVAL', 'GRACE_PERIOD', 'UNDER_ASSESSMENT', 'FNOL_REGISTERED'].includes(s)) {
    cls = 'bg-amber-100 text-amber-800';
  } else if (['REJECTED', 'DECLINED', 'LAPSED', 'SURRENDERED'].includes(s)) {
    cls = 'bg-rose-100 text-rose-800';
  }
  return <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${cls}`}>{s.replace(/_/g, ' ')}</span>;
};

const ReportTable: React.FC<{ headers: string[]; rows: React.ReactNode[][] }> = ({ headers, rows }) => (
  <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
          <tr>
            {headers.map((h, i) => (
              <th key={i} className="px-3.5 py-2.5 text-left font-bold whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((cells, rIdx) => (
            <tr key={rIdx} className="hover:bg-slate-50/70">
              {cells.map((cell, cIdx) => (
                <td key={cIdx} className="px-3.5 py-2.5 text-slate-800 whitespace-nowrap">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={headers.length} className="px-4 py-8 text-center text-slate-400">
                No records found for the selected criteria.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </div>
);
