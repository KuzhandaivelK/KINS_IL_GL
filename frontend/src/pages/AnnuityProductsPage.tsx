import React, { useEffect, useState } from 'react';
import {
  Landmark,
  Plus,
  Edit2,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  X,
  Save
} from 'lucide-react';
import { annuityService } from '../services/annuityService';
import { AnnuityProductRecord, AnnuityType } from '../types/annuity';
import { TablePagination, usePagination } from '../components/TablePagination';
import { getCurrencyCode } from '../utils/currency';

const EMPTY_FORM = {
  prodCode: '',
  prodName: '',
  annuityType: 'IMMEDIATE' as AnnuityType,
  payoutModes: 'MONTHLY,QUARTERLY,SEMI_ANNUAL,ANNUAL',
  minEntryAge: 40,
  maxEntryAge: 80,
  minPurchasePrice: 25000,
  maxPurchasePrice: 50000000,
  minDefermentYrs: 0,
  maxDefermentYrs: 0,
  guaranteePeriodYrs: 0,
  baseAnnuityRatePct: 6.5,
  escalationRatePct: 0,
  jointSurvivorPct: 0,
  deathBenefitPct: 100,
  discountRatePct: 5.5,
  mortalityLoadingPct: 0,
  isActive: 'Y' as 'Y' | 'N'
};

