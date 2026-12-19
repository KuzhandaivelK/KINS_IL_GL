import React, { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  RefreshCw,
  AlertCircle,
  TrendingUp,
  Layers
} from 'lucide-react';
import { quoteService } from '../services/quoteService';
import { VulBenefitIllustration } from '../types/quote';
import { getCurrencyCode } from '../utils/currency';

interface Props {
  prospectName?: string;
  prodCode: string;
  age: number;
  gender?: string;
  term: number;
  sumAssured: number;
  initialPremium?: number;
  autoRefreshKey?: string | number;
}

const fmt = (n: number) =>
  Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

export const VulBenefitIllustrationPanel: React.FC<Props> = ({
  prospectName = 'Valued Prospect',
  prodCode,
  age,
  gender = 'M',
  term,
  sumAssured,
  initialPremium,
  autoRefreshKey
}) => {
  const [illustration, setIllustration] = useState<VulBenefitIllustration | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Interactive VUL / Unit Linked assumption overrides (blank = use product config defaults)
  const [escRate, setEscRate] = useState<string>('');
  const [escType, setEscType] = useState<'' | 'COMPOUND' | 'SIMPLE'>('');
  const [deathOpt, setDeathOpt] = useState<'' | 'OPTION_A' | 'OPTION_B'>('');
  const [lowRate, setLowRate] = useState<string>('');
  const [highRate, setHighRate] = useState<string>('');
  const [wdStartYr, setWdStartYr] = useState<string>('6');
  const [wdAnnual, setWdAnnual] = useState<string>('0');
  const [redirNote, setRedirNote] = useState<string>('');

  const buildPayload = () => ({
    PROS_FULL_NAME: prospectName || 'Valued Prospect',
    PROS_PLAN: prodCode,
    PROS_AGE: Number(age || 30),
    PROS_GENDER: gender || 'M',
    PROS_TERM: Number(term || 15),
    PROS_SUM_ASSURED: Number(sumAssured || 0),
    INITIAL_PREMIUM: initialPremium && Number(initialPremium) > 0 ? Number(initialPremium) : undefined,
    ESCALATION_RATE: escRate !== '' ? Number(escRate) : undefined,
    ESCALATION_TYPE: escType || undefined,
    DEATH_BENEFIT_OPT: deathOpt || undefined,
    LOW_RATE: lowRate !== '' ? Number(lowRate) : undefined,
    HIGH_RATE: highRate !== '' ? Number(highRate) : undefined,
    WITHDRAWAL_START_YR: wdStartYr !== '' ? Number(wdStartYr) : undefined,
    WITHDRAWAL_ANNUAL: wdAnnual !== '' ? Number(wdAnnual) : 0,
    REDIRECTION_NOTE: redirNote.trim() || undefined
  });

  const loadIllustration = async () => {
    if (!prodCode || !term || !sumAssured || Number(sumAssured) <= 0) {
      setIllustration(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await quoteService.getVulBenefitIllustration(buildPayload());
      if (res.success && res.illustration) {
        setIllustration(res.illustration);
      } else {
        setError(res.message || 'Could not generate VUL Benefit Illustration');
        setIllustration(null);
      }
    } catch (err: any) {
      setError(err.message || 'Error building VUL Benefit Illustration');
      setIllustration(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIllustration();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prodCode, age, gender, term, sumAssured, initialPremium, autoRefreshKey]);

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setError(null);
    try {
      await quoteService.downloadVulBenefitIllustrationPdf(buildPayload());
    } catch (err: any) {
      setError(err.message || 'Failed to download VUL Benefit Illustration PDF');
    } finally {
      setDownloading(false);
    }
  };

  const cur = getCurrencyCode();

  return (
    <div className="bg-white rounded-2xl border border-teal-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-slate-900 via-teal-900 to-emerald-900 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-white/10 rounded-xl border border-white/15">
            <TrendingUp className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              Unit Linked / VUL — Benefit Illustration
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 border border-emerald-400/30">
                Allocation • Redirection • Withdrawal • Redemption
              </span>
            </h3>
            <p className="text-xs text-teal-100/90 mt-0.5">
              Restructured Unit Linked schedule: Escalation premium, Fund Allocation &amp; Yr-1 Units, Planned Partial Withdrawals, Net Redemption Value, and Dual-Rate ({illustration?.lowReturnRate ?? 4}% / {illustration?.highReturnRate ?? 8}%) Fund &amp; Death Benefit projections.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadIllustration}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 rounded-lg border border-white/15 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Recalculate</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading || !illustration}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-950 bg-emerald-300 hover:bg-emerald-200 rounded-lg shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloading ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Unit Linked / VUL Parameters Override Strip */}
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Escalation (%)</label>
          <input
            type="number"
            step="0.5"
            min="0"
            max="50"
            value={escRate}
            onChange={(e) => setEscRate(e.target.value)}
            placeholder={illustration ? `${illustration.escalationRate}%` : '5%'}
            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Esc. Type</label>
          <select
            value={escType}
            onChange={(e) => setEscType(e.target.value as any)}
            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          >
            <option value="">Default ({illustration?.escalationType || 'COMPOUND'})</option>
            <option value="COMPOUND">Compound</option>
            <option value="SIMPLE">Simple</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Death Option</label>
          <select
            value={deathOpt}
            onChange={(e) => setDeathOpt(e.target.value as any)}
            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          >
            <option value="">Default ({illustration?.deathBenefitOption || 'OPTION_B'})</option>
            <option value="OPTION_A">Option A (Max SA, FV)</option>
            <option value="OPTION_B">Option B (SA + FV)</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Low Return (%)</label>
          <input
            type="number"
            step="0.5"
            value={lowRate}
            onChange={(e) => setLowRate(e.target.value)}
            placeholder={illustration ? `${illustration.lowReturnRate}%` : '4%'}
            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">High Return (%)</label>
          <input
            type="number"
            step="0.5"
            value={highRate}
            onChange={(e) => setHighRate(e.target.value)}
            placeholder={illustration ? `${illustration.highReturnRate}%` : '8%'}
            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-amber-700 mb-1">Withdrawal Yr</label>
          <input
            type="number"
            min="2"
            max="40"
            value={wdStartYr}
            onChange={(e) => setWdStartYr(e.target.value)}
            className="w-full px-2 py-1.5 rounded-lg border border-amber-300 bg-white text-slate-800"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-amber-700 mb-1">Annual W/D ({cur})</label>
          <input
            type="number"
            min="0"
            step="1000"
            value={wdAnnual}
            onChange={(e) => setWdAnnual(e.target.value)}
            className="w-full px-2 py-1.5 rounded-lg border border-amber-300 bg-white text-slate-800"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-indigo-700 mb-1">Redirection Plan</label>
          <input
            type="text"
            value={redirNote}
            onChange={(e) => setRedirNote(e.target.value)}
            placeholder="e.g. Yr 8 -> 60% Debt"
            className="w-full px-2 py-1.5 rounded-lg border border-indigo-300 bg-white text-slate-800"
          />
        </div>
      </div>

      {/* Linked Investment Fund Allocation & Yr-1 Units Breakdown */}
      {illustration && illustration.fundAllocations.length > 0 && (
        <div className="px-5 py-3 bg-teal-50/70 border-b border-teal-100 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-bold text-teal-900">
              <Layers className="w-3.5 h-3.5 text-teal-600" />
              Premium Fund Allocation &amp; Estimated Year-1 NAV Units:
            </span>
            {illustration.redirectionNote && (
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-semibold text-[11px]">
                Redirection Plan: {illustration.redirectionNote}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {illustration.fundAllocations.map((f) => (
              <div
                key={f.fundCode}
                className="px-3 py-2 rounded-xl bg-white border border-teal-200 flex items-center justify-between"
              >
                <div>
                  <div className="font-mono font-bold text-teal-900">{f.fundCode} ({f.allocPct}%)</div>
                  <div className="text-[10px] text-slate-500 truncate max-w-[160px]">{f.fundName || f.fundCode}</div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-[11px] font-bold text-emerald-700">{Number(f.year1EstUnits || 0).toFixed(2)} units</div>
                  <div className="text-[10px] text-slate-500">NAV {Number(f.navPrice || 0).toFixed(2)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Body */}
      <div className="p-4">
        {error && (
          <div className="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading && !illustration ? (
          <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
            <span>Building Variable Universal Life Benefit Illustration...</span>
          </div>
        ) : illustration && illustration.rows.length > 0 ? (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-2 text-center">Yr</th>
                  <th className="py-2.5 px-2 text-center">Age</th>
                  <th className="py-2.5 px-2">Escalated Prem ({cur})</th>
                  <th className="py-2.5 px-2">Net Invested ({cur})</th>
                  <th className="py-2.5 px-2">Charges ({cur})</th>
                  <th className="py-2.5 px-2 bg-amber-900">Withdrawal ({cur})</th>
                  <th className="py-2.5 px-2 bg-sky-900">Fund Val @{illustration.lowReturnRate}%</th>
                  <th className="py-2.5 px-2 bg-sky-900">Net Redeem @{illustration.lowReturnRate}%</th>
                  <th className="py-2.5 px-2 bg-sky-900">Death Ben @{illustration.lowReturnRate}%</th>
                  <th className="py-2.5 px-2 bg-emerald-900">Fund Val @{illustration.highReturnRate}%</th>
                  <th className="py-2.5 px-2 bg-emerald-900">Net Redeem @{illustration.highReturnRate}%</th>
                  <th className="py-2.5 px-2 bg-emerald-900">Death Ben @{illustration.highReturnRate}%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {illustration.rows.map((r) => {
                  const isMat = r.policyYear === illustration.policyTerm;
                  const totalCharges = r.allocChargeAmt + r.adminFee + r.mortalityChargeLow + r.fmcLow;
                  const wd = Number(r.plannedWithdrawalHigh || 0);
                  return (
                    <tr
                      key={r.policyYear}
                      className={isMat ? 'bg-emerald-50 font-bold text-emerald-950' : 'hover:bg-slate-50'}
                    >
                      <td className="py-2 px-2 text-center font-sans font-bold text-slate-800">{r.policyYear}</td>
                      <td className="py-2 px-2 text-center font-sans text-slate-600">{r.attainedAge}</td>
                      <td className="py-2 px-2 font-semibold text-teal-800">{fmt(r.yearlyPremium)}</td>
                      <td className="py-2 px-2 text-slate-800">{fmt(r.netInvestedPrem)}</td>
                      <td className="py-2 px-2 text-rose-700">{fmt(totalCharges)}</td>
                      <td className="py-2 px-2 bg-amber-50/40 font-semibold text-amber-800">
                        {wd > 0 ? fmt(wd) : '-'}
                      </td>
                      <td className="py-2 px-2 bg-sky-50/40 font-semibold text-sky-900">{fmt(r.fundValueLow)}</td>
                      <td className="py-2 px-2 bg-sky-50/40 text-sky-800" title={`Redemption Charge: ${r.surrenderChargePct}%`}>
                        {fmt(r.surrenderValueLow)}
                      </td>
                      <td className="py-2 px-2 bg-sky-50/40 text-sky-900">{fmt(r.deathBenefitLow)}</td>
                      <td className="py-2 px-2 bg-emerald-50/40 font-semibold text-emerald-900">{fmt(r.fundValueHigh)}</td>
                      <td className="py-2 px-2 bg-emerald-50/40 text-emerald-800" title={`Redemption Charge: ${r.surrenderChargePct}%`}>
                        {fmt(r.surrenderValueHigh)}
                      </td>
                      <td className="py-2 px-2 bg-emerald-50/40 text-emerald-900">{fmt(r.deathBenefitHigh)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <FileSpreadsheet className="w-4 h-4" />
            <span>Enter Sum Assured &amp; Term, then click Calculate Premium to view the VUL Benefit Illustration.</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default VulBenefitIllustrationPanel;
