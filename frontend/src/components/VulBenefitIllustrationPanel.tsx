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

  // Interactive VUL assumption overrides (blank = use product config defaults)
  const [escRate, setEscRate] = useState<string>('');
  const [escType, setEscType] = useState<'' | 'COMPOUND' | 'SIMPLE'>('');
  const [deathOpt, setDeathOpt] = useState<'' | 'OPTION_A' | 'OPTION_B'>('');
  const [lowRate, setLowRate] = useState<string>('');
  const [highRate, setHighRate] = useState<string>('');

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
    HIGH_RATE: highRate !== '' ? Number(highRate) : undefined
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
              Variable Universal Life (VUL) — Benefit Illustration
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 border border-emerald-400/30">
                Fund-Linked &amp; Escalation
              </span>
            </h3>
            <p className="text-xs text-teal-100/90 mt-0.5">
              Escalation premium schedule, charges, and dual-rate ({illustration?.lowReturnRate ?? 4}% / {illustration?.highReturnRate ?? 8}%) fund value, surrender value &amp; death benefit projection.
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

      {/* Interactive VUL Parameters Override Strip */}
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Escalation Rate (%)</label>
          <input
            type="number"
            step="0.5"
            min="0"
            max="50"
            value={escRate}
            onChange={(e) => setEscRate(e.target.value)}
            placeholder={illustration ? `${illustration.escalationRate}% (Default)` : '5%'}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Escalation Type</label>
          <select
            value={escType}
            onChange={(e) => setEscType(e.target.value as any)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          >
            <option value="">Default ({illustration?.escalationType || 'COMPOUND'})</option>
            <option value="COMPOUND">Compound</option>
            <option value="SIMPLE">Simple</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Death Benefit Option</label>
          <select
            value={deathOpt}
            onChange={(e) => setDeathOpt(e.target.value as any)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          >
            <option value="">Default ({illustration?.deathBenefitOption || 'OPTION_B'})</option>
            <option value="OPTION_A">Option A (Max SA, FV)</option>
            <option value="OPTION_B">Option B (SA + FV)</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Conservative Rate (%)</label>
          <input
            type="number"
            step="0.5"
            value={lowRate}
            onChange={(e) => setLowRate(e.target.value)}
            placeholder={illustration ? `${illustration.lowReturnRate}%` : '4%'}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Optimistic Rate (%)</label>
          <input
            type="number"
            step="0.5"
            value={highRate}
            onChange={(e) => setHighRate(e.target.value)}
            placeholder={illustration ? `${illustration.highReturnRate}%` : '8%'}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          />
        </div>
      </div>

      {/* Linked Investment Fund Mix */}
      {illustration && illustration.fundAllocations.length > 0 && (
        <div className="px-5 py-2.5 bg-teal-50/70 border-b border-teal-100 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-bold text-teal-900">
            <Layers className="w-3.5 h-3.5 text-teal-600" />
            Linked Fund Allocation:
          </span>
          {illustration.fundAllocations.map((f) => (
            <span
              key={f.fundCode}
              className="px-2.5 py-0.5 rounded-full bg-white border border-teal-200 text-teal-900 font-semibold"
            >
              {f.fundName || f.fundCode} ({f.fundCode}): <strong>{f.allocPct}%</strong>
            </span>
          ))}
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
                  <th className="py-2.5 px-2">Cum. Prem ({cur})</th>
                  <th className="py-2.5 px-2">Charges ({cur})</th>
                  <th className="py-2.5 px-2">Net Invested ({cur})</th>
                  <th className="py-2.5 px-2 bg-sky-900">Fund Val @{illustration.lowReturnRate}%</th>
                  <th className="py-2.5 px-2 bg-sky-900">Surrender @{illustration.lowReturnRate}%</th>
                  <th className="py-2.5 px-2 bg-sky-900">Death Ben @{illustration.lowReturnRate}%</th>
                  <th className="py-2.5 px-2 bg-emerald-900">Fund Val @{illustration.highReturnRate}%</th>
                  <th className="py-2.5 px-2 bg-emerald-900">Surrender @{illustration.highReturnRate}%</th>
                  <th className="py-2.5 px-2 bg-emerald-900">Death Ben @{illustration.highReturnRate}%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {illustration.rows.map((r) => {
                  const isMat = r.policyYear === illustration.policyTerm;
                  const totalCharges = r.allocChargeAmt + r.adminFee + r.mortalityChargeLow + r.fmcLow;
                  return (
                    <tr
                      key={r.policyYear}
                      className={isMat ? 'bg-emerald-50 font-bold text-emerald-950' : 'hover:bg-slate-50'}
                    >
                      <td className="py-2 px-2 text-center font-sans font-bold text-slate-800">{r.policyYear}</td>
                      <td className="py-2 px-2 text-center font-sans text-slate-600">{r.attainedAge}</td>
                      <td className="py-2 px-2 font-semibold text-teal-800">{fmt(r.yearlyPremium)}</td>
                      <td className="py-2 px-2 text-slate-700">{fmt(r.cumulativePremium)}</td>
                      <td className="py-2 px-2 text-rose-700">{fmt(totalCharges)}</td>
                      <td className="py-2 px-2 text-slate-800">{fmt(r.netInvestedPrem)}</td>
                      <td className="py-2 px-2 bg-sky-50/40 font-semibold text-sky-900">{fmt(r.fundValueLow)}</td>
                      <td className="py-2 px-2 bg-sky-50/40 text-sky-800">{fmt(r.surrenderValueLow)}</td>
                      <td className="py-2 px-2 bg-sky-50/40 text-sky-900">{fmt(r.deathBenefitLow)}</td>
                      <td className="py-2 px-2 bg-emerald-50/40 font-semibold text-emerald-900">{fmt(r.fundValueHigh)}</td>
                      <td className="py-2 px-2 bg-emerald-50/40 text-emerald-800">{fmt(r.surrenderValueHigh)}</td>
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