export const AnnuityProductsPage: React.FC = () => {
  const [products, setProducts] = useState<AnnuityProductRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });

  const pagination = usePagination(products, 10);

  const loadProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await annuityService.getProducts(false);
      setProducts(list);
    } catch (err: any) {
      setError(err.message || 'Failed to load annuity products');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const openCreate = () => {
    setEditingCode(null);
    setForm({ ...EMPTY_FORM });
    setShowModal(true);
    setError(null);
  };

  const openEdit = (p: AnnuityProductRecord) => {
    setEditingCode(p.PROD_CODE);
    setForm({
      prodCode: p.PROD_CODE,
      prodName: p.PROD_NAME,
      annuityType: p.ANNUITY_TYPE,
      payoutModes: p.PAYOUT_MODES,
      minEntryAge: p.MIN_ENTRY_AGE,
      maxEntryAge: p.MAX_ENTRY_AGE,
      minPurchasePrice: p.MIN_PURCHASE_PRICE,
      maxPurchasePrice: p.MAX_PURCHASE_PRICE,
      minDefermentYrs: p.MIN_DEFERMENT_YRS,
      maxDefermentYrs: p.MAX_DEFERMENT_YRS,
      guaranteePeriodYrs: p.GUARANTEE_PERIOD_YRS,
      baseAnnuityRatePct: p.BASE_ANNUITY_RATE_PCT,
      escalationRatePct: p.ESCALATION_RATE_PCT,
      jointSurvivorPct: p.JOINT_SURVIVOR_PCT,
      deathBenefitPct: p.DEATH_BENEFIT_PCT,
      discountRatePct: p.DISCOUNT_RATE_PCT,
      mortalityLoadingPct: p.MORTALITY_LOADING_PCT,
      isActive: p.IS_ACTIVE
    });
    setShowModal(true);
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = editingCode
        ? await annuityService.updateProduct(editingCode, form)
        : await annuityService.createProduct(form);
      setSuccess(res.message);
      setShowModal(false);
      await loadProducts();
    } catch (err: any) {
      setError(err.message || 'Failed to save annuity product');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (prodCode: string) => {
    if (!window.confirm(`Remove or deactivate annuity product ${prodCode}?`)) return;
    setError(null);
    try {
      const res = await annuityService.deleteProduct(prodCode);
      setSuccess(res.message);
      await loadProducts();
    } catch (err: any) {
      setError(err.message || 'Failed to remove product');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-navy">Annuity Product Configuration</h1>
            <p className="text-xs text-slate-500">
              Configure Immediate, Deferred, Joint Life, Period Certain, and Return-of-Corpus annuity plans, payout rates, and valuation discount assumptions.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadProducts}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy text-white text-xs font-bold hover:bg-slate-800 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>New Annuity Product</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600" />
            <span className="font-semibold">{error}</span>
          </div>
          <button onClick={() => setError(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {success && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span className="font-semibold">{success}</span>
          </div>
          <button onClick={() => setSuccess(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Product Master Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Product Code &amp; Name</th>
                <th className="py-3 px-3">Annuity Type</th>
                <th className="py-3 px-3 text-center">Age Band</th>
                <th className="py-3 px-3 text-right">Purchase Price ({getCurrencyCode()})</th>
                <th className="py-3 px-3 text-center">Deferment / Guar.</th>
                <th className="py-3 px-3 text-right">Base Rate / Esc.</th>
                <th className="py-3 px-3 text-center">ROP % / Disc %</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagination.pageItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    No annuity products configured yet.
                  </td>
                </tr>
              ) : (
                pagination.pageItems.map((p) => (
                  <tr key={p.ANN_PROD_ID} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-navy">{p.PROD_CODE}</div>
                      <div className="font-semibold text-slate-700">{p.PROD_NAME}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                        {p.ANNUITY_TYPE.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center font-mono">
                      {p.MIN_ENTRY_AGE}–{p.MAX_ENTRY_AGE} yrs
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-700">
                      {Number(p.MIN_PURCHASE_PRICE).toLocaleString()} – {Number(p.MAX_PURCHASE_PRICE).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-center text-slate-600">
                      <div>Def: {p.MIN_DEFERMENT_YRS}–{p.MAX_DEFERMENT_YRS}y</div>
                      <div className="text-[10px] text-slate-400">Guar: {p.GUARANTEE_PERIOD_YRS}y</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono">
                      <div className="font-black text-emerald-700">{Number(p.BASE_ANNUITY_RATE_PCT).toFixed(2)}%</div>
                      <div className="text-[10px] text-slate-400">Esc: {Number(p.ESCALATION_RATE_PCT).toFixed(1)}%</div>
                    </td>
                    <td className="py-3 px-3 text-center font-mono text-slate-700">
                      <div>ROP: {Number(p.DEATH_BENEFIT_PCT).toFixed(0)}%</div>
                      <div className="text-[10px] text-slate-400">Val: {Number(p.DISCOUNT_RATE_PCT).toFixed(2)}%</div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${p.IS_ACTIVE === 'Y' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                        {p.IS_ACTIVE === 'Y' ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button type="button" onClick={() => openEdit(p)} className="p-1.5 rounded-lg border border-slate-200 text-blue-700 hover:bg-blue-50" title="Edit">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => handleDelete(p.PROD_CODE)} className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50" title="Remove">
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
        <TablePagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          onPageChange={pagination.setPage}
          itemLabel="annuity products"
        />
      </div>

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-navy uppercase">
                {editingCode ? `Edit Annuity Product (${editingCode})` : 'Configure New Annuity Product'}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Product Code *</label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingCode)}
                  value={form.prodCode}
                  onChange={(e) => setForm({ ...form, prodCode: e.target.value.toUpperCase() })}
                  placeholder="e.g., ANN-IMM-PRO"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Annuity Type *</label>
                <select
                  value={form.annuityType}
                  onChange={(e) => setForm({ ...form, annuityType: e.target.value as AnnuityType })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold"
                >
                  <option value="IMMEDIATE">Immediate Life Annuity</option>
                  <option value="DEFERRED">Deferred Retirement Annuity</option>
                  <option value="JOINT_LIFE">Joint Life Last Survivor</option>
                  <option value="PERIOD_CERTAIN">Period Certain &amp; Life</option>
                  <option value="RETURN_OF_CORPUS">Return of Purchase Price (ROP)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  value={form.prodName}
                  onChange={(e) => setForm({ ...form, prodName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Min / Max Entry Age (Yrs)</label>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" value={form.minEntryAge} onChange={(e) => setForm({ ...form, minEntryAge: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                  <input type="number" value={form.maxEntryAge} onChange={(e) => setForm({ ...form, maxEntryAge: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Min / Max Purchase Price ({getCurrencyCode()})</label>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" step="any" value={form.minPurchasePrice} onChange={(e) => setForm({ ...form, minPurchasePrice: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                  <input type="number" step="any" value={form.maxPurchasePrice} onChange={(e) => setForm({ ...form, maxPurchasePrice: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Min / Max Deferment (Yrs)</label>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" min={0} value={form.minDefermentYrs} onChange={(e) => setForm({ ...form, minDefermentYrs: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                  <input type="number" min={0} value={form.maxDefermentYrs} onChange={(e) => setForm({ ...form, maxDefermentYrs: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Base Annuity Rate (%) / Escalation (%)</label>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" step="0.05" value={form.baseAnnuityRatePct} onChange={(e) => setForm({ ...form, baseAnnuityRatePct: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono font-bold text-emerald-700" />
                  <input type="number" step="0.1" value={form.escalationRatePct} onChange={(e) => setForm({ ...form, escalationRatePct: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Guarantee Period (Yrs) / ROP Death %</label>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" min={0} value={form.guaranteePeriodYrs} onChange={(e) => setForm({ ...form, guaranteePeriodYrs: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                  <input type="number" min={0} max={100} value={form.deathBenefitPct} onChange={(e) => setForm({ ...form, deathBenefitPct: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Valuation Discount (%) / Joint Survivor (%)</label>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" step="0.1" value={form.discountRatePct} onChange={(e) => setForm({ ...form, discountRatePct: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                  <input type="number" min={0} max={100} value={form.jointSurvivorPct} onChange={(e) => setForm({ ...form, jointSurvivorPct: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono" />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setShowModal(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold">
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Product'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
