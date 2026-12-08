import React, { useState, useEffect, useRef } from 'react';
import { getCurrencyCode } from '../../utils/currency';
import {
  GitCompare,
  FilePlus2,
  TrendingUp,
  HeartHandshake,
  Upload,
  Download,
  CreditCard,
  Printer,
  X,
  RefreshCw,
  ArrowRightLeft,
  CheckCircle2,
  ShieldCheck
} from 'lucide-react';
import { portalService } from '../../services/portalService';

/* ========================================================================= */
/* 1. PRODUCT COMPARISON (MULTI-PRODUCT LIVE PKG_TARIFF)                     */
/* ========================================================================= */
export const B2CProductComparePanel: React.FC<{
  products: any[];
  onError: (m: string) => void;
  onSelectForProposal: (prodCode: string) => void;
}> = ({ products, onError, onSelectForProposal }) => {
  const [selected, setSelected] = useState<string[]>(() => products.slice(0, 3).map(p => p.PROD_CODE));
  const [age, setAge] = useState(32);
  const [term, setTerm] = useState(20);
  const [gender, setGender] = useState<'M' | 'F' | 'O'>('M');
  const [sumAssured, setSumAssured] = useState(250000);
  const [payFreq, setPayFreq] = useState('ANNUAL');
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const toggle = (code: string) => {
    setSelected(prev =>
      prev.includes(code) ? prev.filter(c => c !== code) : prev.length < 4 ? [...prev, code] : prev
    );
  };

  const handleCompare = async () => {
    if (selected.length === 0) return;
    setLoading(true);
    try {
      const data = await portalService.b2cCompareProducts({
        prodCodes: selected,
        age,
        term,
        gender,
        sumAssured,
        payFreq
      });
      setResults(data);
    } catch (err: any) {
      onError(err.message || 'Comparison failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <GitCompare className="w-4 h-4 text-cyan-600" />
            Side-by-Side Product Comparison
          </h2>
          <p className="text-xs text-gray-500">Pick up to 4 products and compare live actuarial premiums side by side</p>
        </div>
        <button
          type="button"
          disabled={loading || selected.length === 0}
          onClick={handleCompare}
          className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
        >
          {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <GitCompare className="w-3.5 h-3.5" />}
          <span>Compare Selected ({selected.length})</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {products.map(p => {
          const active = selected.includes(p.PROD_CODE);
          return (
            <button
              key={p.PROD_CODE}
              type="button"
              onClick={() => toggle(p.PROD_CODE)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                active ? 'bg-blue-600 text-white border-blue-600' : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
              }`}
            >
              {p.PROD_NAME} ({p.PROD_CODE})
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
        <div>
          <label className="block font-bold text-gray-600 mb-1">Age</label>
          <input type="number" min={18} max={70} value={age} onChange={e => setAge(Number(e.target.value))} className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg" />
        </div>
        <div>
          <label className="block font-bold text-gray-600 mb-1">Term (Yrs)</label>
          <input type="number" min={5} max={40} value={term} onChange={e => setTerm(Number(e.target.value))} className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg" />
        </div>
        <div>
          <label className="block font-bold text-gray-600 mb-1">Gender</label>
          <select value={gender} onChange={e => setGender(e.target.value as any)} className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg">
            <option value="M">Male</option>
            <option value="F">Female</option>
          </select>
        </div>
        <div>
          <label className="block font-bold text-gray-600 mb-1">Sum Assured ({getCurrencyCode()})</label>
          <input type="number" step={10000} value={sumAssured} onChange={e => setSumAssured(Number(e.target.value))} className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg font-mono" />
        </div>
        <div>
          <label className="block font-bold text-gray-600 mb-1">Frequency</label>
          <select value={payFreq} onChange={e => setPayFreq(e.target.value)} className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg">
            <option value="ANNUAL">ANNUAL</option>
            <option value="SEMI_ANNUAL">SEMI_ANNUAL</option>
            <option value="QUARTERLY">QUARTERLY</option>
            <option value="MONTHLY">MONTHLY</option>
          </select>
        </div>
      </div>

      {results.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {results.map(r => (
            <div key={r.prodCode} className="p-4 rounded-xl border border-blue-200 bg-blue-50/30 space-y-2 text-xs">
              <div className="font-mono text-[11px] font-bold text-blue-700">{r.prodCode}</div>
              <div className="text-sm font-bold text-gray-900">{r.prodName}</div>
              {r.available ? (
                <>
                  <div className="flex justify-between"><span>Base Tariff Rate:</span><strong className="font-mono">{r.baseRate} / {r.ratePer || 1000}</strong></div>
                  <div className="flex justify-between"><span>Annual Premium:</span><strong className="font-mono">{getCurrencyCode()} {Number(r.netAnnualPremium || 0).toLocaleString()}</strong></div>
                  <div className="flex justify-between text-sm pt-2 border-t border-blue-200">
                    <span className="font-bold">Installment:</span>
                    <strong className="font-mono text-emerald-700">{getCurrencyCode()} {Number(r.totalPayable || 0).toLocaleString()}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectForProposal(r.prodCode)}
                    className="w-full mt-2 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold"
                  >
                    Apply Online &rarr;
                  </button>
                </>
              ) : (
                <p className="text-amber-800 bg-amber-50 p-2 rounded border border-amber-200">{r.error}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ========================================================================= */
/* 2. ONLINE PROPOSAL SUBMISSION, TRACKING & FIRST PREMIUM CHECKOUT          */
/* ========================================================================= */
export const B2COnlineProposalPanel: React.FC<{
  products: any[];
  profile: any;
  preselectedProd?: string;
  onSuccess: (m: string) => void;
  onError: (m: string) => void;
  onOpenCheckout: (target: { purpose: 'FPR'; propNo: string; amount: number }) => void;
}> = ({ products, profile, preselectedProd, onSuccess, onError, onOpenCheckout }) => {
  const [proposals, setProposals] = useState<any[]>([]);
  const [prodCode, setProdCode] = useState(preselectedProd || products[0]?.PROD_CODE || '');
  const [term, setTerm] = useState(20);
  const [sumAssured, setSumAssured] = useState(250000);
  const [payFreq, setPayFreq] = useState('ANNUAL');
  const [occupation, setOccupation] = useState('Salaried Professional');
  const [annualIncome, setAnnualIncome] = useState(65000);
  const [smokerYn, setSmokerYn] = useState<'N' | 'Y'>('N');
  const [heightCm, setHeightCm] = useState(172);
  const [weightKg, setWeightKg] = useState(72);
  const [medicalHistory, setMedicalHistory] = useState('No chronic illness, hospitalizations, or surgeries in the last 5 years.');
  const [nomineeName, setNomineeName] = useState('');
  const [nomineeRelation, setNomineeRelation] = useState('SPOUSE');
  const [submitting, setSubmitting] = useState(false);

  const loadProposals = async () => {
    try {
      const list = await portalService.b2cGetProposals();
      setProposals(list);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    loadProposals();
  }, []);

  useEffect(() => {
    if (preselectedProd) setProdCode(preselectedProd);
  }, [preselectedProd]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await portalService.b2cSubmitProposal({
        prodCode,
        term,
        premPayTerm: term,
        sumAssured,
        payFreq,
        occupation,
        annualIncome,
        smokerYn,
        heightCm,
        weightKg,
        medicalHistory,
        nomineeName,
        nomineeRelation,
        fullName: profile?.FULL_NAME,
        dob: profile?.DOB || '1992-01-01',
        gender: profile?.GENDER || 'M'
      });
      onSuccess(res.message);
      setNomineeName('');
      await loadProposals();
    } catch (err: any) {
      onError(err.message || 'Online proposal submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form onSubmit={handleSubmit} className="lg:col-span-5 bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3 text-xs">
        <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2 border-b border-gray-100 pb-2">
          <FilePlus2 className="w-4 h-4 text-blue-600" />
          Apply Online (Proposal + Medical + Nominee)
        </h2>
        <div>
          <label className="block font-bold text-gray-700 mb-1">Life Insurance Plan *</label>
          <select required value={prodCode} onChange={e => setProdCode(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
            {products.map(p => <option key={p.PROD_CODE} value={p.PROD_CODE}>{p.PROD_NAME} ({p.PROD_CODE})</option>)}
          </select>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block font-bold text-gray-700 mb-1">Sum Assured ({getCurrencyCode()})</label>
            <input type="number" min={10000} step={10000} value={sumAssured} onChange={e => setSumAssured(Number(e.target.value))} className="w-full px-2 py-2 border border-gray-300 rounded-lg font-mono" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Term (Yrs)</label>
            <input type="number" min={5} max={40} value={term} onChange={e => setTerm(Number(e.target.value))} className="w-full px-2 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Frequency</label>
            <select value={payFreq} onChange={e => setPayFreq(e.target.value)} className="w-full px-2 py-2 border border-gray-300 rounded-lg">
              <option value="ANNUAL">ANNUAL</option>
              <option value="SEMI_ANNUAL">SEMI_ANNUAL</option>
              <option value="QUARTERLY">QUARTERLY</option>
              <option value="MONTHLY">MONTHLY</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block font-bold text-gray-700 mb-1">Occupation</label>
            <input type="text" value={occupation} onChange={e => setOccupation(e.target.value)} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Annual Income ({getCurrencyCode()})</label>
            <input type="number" value={annualIncome} onChange={e => setAnnualIncome(Number(e.target.value))} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg font-mono" />
          </div>
        </div>
        <div className="p-3 bg-gray-50 rounded-lg border border-gray-200 space-y-2">
          <div className="font-bold text-gray-800 uppercase text-[10px]">Health &amp; Medical Questionnaire</div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] text-gray-600">Smoker?</label>
              <select value={smokerYn} onChange={e => setSmokerYn(e.target.value as any)} className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white">
                <option value="N">No</option>
                <option value="Y">Yes</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-gray-600">Height (cm)</label>
              <input type="number" value={heightCm} onChange={e => setHeightCm(Number(e.target.value))} className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white" />
            </div>
            <div>
              <label className="block text-[10px] text-gray-600">Weight (kg)</label>
              <input type="number" value={weightKg} onChange={e => setWeightKg(Number(e.target.value))} className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white" />
            </div>
          </div>
          <textarea rows={2} value={medicalHistory} onChange={e => setMedicalHistory(e.target.value)} className="w-full px-2 py-1.5 border border-gray-300 rounded bg-white" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block font-bold text-gray-700 mb-1">Primary Nominee Name *</label>
            <input type="text" required value={nomineeName} onChange={e => setNomineeName(e.target.value)} placeholder="Full name" className="w-full px-2.5 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Relationship</label>
            <select value={nomineeRelation} onChange={e => setNomineeRelation(e.target.value)} className="w-full px-2 py-2 border border-gray-300 rounded-lg">
              <option value="SPOUSE">Spouse</option>
              <option value="CHILD">Child</option>
              <option value="PARENT">Parent</option>
              <option value="SIBLING">Sibling</option>
            </select>
          </div>
        </div>
        <button type="submit" disabled={submitting} className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold">
          {submitting ? 'Submitting Proposal...' : 'Submit Online Proposal'}
        </button>
      </form>

      <div className="lg:col-span-7 bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-gray-900">Proposal Tracking ({proposals.length})</h2>
          <button type="button" onClick={loadProposals} className="text-xs font-bold text-blue-600 hover:underline">Refresh</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
              <tr>
                <th className="py-2 px-3">Proposal No</th>
                <th className="py-2 px-3">Product</th>
                <th className="py-2 px-3 text-right">Sum Assured</th>
                <th className="py-2 px-3 text-right">Premium</th>
                <th className="py-2 px-3 text-center">Status / FPR</th>
                <th className="py-2 px-3 text-right">Checkout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {proposals.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-gray-400">No online proposals submitted yet.</td></tr>
              ) : (
                proposals.map(pr => (
                  <tr key={pr.PROP_NO} className="hover:bg-blue-50/20">
                    <td className="py-2.5 px-3 font-mono font-bold text-blue-700">{pr.PROP_NO}</td>
                    <td className="py-2.5 px-3">{pr.PROD_NAME}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{getCurrencyCode()} {Number(pr.SUM_ASSURED || 0).toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">{getCurrencyCode()} {Number(pr.TOTAL_PAYABLE || 0).toLocaleString()}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">{pr.PROP_STATUS}</span>
                      <span className="block text-[10px] text-gray-500 mt-0.5">FPR: {pr.FPR_STATUS || 'PENDING'}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {pr.FPR_STATUS !== 'COLLECTED' ? (
                        <button
                          type="button"
                          onClick={() => onOpenCheckout({ purpose: 'FPR', propNo: pr.PROP_NO, amount: Number(pr.TOTAL_PAYABLE || 0) })}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold"
                        >
                          Pay FPR
                        </button>
                      ) : (
                        <span className="text-[11px] font-bold text-emerald-700">Paid ✓</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 3. ULIP FUND VALUE ENQUIRY & LIVE FUND SWITCHING                          */
/* ========================================================================= */
export const B2CUlipPanel: React.FC<{ onSuccess: (m: string) => void; onError: (m: string) => void }> = ({ onSuccess, onError }) => {
  const [ulip, setUlip] = useState<any>(null);
  const [polNo, setPolNo] = useState('');
  const [fromFund, setFromFund] = useState('EQ-GROWTH');
  const [toFund, setToFund] = useState('DEBT-SEC');
  const [switchPct, setSwitchPct] = useState(25);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);

  const loadUlip = async () => {
    setLoading(true);
    try {
      const data = await portalService.b2cGetUlipFunds();
      setUlip(data);
      if (data.holdings?.length > 0 && !polNo) {
        setPolNo(data.holdings[0].POL_NO);
        setFromFund(data.holdings[0].FUND_CODE);
      }
    } catch (err: any) {
      onError(err.message || 'Failed to load ULIP portfolio');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUlip();
  }, []);

  const handleSwitch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSwitching(true);
    try {
      const res = await portalService.b2cSwitchUlipFund({ polNo, fromFundCode: fromFund, toFundCode: toFund, switchPct });
      onSuccess(res.message);
      await loadUlip();
    } catch (err: any) {
      onError(err.message || 'Fund switch failed');
    } finally {
      setSwitching(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-xs text-gray-500"><RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />Loading ULIP Fund NAVs &amp; Holdings...</div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-200">
          <div className="text-xs text-gray-500">Total ULIP Fund Value [Sample]</div>
          <div className="text-2xl font-extrabold font-mono text-blue-700 mt-1">
            {getCurrencyCode()} {Number(ulip?.summary?.totalFundValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200">
          <div className="text-xs text-gray-500">Unrealized Gain / Loss</div>
          <div className="text-2xl font-extrabold font-mono text-emerald-700 mt-1">
            +{getCurrencyCode()} {Number(ulip?.summary?.totalGain || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200">
          <div className="text-xs text-gray-500">Active Fund Holdings</div>
          <div className="text-2xl font-extrabold text-gray-900 mt-1">{ulip?.summary?.holdingsCount || 0} Funds</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-gray-200 space-y-3">
          <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-blue-600" /> Policy Unit Holdings &amp; Live NAV</h3>
          <table className="w-full text-xs text-left">
            <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
              <tr>
                <th className="py-2 px-3">Policy</th>
                <th className="py-2 px-3">Fund</th>
                <th className="py-2 px-3 text-right">Units</th>
                <th className="py-2 px-3 text-right">NAV</th>
                <th className="py-2 px-3 text-right">Market Value</th>
                <th className="py-2 px-3 text-right">Alloc %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(ulip?.holdings || []).map((h: any) => (
                <tr key={h.HOLDING_ID}>
                  <td className="py-2 px-3 font-mono font-bold text-blue-700">{h.POL_NO}</td>
                  <td className="py-2 px-3"><div className="font-bold">{h.FUND_CODE}</div><div className="text-[10px] text-gray-500">{h.FUND_NAME}</div></td>
                  <td className="py-2 px-3 text-right font-mono">{Number(h.UNITS_HELD).toLocaleString()}</td>
                  <td className="py-2 px-3 text-right font-mono">{getCurrencyCode()} {Number(h.CURRENT_NAV).toFixed(4)}</td>
                  <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">{getCurrencyCode()} {Number(h.MARKET_VALUE).toLocaleString()}</td>
                  <td className="py-2 px-3 text-right font-mono font-semibold">{h.ALLOCATION_PCT}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={handleSwitch} className="bg-white p-5 rounded-xl border border-indigo-200 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-indigo-950 flex items-center gap-2"><ArrowRightLeft className="w-4 h-4 text-indigo-600" /> Execute ULIP Fund Switch</h3>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Policy No</label>
            <input type="text" required value={polNo} onChange={e => setPolNo(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Switch From Fund</label>
            <select value={fromFund} onChange={e => setFromFund(e.target.value)} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg">
              {(ulip?.funds || []).map((f: any) => <option key={f.FUND_CODE} value={f.FUND_CODE}>{f.FUND_CODE} — NAV {getCurrencyCode()} {f.NAV_PRICE}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Switch To Fund</label>
            <select value={toFund} onChange={e => setToFund(e.target.value)} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg">
              {(ulip?.funds || []).map((f: any) => <option key={f.FUND_CODE} value={f.FUND_CODE}>{f.FUND_CODE} — NAV {getCurrencyCode()} {f.NAV_PRICE}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Switch Percentage (%)</label>
            <input type="number" min={1} max={100} value={switchPct} onChange={e => setSwitchPct(Number(e.target.value))} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono font-bold" />
          </div>
          <button type="submit" disabled={switching} className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold">
            {switching ? 'Switching Units...' : 'Execute Fund Switch'}
          </button>
        </form>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 4. CLAIMS INTIMATION & DOCUMENTS PANEL (REUSABLE FOR B2C & B2B)           */
/* ========================================================================= */
export const PortalClaimsAndDocsPanel: React.FC<{
  portal: 'B2C' | 'B2B';
  policies: any[];
  claims: any[];
  defaultIntimant?: string;
  onSuccess: (m: string) => void;
  onError: (m: string) => void;
  onRefresh: () => void;
}> = ({ portal, policies, claims, defaultIntimant, onSuccess, onError, onRefresh }) => {
  const [polNo, setPolNo] = useState(policies[0]?.POL_NO || '');
  const [claimType, setClaimType] = useState('DEATH');
  const [dateOfLoss, setDateOfLoss] = useState(new Date().toISOString().slice(0, 10));
  const [causeOfLoss, setCauseOfLoss] = useState('');
  const [intimantName, setIntimantName] = useState(defaultIntimant || '');
  const [claimedAmount, setClaimedAmount] = useState(100000);
  const [submitting, setSubmitting] = useState(false);

  // Documents state
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [docs, setDocs] = useState<any[]>([]);
  const [refType, setRefType] = useState(portal === 'B2C' ? 'KYC' : 'EOI');
  const [docType, setDocType] = useState(portal === 'B2C' ? 'NATIONAL_ID' : 'PARTNER_LICENSE');
  const [uploading, setUploading] = useState(false);

  const loadDocs = async () => {
    try {
      const list = await portalService.portalGetDocuments(portal);
      setDocs(list);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    loadDocs();
  }, []);

  const handleIntimate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await portalService.portalIntimateClaim(portal, {
        polNo,
        claimType,
        dateOfLoss,
        causeOfLoss,
        intimantName,
        claimedAmount
      });
      onSuccess(res.message);
      setCauseOfLoss('');
      onRefresh();
    } catch (err: any) {
      onError(err.message || 'Claim intimation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await portalService.portalUploadDocument(portal, file, { refType, refNo: polNo || undefined, docType });
      onSuccess(res.message);
      await loadDocs();
      onRefresh();
    } catch (err: any) {
      onError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleIntimate} className="bg-white p-5 rounded-xl border border-gray-200 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2"><HeartHandshake className="w-4 h-4 text-rose-600" /> Online Claim Intimation (FNOL)</h3>
          <select value={polNo} onChange={e => setPolNo(e.target.value)} required className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono">
            <option value="">-- Select Policy --</option>
            {policies.map(p => <option key={p.POL_NO} value={p.POL_NO}>{p.POL_NO} — {p.PAS_NAME || p.PROD_NAME}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select value={claimType} onChange={e => setClaimType(e.target.value)} className="px-2 py-2 border border-gray-300 rounded-lg">
              <option value="DEATH">Death Benefit</option>
              <option value="CRITICAL_ILLNESS">Critical Illness</option>
              <option value="TPD">Total Permanent Disability</option>
              <option value="ACCIDENTAL">Accidental Benefit</option>
            </select>
            <input type="date" value={dateOfLoss} onChange={e => setDateOfLoss(e.target.value)} className="px-2 py-2 border border-gray-300 rounded-lg font-mono" />
          </div>
          <input type="text" required placeholder="Intimant Full Name *" value={intimantName} onChange={e => setIntimantName(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          <input type="text" required placeholder="Cause of Loss / Clinical Reason *" value={causeOfLoss} onChange={e => setCauseOfLoss(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          <input type="number" min={1} required value={claimedAmount} onChange={e => setClaimedAmount(Number(e.target.value))} placeholder="Claimed Amount ({getCurrencyCode()})" className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
          <button type="submit" disabled={submitting} className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold">
            {submitting ? 'Filing Claim...' : 'Intimate Claim'}
          </button>
        </form>

        <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-gray-200 space-y-3">
          <h3 className="text-sm font-bold text-gray-900">Claims Tracking ({claims.length})</h3>
          <table className="w-full text-xs text-left">
            <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
              <tr>
                <th className="py-2 px-3">Claim No</th>
                <th className="py-2 px-3">Policy</th>
                <th className="py-2 px-3">Type</th>
                <th className="py-2 px-3">Intimated</th>
                <th className="py-2 px-3 text-right">Amount</th>
                <th className="py-2 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {claims.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-gray-400">No claims registered yet.</td></tr>
              ) : (
                claims.map((c: any) => (
                  <tr key={c.CLAIM_NO}>
                    <td className="py-2 px-3 font-mono font-bold text-rose-700">{c.CLAIM_NO}</td>
                    <td className="py-2 px-3 font-mono">{c.POL_NO}</td>
                    <td className="py-2 px-3">{c.CLAIM_TYPE}</td>
                    <td className="py-2 px-3 font-mono">{c.INTIMATION_DATE}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold">{getCurrencyCode()} {Number(c.CLAIMED_AMOUNT || 0).toLocaleString()}</td>
                    <td className="py-2 px-3"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">{c.CLAIM_STATUS}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Secure Document Upload Vault */}
      <div className="bg-white p-5 rounded-xl border border-gray-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2"><Upload className="w-4 h-4 text-blue-600" /> Secure KYC &amp; Document Vault ({docs.length})</h3>
            <p className="text-xs text-gray-500">Upload National ID, Passport, Medical Reports, EOI, or Claim supporting files</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select value={refType} onChange={e => setRefType(e.target.value)} className="px-2 py-1.5 border border-gray-300 rounded-lg">
              <option value="KYC">KYC Verification</option>
              <option value="PROPOSAL">Proposal</option>
              <option value="CLAIM">Claim Evidence</option>
              <option value="EOI">Medical / EOI</option>
              <option value="PARTNER">Partner License</option>
            </select>
            <select value={docType} onChange={e => setDocType(e.target.value)} className="px-2 py-1.5 border border-gray-300 rounded-lg">
              <option value="NATIONAL_ID">National ID</option>
              <option value="PASSPORT">Passport</option>
              <option value="MEDICAL_REPORT">Medical Report</option>
              <option value="CLAIM_PROOF">Claim Proof</option>
              <option value="PARTNER_LICENSE">Broker / Agent License</option>
            </select>
            <input ref={fileRef} type="file" onChange={handleFileUpload} className="hidden" />
            <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()} className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Uploading...' : 'Upload File'}</span>
            </button>
          </div>
        </div>
        <table className="w-full text-xs text-left">
          <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
            <tr>
              <th className="py-2 px-3">Doc No</th>
              <th className="py-2 px-3">Category</th>
              <th className="py-2 px-3">File Name</th>
              <th className="py-2 px-3">Uploaded At</th>
              <th className="py-2 px-3 text-right">Download</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {docs.length === 0 ? (
              <tr><td colSpan={5} className="py-6 text-center text-gray-400">No documents uploaded yet.</td></tr>
            ) : (
              docs.map(d => (
                <tr key={d.DOC_ID}>
                  <td className="py-2 px-3 font-mono font-bold text-blue-700">{d.DOC_NO}</td>
                  <td className="py-2 px-3">{d.REF_TYPE} / {d.DOC_TYPE}</td>
                  <td className="py-2 px-3 font-medium text-gray-900">{d.FILE_NAME}</td>
                  <td className="py-2 px-3 font-mono text-gray-500">{d.CREATED_AT}</td>
                  <td className="py-2 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => portalService.portalDownloadDocument(portal, d.DOC_ID, d.FILE_NAME)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded font-bold"
                    >
                      <Download className="w-3 h-3" /> Download
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 5. ONLINE PAYMENT GATEWAY CHECKOUT MODAL & PRINTABLE POLICY DOC MODAL     */
/* ========================================================================= */
export const B2CPaymentCheckoutModal: React.FC<{
  target: { purpose: 'FPR' | 'RPR'; propNo?: string; polNo?: string; amount: number };
  onClose: () => void;
  onSuccess: (m: string) => void;
  onError: (m: string) => void;
}> = ({ target, onClose, onSuccess, onError }) => {
  const [method, setMethod] = useState<'CARD' | 'BANK_TRANSFER' | 'WALLET'>('CARD');
  const [cardNo, setCardNo] = useState('4532 •••• •••• 8842');
  const [processing, setProcessing] = useState(false);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessing(true);
    try {
      const res = await portalService.b2cPaymentCheckout({
        purpose: target.purpose,
        propNo: target.propNo,
        polNo: target.polNo,
        paymentMethod: method,
        cardLast4: cardNo.replace(/\D/g, '').slice(-4) || '8842'
      });
      onSuccess(res.message);
      onClose();
    } catch (err: any) {
      onError(err.message || 'Payment checkout failed');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <form onSubmit={handlePay} className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-gray-200">
        <div className="bg-gradient-to-r from-blue-800 to-cyan-700 p-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5" />
            <div>
              <h3 className="text-sm font-bold">KINSURE Online Payment Gateway</h3>
              <p className="text-[11px] text-cyan-100">{target.purpose === 'FPR' ? `Proposal ${target.propNo}` : `Policy ${target.polNo}`}</p>
            </div>
          </div>
          <button type="button" onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-4 text-xs">
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex justify-between items-center">
            <span className="font-bold text-emerald-900">Amount Due:</span>
            <span className="text-xl font-extrabold font-mono text-emerald-700">{getCurrencyCode()} {Number(target.amount || 0).toLocaleString()}</span>
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Payment Method</label>
            <select value={method} onChange={e => setMethod(e.target.value as any)} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-semibold">
              <option value="CARD">Credit / Debit Card (Visa / Mastercard)</option>
              <option value="BANK_TRANSFER">Direct Bank Transfer (EFT)</option>
              <option value="WALLET">Digital Wallet</option>
            </select>
          </div>
          {method === 'CARD' && (
            <div>
              <label className="block font-bold text-gray-700 mb-1">Card Number (Demo Gateway)</label>
              <input type="text" value={cardNo} onChange={e => setCardNo(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
            </div>
          )}
          <div className="flex items-center gap-2 text-[11px] text-gray-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Posts receipt, GL accounting voucher, and advances policy due schedule.</span>
          </div>
          <button type="submit" disabled={processing} className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-bold flex items-center justify-center gap-2">
            {processing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{processing ? 'Authorizing Payment...' : `Pay ${getCurrencyCode()} ${Number(target.amount || 0).toLocaleString()} Now`}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export const B2CPolicyScheduleModal: React.FC<{ detail: any; onClose: () => void }> = ({ detail, onClose }) => (
  <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
    <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
      <div className="print:hidden bg-slate-900 px-5 py-3.5 text-white flex items-center justify-between">
        <span className="font-bold text-sm font-mono">Official Policy Schedule — {detail.info?.POL_NO}</span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => window.print()} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 rounded-lg text-xs font-bold flex items-center gap-1.5">
            <Printer className="w-3.5 h-3.5" /> Print / Save PDF
          </button>
          <button type="button" onClick={onClose} className="p-1 text-white/80 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
      </div>
      <div className="p-6 overflow-y-auto space-y-4 text-xs">
        <div className="border-b-2 border-blue-900 pb-3 flex justify-between items-center">
          <div>
            <div className="text-lg font-extrabold text-blue-950">KINSURE LIFE PLATFORM</div>
            <div className="text-gray-500">Official Individual Life Policy Schedule Certificate</div>
          </div>
          <div className="text-right font-mono">
            <div className="font-bold text-sm">{detail.info?.POL_NO}</div>
            <div className="text-emerald-700 font-bold">{detail.info?.POL_STATUS}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-gray-50 p-4 rounded-xl border border-gray-200">
          <div><span className="text-gray-500 block">Life Assured</span><strong>{detail.assured?.PAS_NAME}</strong></div>
          <div><span className="text-gray-500 block">Product</span><strong>{detail.info?.PROD_NAME || detail.info?.POL_PROD_CODE}</strong></div>
          <div><span className="text-gray-500 block">Sum Assured</span><strong className="font-mono">{getCurrencyCode()} {Number(detail.info?.POL_SUM_ASSURED || 0).toLocaleString()}</strong></div>
          <div><span className="text-gray-500 block">Inception Date</span><strong className="font-mono">{detail.info?.POL_INCEPTION_DATE}</strong></div>
          <div><span className="text-gray-500 block">Maturity Date</span><strong className="font-mono">{detail.info?.POL_MATURITY_DATE}</strong></div>
          <div><span className="text-gray-500 block">Installment Premium</span><strong className="font-mono text-emerald-700">{getCurrencyCode()} {Number(detail.premiumSummary?.PPS_TOTAL_PAYABLE || 0).toLocaleString()}</strong></div>
        </div>
        {(detail.riders || []).length > 0 && (
          <div>
            <div className="font-bold text-gray-800 uppercase mb-1">Attached Supplementary Riders</div>
            <table className="w-full border border-gray-200">
              <thead className="bg-gray-100"><tr><th className="p-2 text-left">Rider</th><th className="p-2 text-right">Sum Assured</th><th className="p-2 text-right">Premium</th></tr></thead>
              <tbody>{detail.riders.map((r: any, i: number) => <tr key={i} className="border-t"><td className="p-2">{r.PRD_RIDER_NAME}</td><td className="p-2 text-right font-mono">{getCurrencyCode()} {Number(r.PRD_SUM_ASSURED).toLocaleString()}</td><td className="p-2 text-right font-mono">{getCurrencyCode()} {Number(r.PRD_PREMIUM).toLocaleString()}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  </div>
);
