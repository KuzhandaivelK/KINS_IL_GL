import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Play,
  RefreshCw,
  Printer,
  Download,
  CheckCircle2,
  AlertTriangle,
  Eye,
  X
} from 'lucide-react';
import { annuityService } from '../services/annuityService';
import { AnnuityValuationRunRecord, AnnuityValuationDetailRecord } from '../types/annuity';
import { TablePagination, usePagination } from '../components/TablePagination';
import { getCurrencyCode } from '../utils/currency';

export const AnnuityValuationPage: React.FC = () => {
  const [runs, setRuns] = useState<AnnuityValuationRunRecord[]>([]);
  const [selectedRun, setSelectedRun] = useState<AnnuityValuationRunRecord | null>(null);
  const [details, setDetails] = useState<AnnuityValuationDetailRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Valuation Parameters
  const [valuationDate, setValuationDate] = useState(new Date().toISOString().slice(0, 10));
  const [discountRatePct, setDiscountRatePct] = useState(5.5);
  const [inflationRatePct, setInflationRatePct] = useState(0);
  const [mortalityBasis, setMortalityBasis] = useState('IALM_2012_14_ANNUITANT');

  const runsPagination = usePagination(runs, 10);
  const detailsPagination = usePagination(details, 10);

  const loadRuns = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await annuityService.getValuationRuns();
      setRuns(list);
      if (list.length > 0 && !selectedRun) {
        const latest = await annuityService.getValuationById(list[0].VAL_RUN_ID);
        setSelectedRun(latest.run);
        setDetails(latest.details);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load valuation history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRuns();
  }, []);

  const handleRunValuation = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setError(null);
    try {
      const res = await annuityService.runValuation({
        valuationDate,
        discountRatePct,
        mortalityBasis,
        inflationRatePct
      });
      setSuccess(res.message);
      setSelectedRun(res.data.run);
      setDetails(res.data.details);
      await loadRuns();
    } catch (err: any) {
      setError(err.message || 'Actuarial valuation failed');
    } finally {
      setRunning(false);
    }
  };

  const handleSelectRun = async (runId: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await annuityService.getValuationById(runId);
      setSelectedRun(res.run);
      setDetails(res.details);
    } catch (err: any) {
      setError(err.message || 'Failed to load valuation details');
    } finally {
      setLoading(false);
    }
  };

  const handleExportCsv = () => {
    if (!selectedRun || details.length === 0) return;
    const curr = getCurrencyCode();
    const headers = [
      'Contract No',
      'Annuitant Name',
      'Product',
      'Type',
      'Age',
      'Rem Life Exp (Yrs)',
      `Annual Annuity (${curr})`,
      `PV Future Payouts (${curr})`,
      `PV Death Benefit (${curr})`,
      `Mathematical Reserve (${curr})`,
      `Statutory Reserve (${curr})`
    ];
    const lines = [
      headers.join(','),
      ...details.map((d) =>
        [
          d.CONTRACT_NO,
          `"${String(d.ANNUITANT_NAME).replace(/"/g, '""')}"`,
          d.PROD_CODE,
          d.ANNUITY_TYPE,
          d.CURRENT_AGE,
          d.REMAINING_LIFE_EXP_YRS,
          Number(d.ANNUAL_ANNUITY_AMT).toFixed(2),
          Number(d.PV_FUTURE_PAYOUTS).toFixed(2),
          Number(d.PV_DEATH_BENEFIT).toFixed(2),
          Number(d.MATHEMATICAL_RESERVE).toFixed(2),
          Number(d.STATUTORY_RESERVE).toFixed(2)
        ].join(',')
      )
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Annuity_Valuation_${selectedRun.VAL_RUN_NO}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-purple-50 text-purple-700 border border-purple-200">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-navy">Annuity Actuarial Valuation Reports</h1>
            <p className="text-xs text-slate-500">
              Compute Present Value of Future Annuity Payouts, Return-of-Corpus Death Reserves, Mathematical Reserves, Statutory Reserves (+5% MAD), and Required Solvency Margin.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <button type="button" onClick={loadRuns} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button type="button" onClick={() => window.print()} disabled={!selectedRun} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-bold hover:bg-indigo-100 disabled:opacity-40">
            <Printer className="w-3.5 h-3.5" />
            <span>Print Report</span>
          </button>
          <button type="button" onClick={handleExportCsv} disabled={!selectedRun || details.length === 0} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-40">
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Execute New Actuarial Valuation Bar */}
      <form onSubmit={handleRunValuation} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end text-xs print:hidden">
        <div>
          <label className="block font-bold text-slate-700 mb-1">Valuation Date</label>
          <input type="date" value={valuationDate} onChange={(e) => setValuationDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono" />
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">Discount Rate (%)</label>
          <input type="number" step="0.1" value={discountRatePct} onChange={(e) => setDiscountRatePct(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold" />
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">Inflation / Escalation (%)</label>
          <input type="number" step="0.1" value={inflationRatePct} onChange={(e) => setInflationRatePct(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono" />
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">Mortality Basis</label>
          <select value={mortalityBasis} onChange={(e) => setMortalityBasis(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white">
            <option value="IALM_2012_14_ANNUITANT">IALM 2012-14 Annuitant</option>
            <option value="LIC_96_98_ANNUITANT">LIC 96-98 Annuitant</option>
            <option value="STANDARD_ANNUITANT_2024">Standard Annuitant 2024</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={running}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-purple-700 text-white text-xs font-bold hover:bg-purple-800 shadow-xs disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{running ? 'Running Valuation...' : 'Run Valuation'}</span>
        </button>
      </form>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-red-600" /><span className="font-semibold">{error}</span></div>
          <button onClick={() => setError(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {success && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-600" /><span className="font-semibold">{success}</span></div>
          <button onClick={() => setSuccess(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Selected Valuation KPI Summary */}
      {selectedRun && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <div className="text-[11px] font-bold text-slate-500">Valuation Run</div>
              <div className="mt-1 font-mono font-black text-navy">{selectedRun.VAL_RUN_NO}</div>
              <div className="text-[10px] text-slate-400">{selectedRun.VALUATION_DATE} &bull; {selectedRun.TOTAL_CONTRACTS} contracts</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <div className="text-[11px] font-bold text-slate-500">Purchase Corpus</div>
              <div className="mt-1 text-base font-black text-slate-800 font-mono">
                {getCurrencyCode()} {Number(selectedRun.TOTAL_PURCHASE_CORPUS).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
            </div>
            <div className="bg-indigo-50/60 rounded-xl border border-indigo-200 p-4 shadow-xs">
              <div className="text-[11px] font-bold text-indigo-800">Mathematical Reserve</div>
              <div className="mt-1 text-base font-black text-indigo-800 font-mono">
                {getCurrencyCode()} {Number(selectedRun.MATHEMATICAL_RESERVE).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
            </div>
            <div className="bg-purple-50/70 rounded-xl border border-purple-200 p-4 shadow-xs">
              <div className="text-[11px] font-bold text-purple-800">Statutory Reserve (+5%)</div>
              <div className="mt-1 text-base font-black text-purple-800 font-mono">
                {getCurrencyCode()} {Number(selectedRun.STATUTORY_RESERVE).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
            </div>
            <div className="bg-emerald-50/70 rounded-xl border border-emerald-200 p-4 shadow-xs">
              <div className="text-[11px] font-bold text-emerald-800">Required Solvency (4%)</div>
              <div className="mt-1 text-base font-black text-emerald-700 font-mono">
                {getCurrencyCode()} {Number(selectedRun.SOLVENCY_MARGIN).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
            </div>
          </div>

          {/* Contract-Level Reserve Breakdown */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-navy">
                Contract-Wise Actuarial Reserve Schedule ({selectedRun.VAL_RUN_NO})
              </h2>
              <span className="text-[11px] text-slate-500">
                Discount: {selectedRun.DISCOUNT_RATE_PCT}% &bull; Basis: {selectedRun.MORTALITY_BASIS}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Contract No</th>
                    <th className="py-2.5 px-3">Annuitant</th>
                    <th className="py-2.5 px-3">Product / Type</th>
                    <th className="py-2.5 px-3 text-center">Age / Rem Yrs</th>
                    <th className="py-2.5 px-3 text-right">Annual Annuity ({getCurrencyCode()})</th>
                    <th className="py-2.5 px-3 text-right">PV Payouts ({getCurrencyCode()})</th>
                    <th className="py-2.5 px-3 text-right">PV Death ({getCurrencyCode()})</th>
                    <th className="py-2.5 px-3 text-right">Math Reserve ({getCurrencyCode()})</th>
                    <th className="py-2.5 px-3 text-right">Statutory Res ({getCurrencyCode()})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailsPagination.pageItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-400">
                        No active annuity contracts evaluated in this run.
                      </td>
                    </tr>
                  ) : (
                    detailsPagination.pageItems.map((d) => (
                      <tr key={d.VAL_DTL_ID} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono font-bold text-navy">{d.CONTRACT_NO}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{d.ANNUITANT_NAME}</td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono font-bold text-indigo-700">{d.PROD_CODE}</span>
                          <div className="text-[10px] text-slate-400">{d.ANNUITY_TYPE}</div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono">
                          {d.CURRENT_AGE} / {Number(d.REMAINING_LIFE_EXP_YRS).toFixed(1)}y
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">{Number(d.ANNUAL_ANNUITY_AMT).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-indigo-700">{Number(d.PV_FUTURE_PAYOUTS).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-600">{Number(d.PV_DEATH_BENEFIT).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-navy">{Number(d.MATHEMATICAL_RESERVE).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-black text-purple-700">{Number(d.STATUTORY_RESERVE).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={detailsPagination.page}
              totalPages={detailsPagination.totalPages}
              totalItems={detailsPagination.totalItems}
              onPageChange={detailsPagination.setPage}
              itemLabel="contracts"
            />
          </div>
        </div>
      )}

      {/* Historical Valuation Runs */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden print:hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-extrabold text-navy">Valuation Run History ({runs.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
              <tr>
                <th className="py-2.5 px-3">Run No</th>
                <th className="py-2.5 px-3">Val Date</th>
                <th className="py-2.5 px-3 text-center">Contracts</th>
                <th className="py-2.5 px-3 text-center">Discount %</th>
                <th className="py-2.5 px-3 text-right">Math Reserve ({getCurrencyCode()})</th>
                <th className="py-2.5 px-3 text-right">Statutory Reserve ({getCurrencyCode()})</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {runsPagination.pageItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No actuarial valuation runs executed yet. Click <strong>Run Valuation</strong> above.
                  </td>
                </tr>
              ) : (
                runsPagination.pageItems.map((r) => (
                  <tr key={r.VAL_RUN_ID} className={selectedRun?.VAL_RUN_ID === r.VAL_RUN_ID ? 'bg-purple-50/40' : 'hover:bg-slate-50/70'}>
                    <td className="py-2.5 px-3 font-mono font-bold text-navy">{r.VAL_RUN_NO}</td>
                    <td className="py-2.5 px-3 font-mono">{r.VALUATION_DATE}</td>
                    <td className="py-2.5 px-3 text-center font-bold">{r.TOTAL_CONTRACTS}</td>
                    <td className="py-2.5 px-3 text-center font-mono">{r.DISCOUNT_RATE_PCT}%</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold">{Number(r.MATHEMATICAL_RESERVE).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-black text-purple-700">{Number(r.STATUTORY_RESERVE).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSelectRun(r.VAL_RUN_ID)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-purple-200 bg-purple-50 text-purple-800 text-[11px] font-bold hover:bg-purple-100"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={runsPagination.page}
          totalPages={runsPagination.totalPages}
          totalItems={runsPagination.totalItems}
          onPageChange={runsPagination.setPage}
          itemLabel="valuation runs"
        />
      </div>
    </div>
  );
};
