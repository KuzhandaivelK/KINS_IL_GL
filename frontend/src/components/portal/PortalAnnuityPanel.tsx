import React, { useEffect, useState } from 'react';
import {
  Landmark,
  Calculator,
  Plus,
  RefreshCw,
  Eye,
  X
} from 'lucide-react';
import { portalService } from '../../services/portalService';
import { TablePagination, usePagination } from '../TablePagination';
import { getCurrencyCode } from '../../utils/currency';

interface PortalAnnuityPanelProps {
  channel: 'B2C' | 'B2B';
  defaultAnnuitantName?: string;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const PortalAnnuityPanel: React.FC<PortalAnnuityPanelProps> = ({
  channel,
  defaultAnnuitantName = '',
  onSuccess,
  onError
}) => {
  const [products, setProducts] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Calculator & Enrollment Form
  const [prodCode, setProdCode] = useState('');
  const [annuitantName, setAnnuitantName] = useState(defaultAnnuitantName);
  const [age, setAge] = useState(58);
  const [gender, setGender] = useState<'M' | 'F' | 'O'>('M');
  const [purchasePrice, setPurchasePrice] = useState(250000);
  const [defermentYears, setDefermentYears] = useState(0);
  const [payoutFreq, setPayoutFreq] = useState<'MONTHLY' | 'QUARTERLY' | 'SEMI_ANNUAL' | 'ANNUAL'>('MONTHLY');
  const [nomineeName, setNomineeName] = useState('');
  const [bankName, setBankName] = useState('');
  const [iban, setIban] = useState('');
  const [quote, setQuote] = useState<any>(null);

  // Payout Schedule Modal
  const [viewingContract, setViewingContract] = useState<any>(null);
  const [payouts, setPayouts] = useState<any[]>([]);

  const pagination = usePagination(contracts, 10);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [prods, conts] = await Promise.all([
        portalService.getPortalAnnuityProducts(channel),
        portalService.getPortalAnnuityContracts(channel)
      ]);
      setProducts(prods);
      setContracts(conts);
      if (prods.length > 0 && !prodCode) setProdCode(prods[0].PROD_CODE);
    } catch (err: any) {
      onError(err.message || 'Failed to load Annuity module');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [channel]);

  useEffect(() => {
    if (defaultAnnuitantName && !annuitantName) setAnnuitantName(defaultAnnuitantName);
  }, [defaultAnnuitantName]);

