import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Save,
  RefreshCw,
  FileSpreadsheet,
  Download,
  Trash2,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Plus,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { portalService } from '../../services/portalService';

interface PortalQuickQuotePanelProps {
  channel: 'B2C' | 'B2B';
  defaultProspectName?: string;
  defaultGender?: 'M' | 'F' | 'O';
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
  onProceedToProposal?: (prodCode: string) => void;
}

const PAGE_SIZE = 10;

export const PortalQuickQuotePanel: React.FC<PortalQuickQuotePanelProps> = ({
  channel,
  defaultProspectName = '',
  defaultGender = 'M',
  onSuccess,
  onError,
  onProceedToProposal
}) => {
  const [products, setProducts] = useState<any[]>([]);
  const [savedQuotes, setSavedQuotes] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [calculating, setCalculating] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  // Quote Form
  const [fullName, setFullName] = useState<string>(defaultProspectName);
  const [dob, setDob] = useState<string>('1992-05-15');
  const [age, setAge] = useState<number>(34);
  const [gender, setGender] = useState<'M' | 'F' | 'O'>(defaultGender);
  const [annSalary, setAnnSalary] = useState<number>(24000);
  const [planCode, setPlanCode] = useState<string>('');
  const [term, setTerm] = useState<number>(20);
  const [sumAssured, setSumAssured] = useState<number>(50000);

  // Selected Riders
  const [selectedRiders, setSelectedRiders] = useState<Record<string, { enabled: boolean; sa: number; name: string }>>({});

  // Calculation Result
  const [calcResult, setCalcResult] = useState<any>(null);

  // Endowment Benefit Illustration
  const [illustration, setIllustration] = useState<any>(null);
  const [loadingBi, setLoadingBi] = useState<boolean>(false);
  const [downloadingBiPdf, setDownloadingBiPdf] = useState<boolean>(false);

  // Pagination for Saved Quotes
  const [page, setPage] = useState<number>(1);

  const loadData = async () => {
    setLoading(true);
    try {
      const [prods, quotes] = await Promise.all([
        portalService.getQuickQuoteProducts(channel),
        portalService.getPortalQuickQuotes(channel)
      ]);
      setProducts(prods);
      setSavedQuotes(quotes);
      if (prods.length > 0 && !planCode) {
        setPlanCode(prods[0].PROD_CODE);
      }
    } catch (err: any) {
      onError(err.message || 'Failed to load Individual Life Quick Quote data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [channel]);

  useEffect(() => {
    if (defaultProspectName && !fullName) {
      setFullName(defaultProspectName);
    }
  }, [defaultProspectName]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.PROD_CODE === planCode) || null,
    [products, planCode]
  );

  const isEndowmentPlan = useMemo(() => {
    if (!selectedProduct) return false;
    const type = String(selectedProduct.PROD_TYPE || '').trim().toUpperCase();
    const name = String(selectedProduct.PROD_NAME || '').toUpperCase();
    return (
      type === 'E' ||
      type.includes('ENDOW') ||
      name.includes('ENDOW') ||
      type === 'U' ||
      type === 'ULIP' ||
      type === 'UNIT_LINKED' ||
      type === 'VUL' ||
      name.includes('UNIT LINKED') ||
      name.includes('VARIABLE UNIVERSAL') ||
      (selectedProduct as any).PROD_FUND_LINKED_YN === 'Y'
    );
  }, [selectedProduct]);

  const isUnitLinkedSelected = useMemo(() => {
    if (!selectedProduct) return false;
    const type = String(selectedProduct.PROD_TYPE || '').trim().toUpperCase();
    const name = String(selectedProduct.PROD_NAME || '').toUpperCase();
    return (
      type === 'U' ||
      type === 'ULIP' ||
      type === 'UNIT_LINKED' ||
      type === 'VUL' ||
      name.includes('UNIT LINKED') ||
      name.includes('VARIABLE UNIVERSAL') ||
      (selectedProduct as any).PROD_FUND_LINKED_YN === 'Y'
    );
  }, [selectedProduct]);

  // Reset rider options whenever selected product changes
  useEffect(() => {
    if (!selectedProduct) {
      setSelectedRiders({});
      return;
    }
    const covers: any[] = selectedProduct.covers || [];
    const riders = covers.filter((c) => {
      const flag = String(c.MPC_BASIC_RIDER_IND || c.COVER_TYPE || '').toUpperCase();
      return flag === 'R' || flag === 'RIDER';
    });
    const nextMap: Record<string, { enabled: boolean; sa: number; name: string }> = {};
    for (const r of riders) {
      const code = r.MPC_COVER_CODE || r.COVER_CODE;
      nextMap[code] = {
        enabled: false,
        sa: Math.round(sumAssured * 0.5),
        name: r.COVER_NAME || code
      };
    }
    setSelectedRiders(nextMap);
    setCalcResult(null);
    setIllustration(null);
  }, [planCode, selectedProduct]);

  const handleDobChange = (val: string) => {
    setDob(val);
    if (val) {
      const birth = new Date(val);
      const today = new Date();
      let computed = today.getFullYear() - birth.getFullYear();
      const m = today.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) computed--;
      if (!isNaN(computed) && computed >= 1 && computed <= 100) {
        setAge(computed);
      }
    }
  };

  const handleCalculate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!planCode) {
      onError('Please select an Individual Life plan.');
      return;
    }
    setCalculating(true);
    setIllustration(null);
    try {
      const riderPayload = Object.entries(selectedRiders)
        .filter(([, cfg]) => cfg.enabled && cfg.sa > 0)
        .map(([code, cfg]) => ({ PRIDER_CODE: code, PRIDER_SUM_ASSURED: Number(cfg.sa) }));

      const res = await portalService.calculateQuickQuote(channel, {
        PROS_PLAN: planCode,
        PROS_AGE: Number(age),
        PROS_GENDER: gender,
        PROS_TERM: Number(term),
        PROS_SUM_ASSURED: Number(sumAssured),
        riders: riderPayload
      });
      const calc = res?.calculation || res;
      const riderList = Array.isArray(calc?.riderPremiums)
        ? calc.riderPremiums
        : Array.isArray(calc?.riderBreakdown)
        ? calc.riderBreakdown.map((r: any) => ({ riderCode: r.PRIDER_CODE, premium: Number(r.PRIDER_PREMIUM || 0) }))
        : [];
      const totalRiderPremium = riderList.reduce((sum: number, r: any) => sum + Number(r.premium || 0), 0);
      setCalcResult({
        ...calc,
        riderPremiums: riderList,
        totalRiderPremium: Math.round(totalRiderPremium * 100) / 100
      });
    } catch (err: any) {
      setCalcResult(null);
      onError(err.message || 'Premium calculation failed');
    } finally {
      setCalculating(false);
    }
  };

  const handleGenerateIllustration = async () => {
    if (!planCode) return;
    setLoadingBi(true);
    try {
      const yearlyPrem = calcResult ? Number(calcResult.basicPremium || calcResult.totalPremium || 0) : undefined;
      const bi = await portalService.getQuickQuoteBenefitIllustration(channel, {
        PROS_PLAN: planCode,
        PROS_FULL_NAME: fullName || (channel === 'B2C' ? 'Customer' : 'Prospect'),
        PROS_AGE: Number(age),
        PROS_GENDER: gender,
        PROS_TERM: Number(term),
        PROS_SUM_ASSURED: Number(sumAssured),
        YEARLY_PREMIUM: yearlyPrem
      });
      setIllustration(bi);
    } catch (err: any) {
      onError(err.message || 'Failed to generate Endowment Benefit Illustration');
    } finally {
      setLoadingBi(false);
    }
  };

  const handleDownloadBiPdf = async () => {
    if (!planCode) return;
    setDownloadingBiPdf(true);
    try {
      const yearlyPrem = calcResult ? Number(calcResult.basicPremium || calcResult.totalPremium || 0) : undefined;
      await portalService.downloadQuickQuoteBenefitIllustrationPdf(channel, {
        PROS_PLAN: planCode,
        PROS_FULL_NAME: fullName || (channel === 'B2C' ? 'Customer' : 'Prospect'),
        PROS_AGE: Number(age),
        PROS_GENDER: gender,
        PROS_TERM: Number(term),
        PROS_SUM_ASSURED: Number(sumAssured),
        YEARLY_PREMIUM: yearlyPrem
      });
    } catch (err: any) {
      onError(err.message || 'Failed to download Benefit Illustration PDF');
    } finally {
      setDownloadingBiPdf(false);
    }
  };

  const handleSaveQuote = async () => {
    if (!fullName.trim()) {
      onError('Please enter Prospect / Life Assured Full Name before saving.');
      return;
    }
    if (!planCode) {
      onError('Please select an Individual Life plan.');
      return;
    }
    setSaving(true);
    try {
      const activeRiders = Object.entries(selectedRiders)
        .filter(([, cfg]) => cfg.enabled && cfg.sa > 0)
        .map(([code, cfg]) => {
          const calcRider = (calcResult?.riderPremiums || []).find((r: any) => r.riderCode === code);
          return {
            PRIDER_CODE: code,
            PRIDER_NAME: cfg.name,
            PRIDER_SUM_ASSURED: Number(cfg.sa),
            PRIDER_PREMIUM: calcRider ? Number(calcRider.premium || 0) : 0
          };
        });

      const res = await portalService.savePortalQuickQuote(channel, {
        PROS_FULL_NAME: fullName.trim(),
        PROS_DOB: dob || null,
        PROS_AGE: Number(age),
        PROS_GENDER: gender,
        PROS_ANN_SALARY: Number(annSalary || 0),
        PROS_PLAN: planCode,
        PROS_TERM: Number(term),
        PROS_SUM_ASSURED: Number(sumAssured),
        PROS_PREMIUM: calcResult ? Number(calcResult.basicPremium || 0) : 0,
        riders: activeRiders
      });

      onSuccess(res.message || 'Quick Quote saved successfully.');
      const updated = await portalService.getPortalQuickQuotes(channel);
      setSavedQuotes(updated);
      setPage(1);
    } catch (err: any) {
      onError(err.message || 'Failed to save Quick Quote');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteQuote = async (prosUid: number) => {
    try {
      const res = await portalService.deletePortalQuickQuote(channel, prosUid);
      onSuccess(res.message || 'Quick Quote removed.');
      setSavedQuotes((prev) => prev.filter((q) => q.PROS_UID !== prosUid));
    } catch (err: any) {
      onError(err.message || 'Failed to delete Quick Quote');
    }
  };

  const totalPages = Math.max(1, Math.ceil(savedQuotes.length / PAGE_SIZE));
  const paginatedQuotes = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return savedQuotes.slice(start, start + PAGE_SIZE);
  }, [savedQuotes, page]);

  const accentBg = channel === 'B2B' ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-blue-600 hover:bg-blue-700';
  const accentText = channel === 'B2B' ? 'text-indigo-700' : 'text-blue-700';
  const accentBadge = channel === 'B2B' ? 'bg-indigo-50 text-indigo-800 border-indigo-200' : 'bg-blue-50 text-blue-800 border-blue-200';

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-xl border ${accentBadge}`}>
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Individual Life (IL) Quick Quote {channel === 'B2B' ? '— Partner Desk' : '— Instant Quote'}
            </h2>
            <p className="text-xs text-slate-500">
              Calculate live Individual Life basic &amp; rider premiums, generate Endowment Benefit Illustrations (PDF), and save quotations.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Main Calculator + Live Result Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Input Form */}
        <form onSubmit={handleCalculate} className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">1. Prospect &amp; Plan Parameters</h3>
            {selectedProduct && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${accentBadge}`}>
                {selectedProduct.PROD_TYPE || 'IL'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Individual Life Plan *</label>
              <select
                value={planCode}
                onChange={(e) => setPlanCode(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold bg-white"
              >
                {products.length === 0 ? (
                  <option value="">No Individual Life plans available</option>
                ) : (
                  products.map((p) => (
                    <option key={p.PROD_CODE} value={p.PROD_CODE}>
                      {p.PROD_CODE} — {p.PROD_NAME} ({p.PROD_TYPE})
                    </option>
                  ))
                )}
              </select>
              {selectedProduct && (
                <div className="mt-1 text-[11px] text-slate-500">
                  Age: {selectedProduct.PROD_MIN_AGE ?? 18}–{selectedProduct.PROD_MAX_AGE ?? 65} yrs &bull; Term:{' '}
                  {selectedProduct.PROD_TERM_FM ?? 5}–{selectedProduct.PROD_TERM_TO ?? 35} yrs &bull; SA:{' '}
                  {Number(selectedProduct.PROD_MIN_SA || 0).toLocaleString()}–{Number(selectedProduct.PROD_MAX_SA || 0).toLocaleString()}
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Prospect / Life Assured Full Name *</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter full name"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Date of Birth</label>
              <input
                type="date"
                value={dob}
                onChange={(e) => handleDobChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Age (Yrs) *</label>
                <input
                  type="number"
                  min={18}
                  max={75}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'M' | 'F' | 'O')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="M">Male</option>
                  <option value="F">Female</option>
                  <option value="O">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Sum Assured *</label>
              <input
                type="number"
                step="any"
                min={1}
                value={sumAssured}
                onChange={(e) => setSumAssured(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Policy Term (Yrs) *</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={term}
                  onChange={(e) => setTerm(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Annual Income</label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={annSalary}
                  onChange={(e) => setAnnSalary(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
            </div>
          </div>

          {/* Optional Attached Riders */}
          {Object.keys(selectedRiders).length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                Optional Rider Covers
              </div>
              <div className="space-y-2">
                {Object.entries(selectedRiders).map(([code, cfg]) => (
                  <div
                    key={code}
                    className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border text-xs ${
                      cfg.enabled ? 'bg-teal-50/50 border-teal-200' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={cfg.enabled}
                        onChange={(e) =>
                          setSelectedRiders((prev) => ({
                            ...prev,
                            [code]: { ...prev[code], enabled: e.target.checked }
                          }))
                        }
                        className="rounded border-slate-300"
                      />
                      <span>
                        <span className="font-mono text-slate-500 mr-1">{code}</span>
                        {cfg.name}
                      </span>
                    </label>
                    {cfg.enabled && (
                      <input
                        type="number"
                        step="any"
                        min={1}
                        value={cfg.sa}
                        onChange={(e) =>
                          setSelectedRiders((prev) => ({
                            ...prev,
                            [code]: { ...prev[code], sa: Number(e.target.value) }
                          }))
                        }
                        className="w-32 rounded-lg border border-slate-300 px-2 py-1 text-right font-mono font-bold bg-white"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
            <button
              type="submit"
              disabled={calculating || !planCode}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white text-xs font-bold shadow-xs disabled:opacity-50 ${accentBg}`}
            >
              <Calculator className="w-4 h-4" />
              <span>{calculating ? 'Calculating...' : 'Calculate Premium'}</span>
            </button>

            <button
              type="button"
              onClick={handleSaveQuote}
              disabled={saving || !calcResult}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 shadow-xs disabled:opacity-40"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Quick Quote'}</span>
            </button>

            {isEndowmentPlan && (
              <button
                type="button"
                onClick={handleGenerateIllustration}
                disabled={loadingBi || !planCode}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-200 bg-teal-50 text-teal-800 text-xs font-bold hover:bg-teal-100 disabled:opacity-40"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{loadingBi ? 'Building...' : 'Benefit Illustration'}</span>
              </button>
            )}
          </div>
        </form>

        {/* Right: Live Premium Summary Card */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">2. Instant Premium Breakdown</h3>
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            </div>

            {!calcResult ? (
              <div className="py-10 text-center text-xs text-slate-400 space-y-2">
                <Calculator className="w-8 h-8 mx-auto text-slate-300" />
                <p className="font-semibold text-slate-600">Ready to calculate</p>
                <p>Select an Individual Life plan, enter prospect details, and click <strong>Calculate Premium</strong>.</p>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="p-4 rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 text-white space-y-1">
                  <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
                    Total Annual Premium
                  </div>
                  <div className="text-3xl font-black font-mono">
                    {Number(calcResult.totalPremium || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-[11px] text-emerald-300 font-semibold">
                    Basic: {Number(calcResult.basicPremium || 0).toFixed(2)} &bull; Riders:{' '}
                    {Number(calcResult.totalRiderPremium || 0).toFixed(2)}
                  </div>
                </div>

                {/* Modal Installment Estimates */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Semi-Annual', val: Number(calcResult.modalPremiums?.semiAnnual ?? Number(calcResult.totalPremium || 0) * 0.52) },
                    { label: 'Quarterly', val: Number(calcResult.modalPremiums?.quarterly ?? Number(calcResult.totalPremium || 0) * 0.265) },
                    { label: 'Monthly', val: Number(calcResult.modalPremiums?.monthly ?? Number(calcResult.totalPremium || 0) * 0.088) }
                  ].map((m) => (
                    <div key={m.label} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">{m.label}</div>
                      <div className={`text-sm font-black font-mono mt-0.5 ${accentText}`}>
                        {m.val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Rider Breakdown */}
                {Array.isArray(calcResult.riderPremiums) && calcResult.riderPremiums.length > 0 && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 font-bold text-slate-600 text-[11px]">
                      Selected Rider Premiums
                    </div>
                    <div className="divide-y divide-slate-100">
                      {calcResult.riderPremiums.map((rb: any) => (
                        <div key={rb.riderCode} className="px-3 py-2 flex items-center justify-between">
                          <span className="font-semibold text-slate-700">{rb.riderCode}</span>
                          <span className="font-mono font-bold text-slate-900">
                            {Number(rb.premium || 0).toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {calcResult && onProceedToProposal && (
            <button
              type="button"
              onClick={() => onProceedToProposal(planCode)}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
            >
              <span>Proceed to Online Proposal</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Endowment Policy Benefit Illustration Section (Shows only after Calculate Premium) */}
      {calcResult && illustration && (
        <div className="bg-white rounded-2xl border border-teal-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 bg-teal-50/70 border-b border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-teal-900">
                {isUnitLinkedSelected
                  ? 'Unit Linked Policy Benefit Illustration'
                  : 'Endowment Policy Benefit Illustration'}{' '}
                — {illustration.header?.prodName || planCode}
              </h3>
              <p className="text-[11px] text-teal-700">
                Yearly Premium, Death Benefit, Surrender Value (Paid Premium &times; 0.65), and Maturity Value projection.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadBiPdf}
              disabled={downloadingBiPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloadingBiPdf ? 'Downloading...' : 'Download Illustration PDF'}</span>
            </button>
          </div>
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase sticky top-0">
                <tr>
                  <th className="py-2.5 px-3 text-center">Policy Year</th>
                  <th className="py-2.5 px-3 text-center">Age</th>
                  <th className="py-2.5 px-3 text-right">Yearly Premium</th>
                  <th className="py-2.5 px-3 text-right">Cumulative Paid</th>
                  <th className="py-2.5 px-3 text-right">Death Benefit</th>
                  <th className="py-2.5 px-3 text-right">Surrender Value (65%)</th>
                  <th className="py-2.5 px-3 text-right">Maturity Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(illustration.rows || []).map((row: any) => (
                  <tr key={row.policyYear} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 text-center font-mono font-bold text-slate-700">{row.policyYear}</td>
                    <td className="py-2 px-3 text-center text-slate-600">{row.attainedAge}</td>
                    <td className="py-2 px-3 text-right font-mono">{Number(row.yearlyPremium).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                    <td className="py-2 px-3 text-right font-mono text-slate-600">{Number(row.cumulativePremium).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-blue-700">{Number(row.deathBenefit).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-amber-700">{Number(row.surrenderValue).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                    <td className="py-2 px-3 text-right font-mono font-black text-emerald-700">
                      {Number(row.maturityValue) > 0 ? Number(row.maturityValue).toLocaleString('en-US', { minimumFractionDigits: 2 }) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Saved Quick Quotes Register */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Saved Individual Life Quick Quotes ({savedQuotes.length})
            </h3>
            <p className="text-[11px] text-slate-500">
              {channel === 'B2B' ? 'Quotations generated by your partner organization.' : 'Your saved personal Individual Life quotations.'}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-3">Quote #</th>
                <th className="py-2.5 px-3">Prospect Name</th>
                <th className="py-2.5 px-3">Plan</th>
                <th className="py-2.5 px-3 text-center">Age / Term</th>
                <th className="py-2.5 px-3 text-right">Sum Assured</th>
                <th className="py-2.5 px-3 text-right">Total Premium</th>
                <th className="py-2.5 px-3">Created On</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedQuotes.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No saved Individual Life Quick Quotes yet. Calculate and click <strong>Save Quick Quote</strong> above.
                  </td>
                </tr>
              ) : (
                paginatedQuotes.map((q) => (
                  <tr key={q.PROS_UID} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900">#{q.PROS_UID}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">{q.PROS_FULL_NAME}</td>
                    <td className="py-2.5 px-3">
                      <span className="font-mono font-bold text-teal-700">{q.PROS_PLAN}</span>
                      {q.PLAN_NAME && <div className="text-[10px] text-slate-500">{q.PLAN_NAME}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-center text-slate-600">
                      {q.PROS_AGE || '—'} yrs / {q.PROS_TERM || '—'} yrs
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-800">
                      {Number(q.PROS_SUM_ASSURED || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-black text-emerald-700">
                      {Number(q.TOTAL_PREMIUM || q.PROS_PREMIUM || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px]">{q.PROS_CREATED_ON || '—'}</td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {onProceedToProposal && (
                          <button
                            type="button"
                            onClick={() => onProceedToProposal(q.PROS_PLAN)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 text-[11px] font-bold"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Apply</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteQuote(q.PROS_UID)}
                          title="Delete Quote"
                          className="p-1.5 rounded-md border border-red-200 text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {savedQuotes.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
            <span className="text-slate-600">
              Showing <strong>{(page - 1) * PAGE_SIZE + 1}</strong> to{' '}
              <strong>{Math.min(page * PAGE_SIZE, savedQuotes.length)}</strong> of{' '}
              <strong>{savedQuotes.length}</strong> quotes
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
