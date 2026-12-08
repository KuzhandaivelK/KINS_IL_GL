import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  RefreshCw,
  Printer,
  Download,
  User,
  DollarSign,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ChevronLeft,
  ChevronRight,
  Search
} from 'lucide-react';
import { portalService } from '../../services/portalService';

interface B2BPremiumStatementPanelProps {
  channel?: 'B2B' | 'B2C';
  orgName?: string;
  initialCustomer?: string;
  initialPolNo?: string;
  onError: (msg: string) => void;
}

const PAGE_SIZE = 10;

export const B2BPremiumStatementPanel: React.FC<B2BPremiumStatementPanelProps> = ({
  channel = 'B2B',
  orgName,
  initialCustomer = '',
  initialPolNo = '',
  onError
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedCustomer, setSelectedCustomer] = useState<string>(initialCustomer);
  const [selectedPolNo, setSelectedPolNo] = useState<string>(initialPolNo);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [asOfDate, setAsOfDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [searchText, setSearchText] = useState<string>('');
  const [page, setPage] = useState<number>(1);

  const [customers, setCustomers] = useState<string[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>({
    totalInstallments: 0,
    paidCount: 0,
    unpaidCount: 0,
    overdueCount: 0,
    totalBilled: 0,
    totalPaid: 0,
    totalOutstanding: 0
  });
  const [rows, setRows] = useState<any[]>([]);

  useEffect(() => {
    if (initialCustomer) setSelectedCustomer(initialCustomer);
    if (initialPolNo) setSelectedPolNo(initialPolNo);
  }, [initialCustomer, initialPolNo]);

  const loadStatement = async () => {
    setLoading(true);
    try {
      const data =
        channel === 'B2C'
          ? await portalService.b2cGetPremiumStatement({
              polNo: selectedPolNo || undefined,
              status: statusFilter,
              asOfDate
            })
          : await portalService.b2bGetPremiumStatement({
              customer: selectedCustomer || undefined,
              polNo: selectedPolNo || undefined,
              status: statusFilter,
              asOfDate
            });
      setCustomers(data.customers || []);
      setPolicies(data.policies || []);
      setSummary(data.summary || {});
      setRows(data.rows || []);
      setPage(1);
    } catch (err: any) {
      onError(err.message || 'Failed to load Policy Premium Statement');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatement();
  }, [channel, selectedCustomer, selectedPolNo, statusFilter, asOfDate]);

  // Policies dropdown filtered by selected customer
  const customerPolicies = useMemo(() => {
    if (!selectedCustomer) return policies;
    return policies.filter((p) => String(p.INSURED_NAME || '') === selectedCustomer);
  }, [policies, selectedCustomer]);

  // Local quick search across loaded rows
  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        String(r.POL_NO || '').toLowerCase().includes(q) ||
        String(r.INSURED_NAME || '').toLowerCase().includes(q) ||
        String(r.PROD_NAME || '').toLowerCase().includes(q) ||
        String(r.RECEIPT_NO || '').toLowerCase().includes(q)
    );
  }, [rows, searchText]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const paginatedRows = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, page]);

  const handleExportCsv = () => {
    if (filteredRows.length === 0) return;
    const headers = [
      'Customer Name',
      'Policy No',
      'Product',
      'Frequency',
      'Installment',
      'Due Type',
      'Scheduled Date',
      'Paid Date',
      'Scheduled Amount',
      'Paid Amount',
      'Balance Due',
      'Status',
      'Receipt No',
      'Pay Mode'
    ];
    const lines = [
      headers.join(','),
      ...filteredRows.map((r) =>
        [
          `"${String(r.INSURED_NAME || '').replace(/"/g, '""')}"`,
          `"${r.POL_NO || ''}"`,
          `"${String(r.PROD_NAME || r.PROD_CODE || '').replace(/"/g, '""')}"`,
          r.PAY_FREQ || '',
          `${r.INSTALLMENT_NO}/${r.TOTAL_INSTALLMENTS}`,
          r.DUE_TYPE || '',
          r.SCHEDULED_DATE || '',
          r.PAID_DATE || '',
          Number(r.INSTALLMENT_AMOUNT || 0).toFixed(2),
          Number(r.PAID_AMOUNT || 0).toFixed(2),
          Number(r.UNPAID_AMOUNT || 0).toFixed(2),
          r.STATEMENT_STATUS || '',
          r.RECEIPT_NO || '',
          r.PAY_MODE || ''
        ].join(',')
      )
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Policy_Premium_Statement_${selectedCustomer || selectedPolNo || 'All_Customers'}_${asOfDate}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {channel === 'B2C' ? 'My Policy Premium Statement' : 'Policy Premium Statement (By Customer)'}
              </h2>
              <p className="text-xs text-slate-500">
                {channel === 'B2C'
                  ? 'View, print, or export your policy premium payment schedule, paid receipts, and upcoming dues.'
                  : `View, print, or export customer-wise policy premium schedules, paid receipts, and outstanding dues for ${orgName || 'your organization'}.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={loadStatement}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-bold hover:bg-indigo-100 disabled:opacity-40"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Statement</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Filter Bar: Customer (B2B) -> Policy -> Status -> As-Of Date */}
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${channel === 'B2C' ? 'lg:grid-cols-4' : 'lg:grid-cols-5'} gap-3 pt-3 border-t border-slate-100 text-xs print:hidden`}>
          {channel === 'B2B' && (
            <div>
              <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                <User className="w-3 h-3 text-indigo-600" />
                <span>Customer</span>
              </label>
              <select
                value={selectedCustomer}
                onChange={(e) => {
                  setSelectedCustomer(e.target.value);
                  setSelectedPolNo('');
                }}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white font-semibold"
              >
                <option value="">All Customers ({customers.length})</option>
                {customers.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block font-bold text-slate-700 mb-1">Policy Number</label>
            <select
              value={selectedPolNo}
              onChange={(e) => setSelectedPolNo(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white font-mono"
            >
              <option value="">All Policies ({customerPolicies.length})</option>
              {customerPolicies.map((p) => (
                <option key={p.POL_NO} value={p.POL_NO}>
                  {p.POL_NO} — {p.INSURED_NAME}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="PAID">Paid</option>
              <option value="UNPAID">Unpaid / Due</option>
              <option value="OVERDUE">Overdue</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Statement As-Of Date</label>
            <input
              type="date"
              value={asOfDate}
              onChange={(e) => setAsOfDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Quick Search</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setPage(1);
                }}
                placeholder="Policy, customer, receipt..."
                className="w-full pl-8 pr-2.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>Total Scheduled</span>
            <DollarSign className="w-4 h-4 text-slate-600" />
          </div>
          <div className="mt-1 text-xl font-black text-slate-900 font-mono">
            {Number(summary.totalBilled || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{summary.totalInstallments || 0} installment(s)</div>
        </div>

        <div className="bg-emerald-50/60 rounded-xl border border-emerald-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-emerald-800 font-bold">
            <span>Total Paid</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-1 text-xl font-black text-emerald-700 font-mono">
            {Number(summary.totalPaid || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-emerald-700 mt-0.5">{summary.paidCount || 0} paid installment(s)</div>
        </div>

        <div className="bg-amber-50/60 rounded-xl border border-amber-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-amber-900 font-bold">
            <span>Total Outstanding</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-1 text-xl font-black text-amber-800 font-mono">
            {Number(summary.totalOutstanding || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-amber-700 mt-0.5">{summary.unpaidCount || 0} upcoming due(s)</div>
        </div>

        <div className="bg-red-50/60 rounded-xl border border-red-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-red-800 font-bold">
            <span>Overdue Installments</span>
            <AlertTriangle className="w-4 h-4 text-red-600" />
          </div>
          <div className="mt-1 text-xl font-black text-red-700 font-mono">{summary.overdueCount || 0}</div>
          <div className="text-[11px] text-red-700 mt-0.5">As of {asOfDate}</div>
        </div>
      </div>

      {/* Statement Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              {selectedCustomer ? `Premium Statement — ${selectedCustomer}` : 'All Customer Policy Premium Statements'}
            </h3>
            <p className="text-[11px] text-slate-500">
              Showing {filteredRows.length} installment record(s) as of {asOfDate}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Policy No / Plan</th>
                <th className="py-2.5 px-3 text-center">Inst.</th>
                <th className="py-2.5 px-3">Scheduled Date</th>
                <th className="py-2.5 px-3">Paid Date</th>
                <th className="py-2.5 px-3 text-right">Scheduled Amt</th>
                <th className="py-2.5 px-3 text-right">Paid Amt</th>
                <th className="py-2.5 px-3 text-right">Balance Due</th>
                <th className="py-2.5 px-3">Receipt No</th>
                <th className="py-2.5 px-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-400">
                    Loading Policy Premium Statement...
                  </td>
                </tr>
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-400">
                    No premium statement records found for the selected customer/filters.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((r, idx) => (
                  <tr key={`${r.SCHEDULE_ID}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-bold text-slate-800">{r.INSURED_NAME}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-mono font-bold text-indigo-700">{r.POL_NO}</div>
                      <div className="text-[10px] text-slate-500">{r.PROD_NAME} ({r.PAY_FREQ})</div>
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-slate-600">
                      {r.INSTALLMENT_NO}/{r.TOTAL_INSTALLMENTS}
                      <div className="text-[9px] font-bold text-slate-400">{r.DUE_TYPE}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{r.SCHEDULED_DATE}</td>
                    <td className="py-2.5 px-3 font-mono text-emerald-700 font-semibold">{r.PAID_DATE || '—'}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-800">
                      {Number(r.INSTALLMENT_AMOUNT || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                      {Number(r.PAID_AMOUNT || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-700">
                      {Number(r.UNPAID_AMOUNT || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                      <div>{r.RECEIPT_NO || '—'}</div>
                      {r.PAY_MODE && <div className="text-[9px] text-slate-400">{r.PAY_MODE}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.STATEMENT_STATUS === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.STATEMENT_STATUS === 'OVERDUE'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.STATEMENT_STATUS}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {filteredRows.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs print:hidden">
            <span className="text-slate-600">
              Showing <strong>{(page - 1) * PAGE_SIZE + 1}</strong> to{' '}
              <strong>{Math.min(page * PAGE_SIZE, filteredRows.length)}</strong> of{' '}
              <strong>{filteredRows.length}</strong> records (10 per page)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <span className="px-2 font-bold text-slate-800">
                Page {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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
  );
};