  const handleCalculate = async () => {
    if (!prodCode) return;
    setSubmitting(true);
    try {
      const res = await portalService.calculatePortalAnnuity(channel, {
        prodCode,
        purchasePrice,
        age,
        defermentYears,
        payoutFreq
      });
      setQuote(res);
    } catch (err: any) {
      setQuote(null);
      onError(err.message || 'Annuity calculation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annuitantName.trim()) {
      onError('Annuitant Name is required.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await portalService.createPortalAnnuityContract(channel, {
        prodCode,
        annuitantName: annuitantName.trim(),
        annuitantAge: age,
        annuitantGender: gender,
        purchasePrice,
        defermentYears,
        payoutFreq,
        nomineeName: nomineeName || undefined,
        bankName: bankName || undefined,
        iban: iban || undefined
      });
      onSuccess(res.message);
      setQuote(null);
      if (channel === 'B2B') setAnnuitantName('');
      setNomineeName('');
      await loadAll();
    } catch (err: any) {
      onError(err.message || 'Failed to enroll annuity plan');
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewPayouts = async (c: any) => {
    setViewingContract(c);
    try {
      const list = await portalService.getPortalAnnuityPayouts(channel, c.CONTRACT_NO);
      setPayouts(list);
    } catch (err: any) {
      onError(err.message || 'Failed to load payout schedule');
    }
  };

  const accentBtn = channel === 'B2B' ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-blue-600 hover:bg-blue-700';

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Annuity &amp; Pension Plans {channel === 'B2B' ? '— Partner Desk' : '— Guaranteed Retirement Income'}
            </h2>
            <p className="text-xs text-slate-500">
              Calculate guaranteed lifetime annuity payouts, enroll Immediate or Deferred annuity contracts, and track scheduled payouts.
            </p>
          </div>
        </div>
        <button type="button" onClick={loadAll} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 self-start">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Calculator & Enrollment Form */}
      <form onSubmit={handleEnroll} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 text-xs">
        <div className="border-b border-slate-100 pb-2.5 font-extrabold text-sm text-slate-900">
          Annuity Payout Calculator &amp; Online Enrollment
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block font-bold text-slate-700 mb-1">Select Annuity Plan *</label>
            <select value={prodCode} onChange={(e) => { setProdCode(e.target.value); setQuote(null); }} className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold">
              {products.map((p) => (
                <option key={p.PROD_CODE} value={p.PROD_CODE}>
                  {p.PROD_CODE} — {p.PROD_NAME} ({p.ANNUITY_TYPE}, Base Rate {p.BASE_ANNUITY_RATE_PCT}%)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Annuitant Full Name *</label>
            <input type="text" required value={annuitantName} onChange={(e) => setAnnuitantName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Age (Yrs) *</label>
              <input type="number" required value={age} onChange={(e) => setAge(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Gender</label>
              <select value={gender} onChange={(e) => setGender(e.target.value as any)} className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white">
                <option value="M">Male</option>
                <option value="F">Female</option>
                <option value="O">Other</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Purchase Price ({getCurrencyCode()}) *</label>
            <input type="number" step="any" min={1} required value={purchasePrice} onChange={(e) => setPurchasePrice(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold" />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Deferment Years</label>
            <input type="number" min={0} value={defermentYears} onChange={(e) => setDefermentYears(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono" />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Payout Frequency</label>
            <select value={payoutFreq} onChange={(e) => setPayoutFreq(e.target.value as any)} className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white">
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="SEMI_ANNUAL">Semi-Annual</option>
              <option value="ANNUAL">Annual</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Nominee Name</label>
            <input type="text" value={nomineeName} onChange={(e) => setNomineeName(e.target.value)} placeholder="Beneficiary" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Bank Name</label>
            <input type="text" value={bankName} onChange={(e) => setBankName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">Account / IBAN for Payouts</label>
            <input type="text" value={iban} onChange={(e) => setIban(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono" />
          </div>
        </div>

        {quote && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <div className="text-[10px] font-bold text-emerald-800 uppercase">Effective Rate</div>
              <div className="text-base font-black text-slate-900 font-mono">{quote.effectiveRatePct.toFixed(2)}%</div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-emerald-800 uppercase">Annual Annuity</div>
              <div className="text-base font-black text-emerald-700 font-mono">{getCurrencyCode()} {Number(quote.annualAnnuityAmt).toLocaleString()}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-emerald-800 uppercase">{quote.payoutFreq} Payout</div>
              <div className="text-base font-black text-teal-800 font-mono">{getCurrencyCode()} {Number(quote.installmentPayoutAmt).toLocaleString()}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-emerald-800 uppercase">Death Benefit (ROP)</div>
              <div className="text-base font-black text-slate-800 font-mono">{getCurrencyCode()} {Number(quote.deathBenefitAmt).toLocaleString()}</div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleCalculate}
            disabled={submitting || !prodCode}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 font-bold hover:bg-indigo-100"
          >
            <Calculator className="w-4 h-4" />
            <span>Calculate Payout</span>
          </button>
          <button
            type="submit"
            disabled={submitting || !annuitantName.trim()}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white font-bold shadow-xs disabled:opacity-50 ${accentBtn}`}
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? 'Processing...' : 'Purchase / Enroll Annuity'}</span>
          </button>
        </div>
      </form>

      {/* Contracts Register */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-extrabold text-slate-900">
            {channel === 'B2B' ? 'Organization Annuity Contracts' : 'My Annuity Contracts'} ({contracts.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
              <tr>
                <th className="py-2.5 px-3">Contract No</th>
                <th className="py-2.5 px-3">Annuitant</th>
                <th className="py-2.5 px-3">Plan</th>
                <th className="py-2.5 px-3 text-right">Purchase Price ({getCurrencyCode()})</th>
                <th className="py-2.5 px-3 text-right">Installment ({getCurrencyCode()})</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-right">Schedule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagination.pageItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No annuity contracts yet. Use the calculator above to enroll.
                  </td>
                </tr>
              ) : (
                pagination.pageItems.map((c) => (
                  <tr key={c.CONTRACT_ID} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">{c.CONTRACT_NO}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">{c.ANNUITANT_NAME}</td>
                    <td className="py-2.5 px-3">{c.PROD_NAME}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold">{Number(c.PURCHASE_PRICE).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-black text-emerald-700">
                      {Number(c.INSTALLMENT_PAYOUT_AMT).toLocaleString('en-US', { minimumFractionDigits: 2 })} ({c.PAYOUT_FREQ})
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        {c.CONTRACT_STATUS.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleViewPayouts(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-indigo-200 bg-indigo-50 text-indigo-700 text-[11px] font-bold hover:bg-indigo-100"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Payouts</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          onPageChange={pagination.setPage}
          itemLabel="annuity contracts"
        />
      </div>

      {/* Payout Schedule Modal */}
      {viewingContract && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900">Payout Schedule — {viewingContract.CONTRACT_NO}</h3>
                <p className="text-xs text-slate-500">{viewingContract.ANNUITANT_NAME} &bull; {viewingContract.PROD_NAME}</p>
              </div>
              <button type="button" onClick={() => setViewingContract(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
                  <tr>
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">Payout No</th>
                    <th className="py-2 px-3">Due Date</th>
                    <th className="py-2 px-3">Paid Date</th>
                    <th className="py-2 px-3 text-right">Amount ({getCurrencyCode()})</th>
                    <th className="py-2 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payouts.map((p) => (
                    <tr key={p.PAYOUT_ID}>
                      <td className="py-2 px-3 font-mono">{p.INSTALLMENT_NO}</td>
                      <td className="py-2 px-3 font-mono font-bold text-indigo-700">{p.PAYOUT_NO}</td>
                      <td className="py-2 px-3 font-mono">{p.DUE_DATE}</td>
                      <td className="py-2 px-3 font-mono text-emerald-700">{p.PAID_DATE || '—'}</td>
                      <td className="py-2 px-3 text-right font-mono font-bold">{Number(p.NET_PAYOUT_AMT).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                      <td className="py-2 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${p.PAYOUT_STATUS === 'PAID' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                          {p.PAYOUT_STATUS}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
