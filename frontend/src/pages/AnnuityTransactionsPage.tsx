import React, { useEffect, useState } from 'react';
import {
  Coins,
  Calculator,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  Eye,
  CreditCard,
  X
} from 'lucide-react';
import { annuityService } from '../services/annuityService';
import {
  AnnuityProductRecord,
  AnnuityQuoteResult,
  AnnuityContractRecord,
  AnnuityPayoutRecord,
  AnnuityPayoutFreq
} from '../types/annuity';
import { TablePagination, usePagination } from '../components/TablePagination';
import { getCurrencyCode } from '../utils/currency';

export const AnnuityTransactionsPage: React.FC = () => {
  const [products, setProducts] = useState<AnnuityProductRecord[]>([]);
  const [contracts, setContracts] = useState<AnnuityContractRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Issue Contract & Calculator Modal
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [prodCode, setProdCode] = useState('');
  const [annuitantName, setAnnuitantName] = useState('');
  const [annuitantAge, setAnnuitantAge] = useState(60);
  const [annuitantGender, setAnnuitantGender] = useState<'M' | 'F' | 'O'>('M');
  const [jointName, setJointName] = useState('');
  const [nomineeName, setNomineeName] = useState('');
  const [nomineeRelation, setNomineeRelation] = useState('SPOUSE');
  const [purchasePrice, setPurchasePrice] = useState(500000);
  const [defermentYears, setDefermentYears] = useState(0);
  const [payoutFreq, setPayoutFreq] = useState<AnnuityPayoutFreq>('MONTHLY');
  const [bankName, setBankName] = useState('');
  const [iban, setIban] = useState('');
  const [quote, setQuote] = useState<AnnuityQuoteResult | null>(null);

  // Payout Schedule Modal
  const [selectedContract, setSelectedContract] = useState<AnnuityContractRecord | null>(null);
  const [payouts, setPayouts] = useState<AnnuityPayoutRecord[]>([]);
  const [loadingPayouts, setLoadingPayouts] = useState(false);

  const pagination = usePagination(contracts, 10);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [prods, conts] = await Promise.all([
        annuityService.getProducts(true),
        annuityService.getContracts(statusFilter, search)
      ]);
      setProducts(prods);
      setContracts(conts);
      if (prods.length > 0 && !prodCode) {
        setProdCode(prods[0].PROD_CODE);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load annuity transactions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [statusFilter]);

  const handleCalculate = async () => {
    if (!prodCode) return;
    setActionLoading(true);
    setError(null);
    try {
      const res = await annuityService.calculateQuote({
        prodCode,
        purchasePrice,
        age: annuitantAge,
        defermentYears,
        payoutFreq
      });
      setQuote(res);
    } catch (err: any) {
      setQuote(null);
      setError(err.message || 'Failed to calculate annuity quote');
    } finally {
      setActionLoading(false);
    }
  };

  const handleIssueContract = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    setError(null);
    try {
      const res = await annuityService.createContract({
        prodCode,
        annuitantName,
        annuitantAge,
        annuitantGender,
        jointAnnuitantName: jointName || undefined,
        nomineeName: nomineeName || undefined,
        nomineeRelation: nomineeRelation || undefined,
        purchasePrice,
        defermentYears,
        payoutFreq,
        bankName: bankName || undefined,
        iban: iban || undefined
      });
      setSuccess(res.message);
      setShowIssueModal(false);
      setAnnuitantName('');
      setJointName('');
      setNomineeName('');
      setQuote(null);
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to issue annuity contract');
    } finally {
      setActionLoading(false);
    }
  };

  const openPayouts = async (c: AnnuityContractRecord) => {
    setSelectedContract(c);
    setLoadingPayouts(true);
    setError(null);
    try {
      const list = await annuityService.getContractPayouts(c.CONTRACT_NO);
      setPayouts(list);
    } catch (err: any) {
      setError(err.message || 'Failed to load payout schedule');
    } finally {
      setLoadingPayouts(false);
    }
  };

  const handleDisburse = async (payout: AnnuityPayoutRecord) => {
    if (!selectedContract) return;
    setActionLoading(true);
    setError(null);
    try {
      const res = await annuityService.disbursePayout(payout.PAYOUT_ID, { payMode: 'BANK_TRANSFER' });
      setSuccess(res.message);
      const [updatedPayouts] = await Promise.all([
        annuityService.getContractPayouts(selectedContract.CONTRACT_NO),
        loadAll()
      ]);
      setPayouts(updatedPayouts);
    } catch (err: any) {
      setError(err.message || 'Failed to disburse annuity payout');
    } finally {
      setActionLoading(false);
    }
  };

  const totalCorpus = contracts.reduce((s, c) => s + Number(c.PURCHASE_PRICE || 0), 0);
  const totalAnnualLiability = contracts.reduce((s, c) => s + Number(c.ANNUAL_ANNUITY_AMT || 0), 0);
  const totalPaidOut = contracts.reduce((s, c) => s + Number(c.TOTAL_PAYOUTS_PAID || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-teal-50 text-teal-700 border border-teal-200">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-navy">Annuity Transactions &amp; Payout Servicing</h1>
            <p className="text-xs text-slate-500">
              Calculate annuity payouts, issue Immediate/Deferred contracts with GL purchase posting, and disburse scheduled pension installments.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => { setShowIssueModal(true); setQuote(null); setError(null); }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Issue Annuity Contract</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Active Contracts</div>
          <div className="mt-1 text-2xl font-black text-navy">{contracts.length}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Total Purchase Corpus</div>
          <div className="mt-1 text-xl font-black text-indigo-700 font-mono">
            {getCurrencyCode()} {totalCorpus.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Annual Annuity Commitment</div>
          <div className="mt-1 text-xl font-black text-teal-700 font-mono">
            {getCurrencyCode()} {totalAnnualLiability.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="bg-emerald-50/70 rounded-xl border border-emerald-200 p-4 shadow-xs">
          <div className="text-xs font-bold text-emerald-800">Total Payouts Disbursed</div>
          <div className="mt-1 text-xl font-black text-emerald-700 font-mono">
            {getCurrencyCode()} {totalPaidOut.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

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

      {/* Contracts Register */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-extrabold text-navy">Annuity Contracts Register</h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadAll()}
                placeholder="Search contract, annuitant..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 w-56"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="IN_PAYOUT">In Payout</option>
              <option value="DEFERRED">Deferred</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="TERMINATED_DEATH">Terminated (Death)</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-3">Contract No / Channel</th>
                <th className="py-3 px-3">Annuitant</th>
                <th className="py-3 px-3">Plan / Type</th>
                <th className="py-3 px-3 text-right">Purchase Price ({getCurrencyCode()})</th>
                <th className="py-3 px-3 text-right">Installment ({getCurrencyCode()})</th>
                <th className="py-3 px-3 text-center">Vesting / Next Due</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-right">Payouts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagination.pageItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    No annuity contracts issued yet. Click <strong>Issue Annuity Contract</strong> to create one.
                  </td>
                </tr>
              ) : (
                pagination.pageItems.map((c) => (
                  <tr key={c.CONTRACT_ID} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-mono font-bold text-navy">{c.CONTRACT_NO}</div>
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-600">{c.SOURCE_CHANNEL}</span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-800">{c.ANNUITANT_NAME}</div>
                      <div className="text-[10px] text-slate-400">Age {c.ANNUITANT_AGE} &bull; {c.ANNUITANT_GENDER}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-800">{c.PROD_NAME}</div>
                      <div className="text-[10px] text-indigo-700 font-mono">{c.PROD_CODE} &bull; {Number(c.EFFECTIVE_RATE_PCT).toFixed(2)}%</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800">
                      {Number(c.PURCHASE_PRICE).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      <div className="font-black text-teal-700">{Number(c.INSTALLMENT_PAYOUT_AMT).toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
                      <div className="text-[10px] text-slate-400">{c.PAYOUT_FREQ}</div>
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono text-[11px]">
                      <div>Vest: {c.VESTING_DATE}</div>
                      <div className="text-[10px] text-teal-700">Next: {c.NEXT_PAYOUT_DATE || '—'}</div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        c.CONTRACT_STATUS === 'IN_PAYOUT'
                          ? 'bg-emerald-100 text-emerald-800'
                          : c.CONTRACT_STATUS === 'DEFERRED'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {c.CONTRACT_STATUS.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openPayouts(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-navy text-white text-[11px] font-bold hover:bg-slate-800"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Schedule</span>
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

      {/* Modal: Issue New Annuity Contract */}
      {showIssueModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form onSubmit={handleIssueContract} className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-navy uppercase">Issue New Annuity Contract</h3>
              <button type="button" onClick={() => setShowIssueModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Annuity Product *</label>
                <select value={prodCode} onChange={(e) => { setProdCode(e.target.value); setQuote(null); }} className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold">
                  {products.map((p) => (
                    <option key={p.PROD_CODE} value={p.PROD_CODE}>
                      {p.PROD_CODE} — {p.PROD_NAME} ({p.ANNUITY_TYPE}, Base {p.BASE_ANNUITY_RATE_PCT}%)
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
                  <input type="number" required value={annuitantAge} onChange={(e) => setAnnuitantAge(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Gender</label>
                  <select value={annuitantGender} onChange={(e) => setAnnuitantGender(e.target.value as any)} className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white">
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
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Deferment (Yrs)</label>
                  <input type="number" min={0} value={defermentYears} onChange={(e) => setDefermentYears(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Payout Frequency</label>
                  <select value={payoutFreq} onChange={(e) => setPayoutFreq(e.target.value as AnnuityPayoutFreq)} className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white">
                    <option value="MONTHLY">Monthly</option>
                    <option value="QUARTERLY">Quarterly</option>
                    <option value="SEMI_ANNUAL">Semi-Annual</option>
                    <option value="ANNUAL">Annual</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Joint Annuitant (if Joint Life)</label>
                <input type="text" value={jointName} onChange={(e) => setJointName(e.target.value)} placeholder="Optional" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nominee Name</label>
                <input type="text" value={nomineeName} onChange={(e) => setNomineeName(e.target.value)} placeholder="For ROP / Guarantee Period" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Payout Bank Name</label>
                <input type="text" value={bankName} onChange={(e) => setBankName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Bank Account / IBAN</label>
                <input type="text" value={iban} onChange={(e) => setIban(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono" />
              </div>
            </div>

            {quote && (
              <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-xs grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <div className="text-[10px] font-bold text-teal-700 uppercase">Effective Rate</div>
                  <div className="text-base font-black text-navy font-mono">{quote.effectiveRatePct.toFixed(2)}%</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-teal-700 uppercase">Annual Annuity</div>
                  <div className="text-base font-black text-teal-800 font-mono">{getCurrencyCode()} {quote.annualAnnuityAmt.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-teal-700 uppercase">{quote.payoutFreq} Payout</div>
                  <div className="text-base font-black text-emerald-700 font-mono">{getCurrencyCode()} {quote.installmentPayoutAmt.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-teal-700 uppercase">Death Benefit (ROP)</div>
                  <div className="text-base font-black text-slate-800 font-mono">{getCurrencyCode()} {quote.deathBenefitAmt.toLocaleString()}</div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handleCalculate}
                disabled={actionLoading || !prodCode}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-bold hover:bg-indigo-100"
              >
                <Calculator className="w-4 h-4" />
                <span>Calculate Annuity Payout</span>
              </button>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setShowIssueModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold">Cancel</button>
                <button
                  type="submit"
                  disabled={actionLoading || !annuitantName.trim()}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 disabled:opacity-50"
                >
                  {actionLoading ? 'Issuing...' : 'Issue Contract & Post GL'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Payout Schedule & Disbursement */}
      {selectedContract && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-navy uppercase">
                  Annuity Payout Schedule — {selectedContract.CONTRACT_NO}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedContract.ANNUITANT_NAME} &bull; {selectedContract.PROD_NAME} &bull; Purchase GL: <span className="font-mono font-bold text-indigo-700">{selectedContract.GL_PURCHASE_VOUCHER_NO}</span>
                </p>
              </div>
              <button type="button" onClick={() => setSelectedContract(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>

            {loadingPayouts ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading payout schedule...</div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Payout No</th>
                      <th className="py-2.5 px-3">Due Date</th>
                      <th className="py-2.5 px-3">Paid Date</th>
                      <th className="py-2.5 px-3 text-right">Net Payout ({getCurrencyCode()})</th>
                      <th className="py-2.5 px-3 text-center">GL Voucher</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payouts.map((p) => (
                      <tr key={p.PAYOUT_ID} className="hover:bg-slate-50/60">
                        <td className="py-2 px-3 font-mono text-slate-500">{p.INSTALLMENT_NO}</td>
                        <td className="py-2 px-3 font-mono font-bold text-navy">{p.PAYOUT_NO}</td>
                        <td className="py-2 px-3 font-mono">{p.DUE_DATE}</td>
                        <td className="py-2 px-3 font-mono text-emerald-700">{p.PAID_DATE || '—'}</td>
                        <td className="py-2 px-3 text-right font-mono font-black text-teal-700">
                          {Number(p.NET_PAYOUT_AMT).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2 px-3 text-center font-mono text-[11px] text-indigo-700">{p.GL_VOUCHER_NO || '—'}</td>
                        <td className="py-2 px-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${p.PAYOUT_STATUS === 'PAID' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                            {p.PAYOUT_STATUS}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right">
                          {p.PAYOUT_STATUS === 'DUE' ? (
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleDisburse(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 disabled:opacity-40"
                            >
                              <CreditCard className="w-3 h-3" />
                              <span>Disburse</span>
                            </button>
                          ) : (
                            <span className="text-[11px] font-bold text-emerald-700">Disbursed</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
