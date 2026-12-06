import React, { useEffect, useState } from 'react';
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
  autoRefreshKey = 0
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
            5. Endowment Policy Benefit Illustration
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Year-by-year projection showing Yearly Premium, Death Benefit, Surrender Value (Paid Premium &times; 0.65), and Maturity Value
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
              <div className="text-lg font-extrabold font-mono text-blue-900 mt-1">${fmt(illustration.summary.yearlyPremium)}</div>
              <div className="text-[11px] text-blue-700/80">Total Paid ({illustration.policyTerm} yrs): ${fmt(illustration.summary.totalPaidPremium)}</div>
            </div>

            <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-200">
              <div className="flex items-center justify-between text-[11px] font-bold text-purple-700 uppercase">
                <span>Death Benefit</span>
                <ShieldCheck className="w-3.5 h-3.5" />
              </div>
              <div className="text-lg font-extrabold font-mono text-purple-900 mt-1">${fmt(illustration.summary.peakDeathBenefit)}</div>
              <div className="text-[11px] text-purple-700/80">Guaranteed life protection</div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200">
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-800 uppercase">
                <span>Surrender Value (Final Yr)</span>
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
              <div className="text-lg font-extrabold font-mono text-amber-900 mt-1">${fmt(illustration.summary.finalSurrenderValue)}</div>
              <div className="text-[11px] text-amber-800/80">Paid Premium &times; {illustration.surrenderFactor} (65%)</div>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700 uppercase">
                <span>Maturity Value</span>
                <Award className="w-3.5 h-3.5" />
              </div>
              <div className="text-lg font-extrabold font-mono text-emerald-800 mt-1">${fmt(illustration.summary.maturityValue)}</div>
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
                  <th className="py-2.5 px-3 text-right">Yearly Premium ($)</th>
                  <th className="py-2.5 px-3 text-right">Cumulative Paid ($)</th>
                  <th className="py-2.5 px-3 text-right">Death Benefit ($)</th>
                  <th className="py-2.5 px-3 text-right">Surrender Value (Paid &times; 0.65)</th>
                  <th className="py-2.5 px-3 text-right">Maturity Value ($)</th>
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
                      <td className="py-2 px-3 text-right font-mono">${fmt(r.yearlyPremium)}</td>
                      <td className="py-2 px-3 text-right font-mono text-gray-700">${fmt(r.cumulativePaidPremium)}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-purple-700">${fmt(r.deathBenefit)}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-amber-800">${fmt(r.surrenderValue)}</td>
                      <td className="py-2 px-3 text-right font-mono font-extrabold text-emerald-700">
                        {r.maturityValue > 0 ? `$${fmt(r.maturityValue)}` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-indigo-50 border-t-2 border-indigo-200 font-extrabold text-indigo-950">
                <tr>
                  <td className="py-2.5 px-3 text-center" colSpan={2}>TOTAL / MATURITY</td>
                  <td className="py-2.5 px-3 text-right font-mono">${fmt(illustration.summary.totalPaidPremium)}</td>
                  <td className="py-2.5 px-3 text-right font-mono">${fmt(illustration.summary.totalPaidPremium)}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-purple-800">${fmt(illustration.summary.peakDeathBenefit)}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-amber-900">${fmt(illustration.summary.finalSurrenderValue)}</td>
                  <td className="py-2.5 px-3 text-right font-mono text-emerald-800">${fmt(illustration.summary.maturityValue)}</td>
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
