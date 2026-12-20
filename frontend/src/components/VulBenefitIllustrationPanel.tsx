import React, { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  RefreshCw,
  AlertCircle,
  TrendingUp,
  Layers,
  CheckCircle2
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
  defaultPpt?: number;
  defaultSmoker?: boolean;
  sumAssured: number;
  initialPremium?: number;
  autoRefreshKey?: string | number;
}

const fmtInt = (n: number) =>
  Math.round(Number(n || 0)).toLocaleString('en-US', {
    maximumFractionDigits: 0
  });

const fmtCf = (n: number) => {
  const val = Math.round(Number(n || 0));
  if (val === 0) return '-';
  return val < 0 ? `(${Math.abs(val).toLocaleString('en-US')})` : val.toLocaleString('en-US');
};

export const VulBenefitIllustrationPanel: React.FC<Props> = ({
  prospectName = 'Valued Prospect',
  prodCode,
  age,
  gender = 'M',
  term,
  defaultPpt,
  defaultSmoker = false,
  sumAssured,
  initialPremium,
  autoRefreshKey
}) => {
  const [illustration, setIllustration] = useState<VulBenefitIllustration | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Interactive Excel-aligned VUL Illustration parameters
  const [ppt, setPpt] = useState<string>(defaultPpt ? String(defaultPpt) : '');
  const [smoker, setSmoker] = useState<boolean>(Boolean(defaultSmoker));
  const [deathOpt, setDeathOpt] = useState<'' | 'LEVEL' | 'INCREASING'>('');
  const [escRate, setEscRate] = useState<string>('0');
  const [meChargePct, setMeChargePct] = useState<string>('0.5');
  const [lowRate, setLowRate] = useState<string>('4');
  const [highRate, setHighRate] = useState<string>('8');
  const [wdAnnual, setWdAnnual] = useState<string>('0');

  const buildPayload = () => ({
    PROS_FULL_NAME: prospectName || 'Valued Prospect',
    PROS_PLAN: prodCode,
    PROS_AGE: Number(age || 35),
    PROS_GENDER: gender || 'M',
    SMOKER: smoker,
    PROS_TERM: Number(term || 25),
    PROS_PPT: ppt !== '' ? Number(ppt) : undefined,
    PROS_SUM_ASSURED: Number(sumAssured || 0),
    INITIAL_PREMIUM: initialPremium && Number(initialPremium) > 0 ? Number(initialPremium) : undefined,
    ESCALATION_RATE: escRate !== '' ? Number(escRate) : 0,
    DEATH_BENEFIT_OPT: deathOpt || undefined,
    LOW_RATE: lowRate !== '' ? Number(lowRate) : 4,
    HIGH_RATE: highRate !== '' ? Number(highRate) : 8,
    ME_CHARGE_PCT: meChargePct !== '' ? Number(meChargePct) : 0.5,
    WITHDRAWAL_ANNUAL: wdAnnual !== '' ? Number(wdAnnual) : 0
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

  // Compute SVG chart points ("Fund value by policy year")
  const chartData = illustration?.rows || [];
  const maxFv = Math.max(
    1,
    ...chartData.map((r) => Math.max(r.fundValueLow || 0, r.fundValueHigh || 0))
  );
  const chartW = 720;
  const chartH = 180;
  const padL = 56;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const toPoints = (getter: (r: any) => number) =>
    chartData
      .map((r, i) => {
        const x = padL + (chartData.length > 1 ? (i / (chartData.length - 1)) * plotW : 0);
        const y = padT + plotH - (getter(r) / maxFv) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#1f4e78] via-slate-900 to-teal-900 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-white/10 rounded-xl border border-white/15">
            <TrendingUp className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              Variable Universal Life: Benefit Illustration
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 border border-emerald-400/30">
                Dual Scenario • IRR &amp; RIY
              </span>
            </h3>
            <p className="text-xs text-slate-200/90 mt-0.5">
              Values are not guaranteed. Returns depend on fund performance. Year-end values, annual approximation ({cur}).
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

      {/* Interactive Inputs Strip (aligned to Inputs sheet) */}
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">PPT (Yrs)</label>
          <input
            type="number"
            min="1"
            max={term || 40}
            value={ppt}
            onChange={(e) => setPpt(e.target.value)}
            placeholder={`${term || 25} (Full)`}
            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Smoker</label>
          <select
            value={smoker ? 'Y' : 'N'}
            onChange={(e) => setSmoker(e.target.value === 'Y')}
            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          >
            <option value="N">No (Standard)</option>
            <option value="Y">Yes (+50% COI)</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Death Option</label>
          <select
            value={deathOpt}
            onChange={(e) => setDeathOpt(e.target.value as any)}
            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          >
            <option value="">Default ({illustration?.deathBenefitOption || 'LEVEL'})</option>
            <option value="LEVEL">Level — Max(SA, 105% FV)</option>
            <option value="INCREASING">Increasing — SA + FV</option>
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Escalation %</label>
          <input
            type="number"
            step="0.5"
            min="0"
            max="50"
            value={escRate}
            onChange={(e) => setEscRate(e.target.value)}
            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">M&amp;E Charge %</label>
          <input
            type="number"
            step="0.1"
            min="0"
            max="5"
            value={meChargePct}
            onChange={(e) => setMeChargePct(e.target.value)}
            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-sky-700 mb-1">Scenario 1 %</label>
          <input
            type="number"
            step="0.5"
            value={lowRate}
            onChange={(e) => setLowRate(e.target.value)}
            className="w-full px-2 py-1.5 rounded-lg border border-sky-300 bg-white text-slate-800"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-emerald-700 mb-1">Scenario 2 %</label>
          <input
            type="number"
            step="0.5"
            value={highRate}
            onChange={(e) => setHighRate(e.target.value)}
            className="w-full px-2 py-1.5 rounded-lg border border-emerald-300 bg-white text-slate-800"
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
      </div>

      {/* Benefit Summary Bar (from Premium Calculator sheet) */}
      {illustration && (
        <div className="px-5 py-3 bg-white border-b border-slate-200 grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[10px] font-bold uppercase text-slate-500 block">Total Premiums ({illustration.premiumPayingTerm} yrs)</span>
            <span className="font-mono font-black text-slate-900 text-sm">{cur} {fmtInt(illustration.totalProjectedPremium)}</span>
          </div>
          <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200">
            <span className="text-[10px] font-bold uppercase text-sky-700 block">Maturity @ {illustration.lowReturnRate}%</span>
            <span className="font-mono font-black text-sky-900 text-sm">{cur} {fmtInt(illustration.maturityValueLow)}</span>
            <span className="block text-[10px] text-sky-700">
              Net IRR: <strong>{illustration.netYieldIrrLow ?? 'n/a'}%</strong> • RIY: <strong>{illustration.reductionInYieldLow ?? 'n/a'}%</strong>
            </span>
          </div>
          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
            <span className="text-[10px] font-bold uppercase text-emerald-700 block">Maturity @ {illustration.highReturnRate}%</span>
            <span className="font-mono font-black text-emerald-900 text-sm">{cur} {fmtInt(illustration.maturityValueHigh)}</span>
            <span className="block text-[10px] text-emerald-700">
              Net IRR: <strong>{illustration.netYieldIrrHigh ?? 'n/a'}%</strong> • RIY: <strong>{illustration.reductionInYieldHigh ?? 'n/a'}%</strong>
            </span>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[10px] font-bold uppercase text-slate-500 block">FMC + M&amp;E Charge</span>
            <span className="font-mono font-black text-slate-900 text-sm">
              {((illustration.fmcPct ?? 1.35) + (illustration.meChargePct ?? 0.5)).toFixed(2)}% p.a.
            </span>
            <span className="block text-[10px] text-slate-500">
              FMC {illustration.fmcPct ?? 1.35}% + M&amp;E {illustration.meChargePct ?? 0.5}%
            </span>
          </div>
          <div className={`p-2.5 rounded-xl border ${illustration.fundLastsFullTermLow ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'}`}>
            <span className="text-[10px] font-bold uppercase text-slate-600 block">Fund Lasts Full Term?</span>
            <span className={`inline-flex items-center gap-1 font-bold text-sm mt-0.5 ${illustration.fundLastsFullTermLow ? 'text-emerald-800' : 'text-rose-700'}`}>
              <CheckCircle2 className="w-4 h-4" />
              {illustration.fundLastsFullTermLow ? 'Yes' : 'No: may lapse'}
            </span>
          </div>
        </div>
      )}

      {/* Linked Fund Allocation Strip */}
      {illustration && illustration.fundAllocations.length > 0 && (
        <div className="px-5 py-2 bg-teal-50/70 border-b border-teal-100 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-bold text-teal-900">
            <Layers className="w-3.5 h-3.5 text-teal-600" />
            Fund Allocation Mix:
          </span>
          {illustration.fundAllocations.map((f) => (
            <span key={f.fundCode} className="px-2 py-0.5 rounded-full bg-white border border-teal-200 text-teal-900 font-mono text-[11px]">
              <strong>{f.fundCode}</strong>: {f.allocPct}% (NAV {Number(f.navPrice || 0).toFixed(2)})
            </span>
          ))}
        </div>
      )}

      {/* Body: Exact 18-Column VUL Illustration Table + Line Chart */}
      <div className="p-4 space-y-5">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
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
          <>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-[11px] text-right border-collapse">
                <thead>
                  {/* Grouped Scenario Banner Row (Excel Row 4) */}
                  <tr className="text-white text-[11px] font-bold">
                    <th colSpan={6} className="py-2 px-2 bg-slate-900 text-center border-r border-slate-700">
                      Policy &amp; Base Charges ({cur})
                    </th>
                    <th colSpan={6} className="py-2 px-2 bg-[#1f4e78] text-center border-r border-sky-700">
                      Scenario 1: gross {illustration.lowReturnRate}%
                    </th>
                    <th colSpan={6} className="py-2 px-2 bg-emerald-800 text-center">
                      Scenario 2: gross {illustration.highReturnRate}%
                    </th>
                  </tr>
                  {/* Exact 18 Column Headers (Excel Row 5) */}
                  <tr className="bg-[#1f4e78] text-white text-[10px] font-semibold">
                    <th className="py-2 px-1.5 text-center border-r border-slate-600">Policy year</th>
                    <th className="py-2 px-1.5 text-center border-r border-slate-600">Age</th>
                    <th className="py-2 px-1.5">Annual premium</th>
                    <th className="py-2 px-1.5">Allocation charge</th>
                    <th className="py-2 px-1.5">Admin charge</th>
                    <th className="py-2 px-1.5 border-r border-slate-500">Mortality rate /1000</th>
                    <th className="py-2 px-1.5 bg-sky-900">Mortality charge</th>
                    <th className="py-2 px-1.5 bg-sky-900">Fund mgmt + M&amp;E</th>
                    <th className="py-2 px-1.5 bg-sky-900">Fund value</th>
                    <th className="py-2 px-1.5 bg-sky-900">Surrender value</th>
                    <th className="py-2 px-1.5 bg-sky-900">Death benefit</th>
                    <th className="py-2 px-1.5 bg-sky-900 border-r border-sky-700">IRR cash flow</th>
                    <th className="py-2 px-1.5 bg-emerald-900">Mortality charge</th>
                    <th className="py-2 px-1.5 bg-emerald-900">Fund mgmt + M&amp;E</th>
                    <th className="py-2 px-1.5 bg-emerald-900">Fund value</th>
                    <th className="py-2 px-1.5 bg-emerald-900">Surrender value</th>
                    <th className="py-2 px-1.5 bg-emerald-900">Death benefit</th>
                    <th className="py-2 px-1.5 bg-emerald-900">IRR cash flow</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {illustration.rows.map((r) => {
                    const isMat = r.policyYear === illustration.policyTerm;
                    return (
                      <tr
                        key={r.policyYear}
                        className={isMat ? 'bg-emerald-50 font-bold text-emerald-950' : 'hover:bg-slate-50'}
                      >
                        <td className="py-1.5 px-1.5 text-center font-sans font-bold text-slate-800 border-r border-slate-100">{r.policyYear}</td>
                        <td className="py-1.5 px-1.5 text-center font-sans text-slate-600 border-r border-slate-100">{r.attainedAge}</td>
                        <td className="py-1.5 px-1.5 text-slate-800">{r.yearlyPremium > 0 ? fmtInt(r.yearlyPremium) : '-'}</td>
                        <td className="py-1.5 px-1.5 text-slate-600">{r.allocChargeAmt > 0 ? fmtInt(r.allocChargeAmt) : '-'}</td>
                        <td className="py-1.5 px-1.5 text-slate-600">{r.adminFee > 0 ? fmtInt(r.adminFee) : '-'}</td>
                        <td className="py-1.5 px-1.5 text-slate-600 border-r border-slate-200">{Number(r.mortalityRatePer1000 || 0).toFixed(3)}</td>

                        {/* Scenario 1 */}
                        <td className="py-1.5 px-1.5 bg-sky-50/30 text-slate-700">{r.mortalityChargeLow > 0 ? fmtInt(r.mortalityChargeLow) : '-'}</td>
                        <td className="py-1.5 px-1.5 bg-sky-50/30 text-slate-700">{r.fmcLow > 0 ? fmtInt(r.fmcLow) : '-'}</td>
                        <td className="py-1.5 px-1.5 bg-sky-50/50 font-semibold text-sky-900">{fmtInt(r.fundValueLow)}</td>
                        <td className="py-1.5 px-1.5 bg-sky-50/30 text-sky-800">{fmtInt(r.surrenderValueLow)}</td>
                        <td className="py-1.5 px-1.5 bg-sky-50/30 text-slate-800">{fmtInt(r.deathBenefitLow)}</td>
                        <td className="py-1.5 px-1.5 bg-sky-50/30 text-rose-700 border-r border-slate-200">{fmtCf(r.irrCashFlowLow ?? -r.yearlyPremium)}</td>

                        {/* Scenario 2 */}
                        <td className="py-1.5 px-1.5 bg-emerald-50/30 text-slate-700">{r.mortalityChargeHigh > 0 ? fmtInt(r.mortalityChargeHigh) : '-'}</td>
                        <td className="py-1.5 px-1.5 bg-emerald-50/30 text-slate-700">{r.fmcHigh > 0 ? fmtInt(r.fmcHigh) : '-'}</td>
                        <td className="py-1.5 px-1.5 bg-emerald-50/50 font-semibold text-emerald-900">{fmtInt(r.fundValueHigh)}</td>
                        <td className="py-1.5 px-1.5 bg-emerald-50/30 text-emerald-800">{fmtInt(r.surrenderValueHigh)}</td>
                        <td className="py-1.5 px-1.5 bg-emerald-50/30 text-slate-800">{fmtInt(r.deathBenefitHigh)}</td>
                        <td className="py-1.5 px-1.5 bg-emerald-50/30 text-rose-700">{fmtCf(r.irrCashFlowHigh ?? -r.yearlyPremium)}</td>
                      </tr>
                    );
                  })}
                  {/* Terminal Maturity Cash Flow Row (matches Excel Row 31) */}
                  <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300">
                    <td colSpan={6} className="py-2 px-2 text-left font-sans text-[11px] border-r border-slate-200">
                      Maturity Terminal Cash Flow (IRR)
                    </td>
                    <td colSpan={5} className="py-2 px-2 text-right text-slate-500">Maturity Value @ {illustration.lowReturnRate}%:</td>
                    <td className="py-2 px-1.5 text-sky-900 border-r border-slate-200">{fmtInt(illustration.maturityValueLow)}</td>
                    <td colSpan={5} className="py-2 px-2 text-right text-slate-500">Maturity Value @ {illustration.highReturnRate}%:</td>
                    <td className="py-2 px-1.5 text-emerald-900">{fmtInt(illustration.maturityValueHigh)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Fund Value by Policy Year Line Chart (matches Excel Chart A49:I66) */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
                  Fund value by policy year ({cur})
                </h4>
                <div className="flex items-center gap-4 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-sky-800">
                    <span className="w-3 h-0.5 bg-sky-600 inline-block" /> Scenario 1 ({illustration.lowReturnRate}%)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-800">
                    <span className="w-3 h-0.5 bg-emerald-600 inline-block" /> Scenario 2 ({illustration.highReturnRate}%)
                  </span>
                </div>
              </div>
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-44">
                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const y = padT + plotH * (1 - t);
                  return (
                    <g key={t}>
                      <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                      <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#64748b">
                        {fmtInt(maxFv * t)}
                      </text>
                    </g>
                  );
                })}
                <polyline fill="none" stroke="#0284c7" strokeWidth="2.2" points={toPoints((r) => r.fundValueLow)} />
                <polyline fill="none" stroke="#059669" strokeWidth="2.5" points={toPoints((r) => r.fundValueHigh)} />
                {chartData
                  .filter((_, idx) => idx === 0 || idx === chartData.length - 1 || (idx + 1) % 5 === 0)
                  .map((r) => {
                    const i = r.policyYear - 1;
                    const x = padL + (chartData.length > 1 ? (i / (chartData.length - 1)) * plotW : 0);
                    return (
                      <text key={r.policyYear} x={x} y={chartH - 6} textAnchor="middle" fontSize="9" fill="#64748b">
                        Yr {r.policyYear}
                      </text>
                    );
                  })}
              </svg>
            </div>
          </>
        ) : (
          <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <FileSpreadsheet className="w-4 h-4" />
            <span>Enter Sum Assured &amp; Term to view the Variable Universal Life Benefit Illustration.</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default VulBenefitIllustrationPanel;

/* ========================================================================= */
/* POLICY SCHEDULE ADDITIONAL PAGE: ANNEXURE A — VUL / UNIT LINKED BENEFIT   */
/* ILLUSTRATION (Identical to Proposal Benefit Illustration)                 */
/* ========================================================================= */
export const PolicyScheduleVulBenefitIllustrationPage: React.FC<{
  polNo: string;
  prospectName: string;
  prodCode: string;
  age: number;
  gender: string;
  term: number;
  ppt?: number;
  smoker?: boolean;
  sumAssured: number;
  annualPremium?: number;
}> = ({
  polNo,
  prospectName,
  prodCode,
  age,
  gender,
  term,
  ppt,
  smoker = false,
  sumAssured,
  annualPremium
}) => {
  return (
    <div
      style={{ breakBefore: 'page', pageBreakBefore: 'always' }}
      className="bg-white rounded-xl border-2 border-gray-800 shadow-lg p-6 md:p-8 max-w-6xl mx-auto space-y-4 font-serif text-gray-900 print:shadow-none print:border-gray-800 print:p-4 print:mt-0 mt-6"
    >
      <div className="border-b-4 border-double border-gray-800 pb-3">
        <div className="text-[11px] font-sans font-bold uppercase tracking-widest text-teal-800">
          KINSURE PLUS LIFE INSURANCE CORP. &bull; POLICY SCHEDULE — ADDITIONAL PAGE (ANNEXURE A)
        </div>
        <h2 className="text-xl font-extrabold text-gray-900 tracking-tight mt-0.5">
          VARIABLE UNIVERSAL LIFE (VUL) / UNIT LINKED BENEFIT ILLUSTRATION
        </h2>
        <p className="text-xs font-sans text-gray-600 mt-0.5">
          Attached to &amp; forming an integral part of Policy Contract{' '}
          <strong className="font-mono text-gray-900">{polNo}</strong>
        </p>
      </div>

      <div className="font-sans">
        <VulBenefitIllustrationPanel
          prospectName={prospectName}
          prodCode={prodCode}
          age={age}
          gender={gender}
          term={term}
          defaultPpt={ppt}
          defaultSmoker={smoker}
          sumAssured={sumAssured}
          initialPremium={annualPremium}
          autoRefreshKey={polNo}
        />
      </div>
    </div>
  );
};
