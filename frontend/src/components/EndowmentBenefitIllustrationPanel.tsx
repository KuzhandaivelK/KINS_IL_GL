import React, { useEffect, useState } from 'react';
import { getCurrencyCode } from '../utils/currency';
import {
  FileSpreadsheet,
  Download,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  TrendingUp,
  Award,
  DollarSign
} from 'lucide-react';
import { quoteService } from '../services/quoteService';
import { EndowmentBenefitIllustration } from '../types/quote';

interface Props {
  prospectName: string;
  prodCode: string;
  age: number;
  gender: string;
  term: number;
  sumAssured: number;
  annualPremium?: number;
  autoRefreshKey?: number;
  title?: string;
  subtitle?: string;
}

const fmt = (n: number) =>
  Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

export const EndowmentBenefitIllustrationPanel: React.FC<Props> = ({
  prospectName,
  prodCode,
  age,
  gender,
  term,
  sumAssured,
  annualPremium,
  autoRefreshKey = 0,
  title = '5. Endowment Policy Benefit Illustration',
  subtitle = 'Year-by-year projection showing Yearly Premium, Death Benefit, Surrender Value (Paid Premium × 0.65), and Maturity Value'
}) => {
  const [illustration, setIllustration] = useState<EndowmentBenefitIllustration | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildPayload = () => ({
    PROS_FULL_NAME: prospectName || 'Valued Prospect',
    PROS_PLAN: prodCode,
    PROS_AGE: Number(age || 30),
    PROS_GENDER: gender || 'M',
    PROS_TERM: Number(term || 10),
    PROS_SUM_ASSURED: Number(sumAssured || 0),
    PROS_PREMIUM: annualPremium && Number(annualPremium) > 0 ? Number(annualPremium) : undefined
  });

  const handleGenerate = async () => {
    if (!prodCode || !term || !sumAssured) {
      setError('Please select an Endowment Plan, Term, and Sum Assured first.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await quoteService.getBenefitIllustration(buildPayload());
      if (res.success && res.illustration) {
        setIllustration(res.illustration);
      } else {
        setIllustration(null);
        setError(res.message || 'Failed to build Endowment Benefit Illustration.');
      }
    } catch (err: any) {
      setIllustration(null);
      setError(err.message || 'Failed to build Endowment Benefit Illustration.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!prodCode || !term || !sumAssured) return;
    setDownloading(true);
    setError(null);
    try {
      await quoteService.downloadBenefitIllustrationPdf(buildPayload());
    } catch (err: any) {
      setError(err.message || 'Failed to download PDF file.');
    } finally {
      setDownloading(false);
    }
  };

  useEffect(() => {
    if (prodCode && term > 0 && sumAssured > 0) {
      handleGenerate();
    }
  }, [prodCode, autoRefreshKey]);

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl border-2 border-indigo-200 dark:border-indigo-800 p-6 shadow-sm space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
            {title}
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Generating...' : 'Generate Illustration'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading || !illustration}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
          >
            {downloading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>{downloading ? 'Preparing PDF...' : 'Download PDF'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {illustration && (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200">
              <div className="flex items-center justify-between text-[11px] font-bold text-blue-700 uppercase">
                <span>Yearly Premium</span>
                <DollarSign className="w-3.5 h-3.5" />
              </div>
              <div className="text-lg font-extrabold font-mono text-blue-900 mt-1">{getCurrencyCode()} {fmt(illustration.summary.yearlyPremium)}</div>
              <div className="text-[11px] text-blue-700/80">Total Paid ({illustration.policyTerm} yrs): {getCurrencyCode()} {fmt(illustration.summary.totalPaidPremium)}</div>
            </div>

            <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-200">
              <div className="flex items-center justify-between text-[11px] font-bold text-purple-700 uppercase">
                <span>Death Benefit</span>
                <ShieldCheck className="w-3.5 h-3.5" />
              </div>
              <div className="text-lg font-extrabold font-mono text-purple-900 mt-1">{getCurrencyCode()} {fmt(illustration.summary.peakDeathBenefit)}</div>
              <div className="text-[11px] text-purple-700/80">Guaranteed life protection</div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200">
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-800 uppercase">
                <span>Surrender Value (Final Yr)</span>
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
              <div className="text-lg font-extrabold font-mono text-amber-900 mt-1">{getCurrencyCode()} {fmt(illustration.summary.finalSurrenderValue)}</div>
              <div className="text-[11px] text-amber-800/80">Paid Premium &times; {illustration.surrenderFactor} (65%)</div>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700 uppercase">
                <span>Maturity Value</span>
                <Award className="w-3.5 h-3.5" />
              </div>
              <div className="text-lg font-extrabold font-mono text-emerald-800 mt-1">{getCurrencyCode()} {fmt(illustration.summary.maturityValue)}</div>
              <div className="text-[11px] text-emerald-700/80">Payable at end of Year {illustration.policyTerm}</div>
            </div>
          </div>

          {/* Year-by-Year Tabular Projection */}
          <div className="overflow-x-auto rounded-xl border border-gray-200">
            <table className="w-full text-xs text-left">
              <thead className="bg-indigo-950 text-white uppercase font-semibold">
                <tr>
                  <th className="py-2.5 px-3 text-center">Policy Year</th>
                  <th className="py-2.5 px-3 text-center">Attained Age</th>
                  <th className="py-2.5 px-3 text-right">Yearly Premium ({getCurrencyCode()})</th>
                  <th className="py-2.5 px-3 text-right">Cumulative Paid ({getCurrencyCode()})</th>
                  <th className="py-2.5 px-3 text-right">Death Benefit ({getCurrencyCode()})</th>
                  <th className="py-2.5 px-3 text-right">Surrender Value (Paid &times; 0.65)</th>
                  <th className="py-2.5 px-3 text-right">Maturity Value ({getCurrencyCode()})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {illustration.rows.map((r) => {
                  const isMaturity = r.policyYear === illustration.policyTerm;
                  return (
                    <tr
                      key={r.policyYear}
                      className={isMaturity ? 'bg-emerald-50 font-bold' : 'hover:bg-indigo-50/30'}
                    >
                      <td className="py-2 px-3 text-center font-mono font-bold text-indigo-700">Year {r.policyYear}</td>
                      <td className="py-2 px-3 text-center font-mono text-gray-700">{r.attainedAge}</td>
                      <td className="py-2 px-3 text-right font-mono">{getCurrencyCode()} {fmt(r.yearlyPremium)}</td>
                      <td className="py-2 px-3 text-right font-mono text-gray-700">{getCurrencyCode()} {fmt(r.cumulativePaidPremium)}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-purple-700">{getCurrencyCode()} {fmt(r.deathBenefit)}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-amber-800">{getCurrencyCode()} {fmt(r.surrenderValue)}</td>
                      <td className="py-2 px-3 text-right font-mono font-extrabold text-emerald-700">
                        {r.maturityValue > 0 ? `${getCurrencyCode()} ${fmt(r.maturityValue)}` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-indigo-50 border-t-2 border-indigo-200 font-extrabold text-indigo-950">
                <tr>
                  <td className="py-2.5 px-3 text-center" colSpan={2}>TOTAL / MATURITY</td>
                  <td className="py-2.5 px-3 text-right font-mono">{getCurrencyCode()} {fmt(illustration.summary.totalPaidPremium)}</td>
                  <td className="py-2.5 px-3 text-right font-mono">{getCurrencyCode()} {fmt(illustration.summary.totalPaidPremium)}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-purple-800">{getCurrencyCode()} {fmt(illustration.summary.peakDeathBenefit)}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-amber-900">{getCurrencyCode()} {fmt(illustration.summary.finalSurrenderValue)}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-emerald-800">{getCurrencyCode()} {fmt(illustration.summary.maturityValue)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <p className="text-[11px] text-gray-500">
            Note: Surrender Value is illustrated as Cumulative Paid Premium &times; 0.65 (65%). Maturity Value equals the Sum Assured payable upon survival to the end of Year {illustration.policyTerm}.
          </p>
        </>
      )}
    </div>
  );
};

export default EndowmentBenefitIllustrationPanel;

/* ========================================================================= */
/* POLICY SCHEDULE ADDITIONAL PAGE: ANNEXURE A — ENDOWMENT BENEFIT           */
/* ILLUSTRATION (Renders cleanly as Page 2 when printing Policy Schedule)    */
/* ========================================================================= */
export const PolicyScheduleBenefitIllustrationPage: React.FC<{
  polNo: string;
  prospectName: string;
  prodCode: string;
  age: number;
  gender: string;
  term: number;
  sumAssured: number;
  annualPremium?: number;
}> = ({ polNo, prospectName, prodCode, age, gender, term, sumAssured, annualPremium }) => {
  const [illustration, setIllustration] = useState<EndowmentBenefitIllustration | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!prodCode || !term || !sumAssured) return;
    quoteService
      .getBenefitIllustration({
        PROS_FULL_NAME: prospectName || 'Life Assured',
        PROS_PLAN: prodCode,
        PROS_AGE: Number(age || 30),
        PROS_GENDER: gender || 'M',
        PROS_TERM: Number(term || 10),
        PROS_SUM_ASSURED: Number(sumAssured || 0),
        PROS_PREMIUM: annualPremium && Number(annualPremium) > 0 ? Number(annualPremium) : undefined
      })
      .then((res) => {
        if (active && res.success && res.illustration) {
          setIllustration(res.illustration);
        } else if (active) {
          setIllustration(null);
        }
      })
      .catch(() => {
        if (active) setIllustration(null);
      });
    return () => {
      active = false;
    };
  }, [polNo, prodCode, age, gender, term, sumAssured, annualPremium]);

  if (!illustration) return null;

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await quoteService.downloadBenefitIllustrationPdf({
        PROS_FULL_NAME: prospectName || 'Life Assured',
        PROS_PLAN: prodCode,
        PROS_AGE: Number(age || 30),
        PROS_GENDER: gender || 'M',
        PROS_TERM: Number(term || 10),
        PROS_SUM_ASSURED: Number(sumAssured || 0),
        PROS_PREMIUM: annualPremium && Number(annualPremium) > 0 ? Number(annualPremium) : undefined
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      style={{ breakBefore: 'page', pageBreakBefore: 'always' }}
      className="bg-white rounded-xl border-2 border-gray-800 shadow-lg p-8 md:p-10 max-w-4xl mx-auto space-y-6 font-serif text-gray-900 print:shadow-none print:border-gray-800 print:p-6 print:mt-0 mt-6"
    >
      {/* Annexure Page Header */}
      <div className="border-b-4 border-double border-gray-800 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-sans font-bold uppercase tracking-widest text-indigo-800">
            KINSURE PLUS LIFE INSURANCE CORP. &bull; POLICY SCHEDULE — ADDITIONAL PAGE (ANNEXURE A)
          </div>
          <h2 className="text-xl font-extrabold text-gray-900 tracking-tight mt-0.5">
            ENDOWMENT POLICY BENEFIT ILLUSTRATION
          </h2>
          <p className="text-xs font-sans text-gray-600 mt-0.5">
            Attached to &amp; forming an integral part of Policy Contract <strong className="font-mono text-gray-900">{polNo}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={downloading}
          className="print:hidden inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-sans text-xs font-bold shadow-xs disabled:opacity-50 cursor-pointer shrink-0"
        >
          {downloading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
          <span>{downloading ? 'Preparing PDF...' : 'Download Illustration PDF'}</span>
        </button>
      </div>

      {/* Policy Snapshot Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 p-4 rounded-lg border border-gray-300 font-sans text-xs">
        <div>
          <span className="text-[10px] text-gray-500 uppercase font-bold block">Policy Number</span>
          <strong className="font-mono text-gray-900">{polNo}</strong>
        </div>
        <div>
          <span className="text-[10px] text-gray-500 uppercase font-bold block">Life Assured</span>
          <strong className="text-gray-900">{illustration.prospectName}</strong>
        </div>
        <div>
          <span className="text-[10px] text-gray-500 uppercase font-bold block">Endowment Plan</span>
          <strong className="text-gray-900">{illustration.prodCode} — {illustration.prodName}</strong>
        </div>
        <div>
          <span className="text-[10px] text-gray-500 uppercase font-bold block">Term / Sum Assured</span>
          <strong className="font-mono text-gray-900">{illustration.policyTerm} Yrs / {getCurrencyCode()} {fmt(illustration.sumAssured)}</strong>
        </div>
      </div>

      {/* Year-by-Year Tabular Schedule */}
      <div className="overflow-x-auto font-sans">
        <table className="w-full text-xs border border-gray-400 border-collapse">
          <thead>
            <tr className="bg-gray-900 text-white uppercase">
              <th className="py-2 px-2.5 border border-gray-600 text-center">Year</th>
              <th className="py-2 px-2.5 border border-gray-600 text-center">Age</th>
              <th className="py-2 px-2.5 border border-gray-600 text-right">Yearly Premium ({getCurrencyCode()})</th>
              <th className="py-2 px-2.5 border border-gray-600 text-right">Cumulative Paid ({getCurrencyCode()})</th>
              <th className="py-2 px-2.5 border border-gray-600 text-right">Death Benefit ({getCurrencyCode()})</th>
              <th className="py-2 px-2.5 border border-gray-600 text-right">Surrender Value (Paid &times; 0.65)</th>
              <th className="py-2 px-2.5 border border-gray-600 text-right">Maturity Value ({getCurrencyCode()})</th>
            </tr>
          </thead>
          <tbody>
            {illustration.rows.map((r) => {
              const isMaturity = r.policyYear === illustration.policyTerm;
              return (
                <tr key={r.policyYear} className={isMaturity ? 'bg-emerald-50 font-bold' : r.policyYear % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                  <td className="py-1.5 px-2.5 border border-gray-300 text-center font-mono font-bold">{r.policyYear}</td>
                  <td className="py-1.5 px-2.5 border border-gray-300 text-center font-mono">{r.attainedAge}</td>
                  <td className="py-1.5 px-2.5 border border-gray-300 text-right font-mono">{getCurrencyCode()} {fmt(r.yearlyPremium)}</td>
                  <td className="py-1.5 px-2.5 border border-gray-300 text-right font-mono">{getCurrencyCode()} {fmt(r.cumulativePaidPremium)}</td>
                  <td className="py-1.5 px-2.5 border border-gray-300 text-right font-mono">{getCurrencyCode()} {fmt(r.deathBenefit)}</td>
                  <td className="py-1.5 px-2.5 border border-gray-300 text-right font-mono">{getCurrencyCode()} {fmt(r.surrenderValue)}</td>
                  <td className="py-1.5 px-2.5 border border-gray-300 text-right font-mono text-emerald-800">
                    {r.maturityValue > 0 ? `${getCurrencyCode()} ${fmt(r.maturityValue)}` : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-gray-100 font-extrabold text-gray-900">
              <td className="py-2 px-2.5 border border-gray-400 text-center" colSpan={2}>TOTAL / MATURITY</td>
              <td className="py-2 px-2.5 border border-gray-400 text-right font-mono">{getCurrencyCode()} {fmt(illustration.summary.totalPaidPremium)}</td>
              <td className="py-2 px-2.5 border border-gray-400 text-right font-mono">{getCurrencyCode()} {fmt(illustration.summary.totalPaidPremium)}</td>
              <td className="py-2 px-2.5 border border-gray-400 text-right font-mono">{getCurrencyCode()} {fmt(illustration.summary.peakDeathBenefit)}</td>
              <td className="py-2 px-2.5 border border-gray-400 text-right font-mono">{getCurrencyCode()} {fmt(illustration.summary.finalSurrenderValue)}</td>
              <td className="py-2 px-2.5 border border-gray-400 text-right font-mono text-emerald-800">{getCurrencyCode()} {fmt(illustration.summary.maturityValue)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Footer Note */}
      <div className="pt-3 border-t border-gray-300 font-sans text-[11px] text-gray-600 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <p>
          Surrender Value is illustrated at 65% of Cumulative Paid Premiums (Paid Premium &times; 0.65). Maturity Value is payable on survival to Year {illustration.policyTerm}.
        </p>
        <span className="font-mono text-[10px] text-gray-400 shrink-0">Page 2 — Annexure A ({polNo})</span>
      </div>
    </div>
  );
};
