import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  ShieldAlert,
  FileBarChart2,
  Activity,
  RefreshCw,
  Download,
  ToggleLeft,
  ToggleRight,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Search
} from 'lucide-react';
import { auditService, AuditConfig } from '../services/auditService';
import { TablePagination, usePagination } from '../components/TablePagination';

const REPORT_OPTIONS = [
  { code: 'ALL', name: 'All Reports' },
  { code: 'PROPOSAL_REGISTER', name: 'Proposal Register' },
  { code: 'POLICY_REGISTER', name: 'Policy Register' },
  { code: 'CLAIMS_REGISTER', name: 'Claims Register' },
  { code: 'REGULATORY_RETURNS', name: 'Regulatory Returns' },
  { code: 'ACTUARIAL_VALUATION', name: 'Actuarial Valuation Reports' },
  { code: 'LAPSE_ANALYSIS', name: 'Lapse Analysis' },
  { code: 'MANAGEMENT_DASHBOARD', name: 'Management Dashboards' },
  { code: 'COMMISSION_STATEMENT', name: 'Commission Statement' },
  { code: 'PREMIUM_STATEMENT', name: 'Premium Statement (Paid & Unpaid)' }
];

const MODULE_OPTIONS = [
  'ALL',
  'AUTHENTICATION',
  'REPORTS',
  'PROPOSALS',
  'POLICIES',
  'ENDORSEMENTS',
  'GROUP_LIFE',
  'CLAIMS',
  'REINSURANCE',
  'COMMISSION',
  'POLICY_SERVICING',
  'USER_MANAGEMENT',
  'MENU_SETUP',
  'AUDIT_CONFIG'
];

export const AuditInfoPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'reports' | 'system'>('reports');
  const [config, setConfig] = useState<AuditConfig | null>(null);

  const [reportData, setReportData] = useState<any>(null);
  const [systemData, setSystemData] = useState<any>(null);
  const reportAuditPagination = usePagination<any>(reportData?.rows || [], 10);
  const systemAuditPagination = usePagination<any>(systemData?.rows || [], 10);

  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Report audit filters
  const [reportCode, setReportCode] = useState('ALL');
  const [runBy, setRunBy] = useState('');

  // System audit filters
  const [moduleName, setModuleName] = useState('ALL');
  const [sysUserId, setSysUserId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfg, rpt, sys] = await Promise.all([
        auditService.getConfig(),
        auditService.listReportAudits({
          reportCode,
          runBy: runBy || undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined
        }),
        auditService.listSystemAudits({
          moduleName,
          userId: sysUserId || undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined
        })
      ]);
      setConfig(cfg);
      setReportData(rpt);
      setSystemData(sys);
    } catch (err: any) {
      setError(err.message || 'Failed to load audit information');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [reportCode, moduleName]);

  const handleToggleAudit = async () => {
    if (!config) return;
    setToggling(true);
    setError(null);
    setNotice(null);
    try {
      const nextState = !config.enabled;
      const res = await auditService.setEnabled(nextState);
      setConfig(res.config);
      setNotice(res.message);
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to update STBL_SYS_PARAM');
    } finally {
      setToggling(false);
    }
  };

  const handleExportExcel = () => {
    const rows = activeTab === 'reports' ? reportData?.rows || [] : systemData?.rows || [];
    if (rows.length === 0) return;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), activeTab === 'reports' ? 'ReportAudit' : 'SystemAudit');
    XLSX.writeFile(wb, `KINS_${activeTab}_audit_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const isEnabled = config?.enabled ?? false;

  return (
    <div className="space-y-5">
      {/* Header + STBL_SYS_PARAM Control Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <ShieldAlert className="w-6 h-6 text-indigo-600" />
            Audit Information & Compliance Trail
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Tracks Report Executions (who ran, when, which report) and Full System Activity, controlled by{' '}
            <code className="px-1.5 py-0.5 rounded bg-slate-100 text-indigo-700 font-mono font-semibold">
              STBL_SYS_PARAM.AUDIT_LOG_ENABLED
            </code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* System Parameter Live Toggle */}
          <div
            className={`flex items-center gap-3 px-4 py-2 rounded-xl border ${
              isEnabled ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'
            }`}
          >
            <div className="text-xs">
              <div className="font-bold text-slate-800">
                STBL_SYS_PARAM:{' '}
                <span className={isEnabled ? 'text-emerald-700' : 'text-rose-700'}>
                  {isEnabled ? 'YES (Y)' : 'NO (N)'}
                </span>
              </div>
              <div className="text-[10px] text-slate-500">
                {isEnabled ? 'Storing & Displaying Audits' : 'Storing & Display Stopped'}
              </div>
            </div>
            <button
              type="button"
              disabled={toggling || !config}
              onClick={handleToggleAudit}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition ${
                isEnabled
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-slate-700 hover:bg-slate-800 text-white'
              }`}
              title="Toggle STBL_SYS_PARAM.AUDIT_LOG_ENABLED between Y and N"
            >
              {isEnabled ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
              {toggling ? 'Updating...' : isEnabled ? 'Disable (Set N)' : 'Enable (Set Y)'}
            </button>
          </div>

          <button
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          {isEnabled && (
            <button
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
            >
              <Download className="w-3.5 h-3.5" /> Export Excel
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* WHEN AUDIT_LOG_ENABLED = 'N' -> STOP STORING & DO NOT SHOW */}
      {config && !isEnabled ? (
        <div className="bg-white p-12 rounded-2xl border-2 border-dashed border-slate-300 text-center space-y-3">
          <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Audit Logging & Display Disabled</h2>
          <p className="text-sm text-slate-600 max-w-xl mx-auto">
            System parameter <code className="px-1.5 py-0.5 bg-slate-100 rounded font-mono font-bold">STBL_SYS_PARAM.AUDIT_LOG_ENABLED</code> is currently set to{' '}
            <strong className="text-rose-700">NO ({config.rawValue})</strong>.
            The system has stopped storing new Report & System Audit records and audit history display is suppressed.
          </p>
          <div className="pt-2">
            <button
              onClick={handleToggleAudit}
              disabled={toggling}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm"
            >
              <ToggleRight className="w-4 h-4" />
              Enable Audit Logging (Set STBL_SYS_PARAM = 'Y')
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-4 pt-2 rounded-t-xl">
            <button
              onClick={() => setActiveTab('reports')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition ${
                activeTab === 'reports'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileBarChart2 className="w-4 h-4" />
              Report Execution Audit ({reportData?.rows?.length || 0})
            </button>
            <button
              onClick={() => setActiveTab('system')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition ${
                activeTab === 'system'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Activity className="w-4 h-4" />
              Full System Audit Trail ({systemData?.rows?.length || 0})
            </button>
          </div>

          {/* TAB 1: REPORT EXECUTION AUDIT */}
          {activeTab === 'reports' && reportData && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <StatCard title="Total Report Runs" value={reportData.summary.totalRuns} color="text-indigo-700" />
                <StatCard title="Unique Users" value={reportData.summary.uniqueUsers} color="text-emerald-700" />
                <StatCard title="Avg Execution Time" value={`${reportData.summary.avgMs} ms`} color="text-slate-900" />
                <StatCard title="Failed Runs" value={reportData.summary.failedRuns} color="text-rose-700" />
              </div>

              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Report</label>
                  <select
                    value={reportCode}
                    onChange={(e) => setReportCode(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {REPORT_OPTIONS.map((r) => (
                      <option key={r.code} value={r.code}>{r.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Run By User</label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      placeholder="e.g. admin"
                      value={runBy}
                      onChange={(e) => setRunBy(e.target.value)}
                      className="pl-8 pr-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">From Date</label>
                  <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">To Date</label>
                  <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg" />
                </div>
                <button
                  onClick={loadAll}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
                >
                  Apply
                </button>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                      <tr>
                        <th className="px-3.5 py-2.5 text-left">Audit ID</th>
                        <th className="px-3.5 py-2.5 text-left">When Run</th>
                        <th className="px-3.5 py-2.5 text-left">Who Ran (User / Group)</th>
                        <th className="px-3.5 py-2.5 text-left">Report Name</th>
                        <th className="px-3.5 py-2.5 text-left">Filters Applied</th>
                        <th className="px-3.5 py-2.5 text-right">Rows</th>
                        <th className="px-3.5 py-2.5 text-right">Duration</th>
                        <th className="px-3.5 py-2.5 text-center">Status</th>
                        <th className="px-3.5 py-2.5 text-left">Client IP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reportAuditPagination.pageItems.map((r: any) => (
                        <tr key={r.AUDIT_ID} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-2.5 font-mono text-slate-500">#{r.AUDIT_ID}</td>
                          <td className="px-3.5 py-2.5 font-mono text-slate-800 whitespace-nowrap">{r.RUN_ON}</td>
                          <td className="px-3.5 py-2.5">
                            <span className="font-bold text-indigo-700">{r.RUN_BY}</span>
                            {r.USER_GROUP && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                {r.USER_GROUP}
                              </span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 font-semibold text-slate-900">{r.REPORT_NAME}</td>
                          <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-500 max-w-xs truncate" title={r.FILTER_PARAMS_JSON || ''}>
                            {r.FILTER_PARAMS_JSON || 'Default'}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono font-semibold">{r.RECORD_COUNT}</td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-slate-600">{r.EXECUTION_MS} ms</td>
                          <td className="px-3.5 py-2.5 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                r.STATUS === 'SUCCESS' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {r.STATUS}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-500">{r.CLIENT_IP || '—'}</td>
                        </tr>
                      ))}
                      {(reportData.rows || []).length === 0 && (
                        <tr>
                          <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                            No report execution audit entries recorded yet. Run any report under Reports to see live entries here.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  page={reportAuditPagination.page}
                  totalPages={reportAuditPagination.totalPages}
                  totalItems={reportAuditPagination.totalItems}
                  onPageChange={reportAuditPagination.setPage}
                  itemLabel="audit entries"
                />
              </div>
            </div>
          )}

          {/* TAB 2: FULL SYSTEM AUDIT TRAIL */}
          {activeTab === 'system' && systemData && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <StatCard title="Total System Events" value={systemData.summary.totalEvents} color="text-indigo-700" />
                <StatCard title="Active Users" value={systemData.summary.uniqueUsers} color="text-emerald-700" />
                <StatCard title="Modules Audited" value={systemData.summary.modulesCount} color="text-slate-900" />
                <StatCard title="Failed Events" value={systemData.summary.failedEvents} color="text-rose-700" />
              </div>

              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Module</label>
                  <select
                    value={moduleName}
                    onChange={(e) => setModuleName(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {MODULE_OPTIONS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">User ID</label>
                  <input
                    type="text"
                    placeholder="e.g. admin"
                    value={sysUserId}
                    onChange={(e) => setSysUserId(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">From Date</label>
                  <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">To Date</label>
                  <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg" />
                </div>
                <button
                  onClick={loadAll}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
                >
                  Apply
                </button>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2.5 text-left">Timestamp</th>
                        <th className="px-3 py-2.5 text-left">User</th>
                        <th className="px-3 py-2.5 text-left">Module</th>
                        <th className="px-3 py-2.5 text-left">Action</th>
                        <th className="px-3 py-2.5 text-left">Endpoint</th>
                        <th className="px-3 py-2.5 text-left">Entity Ref</th>
                        <th className="px-3 py-2.5 text-center">HTTP / Outcome</th>
                        <th className="px-3 py-2.5 text-right">Duration</th>
                        <th className="px-3 py-2.5 text-left">Summary</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {systemAuditPagination.pageItems.map((s: any) => (
                        <tr key={s.AUDIT_ID} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2.5 font-mono text-slate-700 whitespace-nowrap">{s.EVENT_TIME}</td>
                          <td className="px-3 py-2.5">
                            <span className="font-bold text-indigo-700">{s.USER_ID}</span>
                            {s.USER_GROUP && (
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                                {s.USER_GROUP}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold text-[11px]">
                              {s.MODULE_NAME}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 font-bold text-slate-800">{s.ACTION_TYPE}</td>
                          <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                            <span className="font-bold text-slate-800 mr-1">{s.HTTP_METHOD}</span>
                            {s.ENDPOINT_PATH}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-slate-700">{s.ENTITY_REF || '—'}</td>
                          <td className="px-3 py-2.5 text-center whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                s.OUTCOME === 'SUCCESS' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {s.STATUS_CODE} {s.OUTCOME}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-slate-600">{s.DURATION_MS} ms</td>
                          <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500 max-w-xs truncate" title={s.REQUEST_SUMMARY || ''}>
                            {s.REQUEST_SUMMARY || '—'}
                          </td>
                        </tr>
                      ))}
                      {(systemData.rows || []).length === 0 && (
                        <tr>
                          <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                            No system audit events recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <TablePagination
                  page={systemAuditPagination.page}
                  totalPages={systemAuditPagination.totalPages}
                  totalItems={systemAuditPagination.totalItems}
                  onPageChange={systemAuditPagination.setPage}
                  itemLabel="system events"
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

const StatCard: React.FC<{ title: string; value: any; color?: string }> = ({ title, value, color = 'text-slate-900' }) => (
  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
    <div className="text-[11px] font-bold text-slate-500 uppercase">{title}</div>
    <div className={`text-xl font-bold mt-1 ${color}`}>{value}</div>
  </div>
);
