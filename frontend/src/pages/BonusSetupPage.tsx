import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Gift,
  Award,
  Calculator,
  Save,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  X,
  Edit2
} from 'lucide-react';
import {
  bonusService,
  BonusRateItem,
  BonusType,
  BonusCalcBasis,
  BonusSimulationResult
} from '../services/bonusService';
import { productService } from '../services/productService';
import { ProductItem } from '../types/product';
import { TablePagination, usePagination } from '../components/TablePagination';
import { getCurrencyCode } from '../utils/currency';

type BonusTab = 'REVERSIONARY' | 'TERMINAL' | 'SIMULATOR';

const fmt = (n: number) =>
  Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const BonusSetupPage: React.FC = () => {
  const ccy = getCurrencyCode();
  const [activeTab, setActiveTab] = useState<BonusTab>('REVERSIONARY');
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [rates, setRates] = useState<BonusRateItem[]>([]);
  const [prodFilter, setProdFilter] = useState<string>('ALL');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Definition Form
  const [form, setForm] = useState({
    prodCode: '',
    yearFrom: 1,
    yearTo: 5,
    bonusPct: 4.0,
    calcBasis: 'SUM_ASSURED' as BonusCalcBasis,
    effectiveFrom: new Date().toISOString().slice(0, 10),
    effectiveTo: '',
    remarks: '',
    isActive: 'Y' as 'Y' | 'N'
  });

  // Simulator State
  const [simProd, setSimProd] = useState('');
  const [simSa, setSimSa] = useState(1000000);
  const [simTerm, setSimTerm] = useState(20);
  const [simResult, setSimResult] = useState<BonusSimulationResult | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [prodRes, rateRows] = await Promise.all([
        productService.getProducts(),
        bonusService.listRates(prodFilter === 'ALL' ? undefined : prodFilter)
      ]);
      const prods = prodRes.success && prodRes.products ? prodRes.products : [];
      setProducts(prods);
      setRates(rateRows);

      const defaultEndowment =
        prods.find((p) => String(p.PROD_TYPE || '').toUpperCase() === 'E')?.PROD_CODE ||
        prods[0]?.PROD_CODE ||
        '';
      if (!form.prodCode && defaultEndowment) {
        setForm((prev) => ({ ...prev, prodCode: defaultEndowment }));
      }
      if (!simProd && defaultEndowment) {
        setSimProd(defaultEndowment);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load bonus setup data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [prodFilter]);

  const filteredRates = rates.filter(
    (r) => activeTab === 'SIMULATOR' || r.BONUS_TYPE === activeTab
  );
  const pagination = usePagination(filteredRates, 10);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab === 'SIMULATOR') return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await bonusService.saveRates({
        prodCode: form.prodCode,
        bonusType: activeTab as BonusType,
        yearFrom: Number(form.yearFrom),
        yearTo: Number(form.yearTo),
        bonusPct: Number(form.bonusPct),
        calcBasis: activeTab === 'REVERSIONARY' ? 'SUM_ASSURED' : form.calcBasis,
        effectiveFrom: form.effectiveFrom || undefined,
        effectiveTo: form.effectiveTo || undefined,
        remarks: form.remarks || undefined,
        isActive: form.isActive
      });
      setSuccess(res.message);
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to save bonus rate');
    } finally {
      setSaving(false);
    }
  };

  const handleEditRow = (item: BonusRateItem) => {
    setActiveTab(item.BONUS_TYPE);
    setForm({
      prodCode: item.PROD_CODE,
      yearFrom: Number(item.POLICY_YEAR),
      yearTo: Number(item.POLICY_YEAR),
      bonusPct: Number(item.BONUS_PCT),
      calcBasis: item.CALC_BASIS || 'SUM_ASSURED',
      effectiveFrom: item.EFFECTIVE_FROM || new Date().toISOString().slice(0, 10),
      effectiveTo: item.EFFECTIVE_TO || '',
      remarks: item.REMARKS || '',
      isActive: item.IS_ACTIVE || 'Y'
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: number) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await bonusService.deleteRate(id);
      setSuccess(res.message);
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to delete bonus rate');
    }
  };

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSimLoading(true);
    try {
      const res = await bonusService.simulate({
        prodCode: simProd,
        sumAssured: Number(simSa),
        term: Number(simTerm)
      });
      setSimResult(res);
    } catch (err: any) {
      setError(err.message || 'Failed to simulate bonus');
    } finally {
      setSimLoading(false);
    }
  };

  const revCount = rates.filter((r) => r.BONUS_TYPE === 'REVERSIONARY').length;
  const termCount = rates.filter((r) => r.BONUS_TYPE === 'TERMINAL').length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs font-medium text-slate-500">
        <Link to="/dashboard" className="hover:text-navy transition-colors">Dashboard</Link>
        <span className="text-slate-300">/</span>
        <span>Product Configuration</span>
        <span className="text-slate-300">/</span>
        <span className="text-navy font-semibold">Bonus Setup</span>
      </nav>

      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy tracking-tight flex items-center gap-2.5">
            <Gift className="w-6 h-6 text-indigo-600" />
            Bonus Module — Reversionary &amp; Terminal Bonus Setup
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Define product-wise &amp; policy-year-wise Reversionary Bonus and Terminal Bonus percentages. Automatically incorporated into Endowment Benefit Illustrations and Maturity Settlements.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)}><X className="w-4 h-4" /></button>
        </div>
      )}
      {success && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="flex-1">{success}</span>
          <button onClick={() => setSuccess(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Tabs */}
      <div className="bg-white rounded-xl border border-slate-200 p-2 shadow-2xs flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('REVERSIONARY')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
            activeTab === 'REVERSIONARY' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Gift className="w-4 h-4" />
          <span>1. Reversionary Bonus ({revCount})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('TERMINAL')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
            activeTab === 'TERMINAL' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>2. Terminal Bonus ({termCount})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('SIMULATOR')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
            activeTab === 'SIMULATOR' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Calculator className="w-4 h-4" />
          <span>3. Endowment Bonus Simulator</span>
        </button>
      </div>

      {/* TAB 1 & 2: REVERSIONARY / TERMINAL BONUS DEFINITION */}
      {(activeTab === 'REVERSIONARY' || activeTab === 'TERMINAL') && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-900 mb-1">
              Define {activeTab === 'REVERSIONARY' ? 'Reversionary' : 'Terminal'} Bonus Rate
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              {activeTab === 'REVERSIONARY'
                ? 'Declared annually per product and policy year; vests & accumulates toward Death and Maturity Benefits.'
                : 'One-time final bonus payable on Endowment maturity based on product and policy term year.'}
            </p>

            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Product *</label>
                <select
                  required
                  value={form.prodCode}
                  onChange={(e) => setForm({ ...form, prodCode: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                >
                  <option value="">-- Select Product --</option>
                  {products.map((p) => (
                    <option key={p.PROD_CODE} value={p.PROD_CODE}>
                      {p.PROD_CODE} — {p.PROD_NAME} ({p.PROD_TYPE})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Policy Year From *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={60}
                    value={form.yearFrom}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setForm((prev) => ({
                        ...prev,
                        yearFrom: val,
                        yearTo: Math.max(val, prev.yearTo)
                      }));
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Policy Year To *</label>
                  <input
                    type="number"
                    required
                    min={form.yearFrom}
                    max={60}
                    value={form.yearTo}
                    onChange={(e) => setForm({ ...form, yearTo: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-400 -mt-1">
                Tip: Set Year From = Year To for a single year, or a range (e.g. 1 to 10) to configure multiple years at once.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Bonus Percentage (%) *</label>
                  <input
                    type="number"
                    required
                    step="0.01"
                    min={0}
                    max={200}
                    value={form.bonusPct}
                    onChange={(e) => setForm({ ...form, bonusPct: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Calculation Basis</label>
                  <select
                    disabled={activeTab === 'REVERSIONARY'}
                    value={activeTab === 'REVERSIONARY' ? 'SUM_ASSURED' : form.calcBasis}
                    onChange={(e) => setForm({ ...form, calcBasis: e.target.value as BonusCalcBasis })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs disabled:bg-slate-50"
                  >
                    <option value="SUM_ASSURED">% of Sum Assured</option>
                    <option value="VESTED_BONUS">% of Vested Reversionary Bonus</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Effective From</label>
                  <input
                    type="date"
                    value={form.effectiveFrom}
                    onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
                  <select
                    value={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.value as 'Y' | 'N' })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  >
                    <option value="Y">Active</option>
                    <option value="N">Inactive</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
                <input
                  type="text"
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  placeholder="e.g. Board-declared 2026 bonus rate"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : `Save ${activeTab === 'REVERSIONARY' ? 'Reversionary' : 'Terminal'} Bonus Rate(s)`}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900">
                {activeTab === 'REVERSIONARY' ? 'Reversionary Bonus Schedule' : 'Terminal Bonus Schedule'}
              </h2>
              <select
                value={prodFilter}
                onChange={(e) => setProdFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium"
              >
                <option value="ALL">All Products</option>
                {products.map((p) => (
                  <option key={p.PROD_CODE} value={p.PROD_CODE}>
                    {p.PROD_CODE} — {p.PROD_NAME}
                  </option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3 text-center">Policy Year</th>
                    <th className="px-4 py-3 text-right">Bonus %</th>
                    <th className="px-4 py-3">Calc Basis</th>
                    <th className="px-4 py-3">Remarks</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagination.pageItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No {activeTab.toLowerCase()} bonus rates defined yet.
                      </td>
                    </tr>
                  ) : (
                    pagination.pageItems.map((r) => (
                      <tr key={r.BONUS_RATE_ID} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-bold text-indigo-700">{r.PROD_CODE}</div>
                          <div className="text-xs text-slate-500">{r.PROD_NAME}</div>
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-xs font-bold text-slate-800">
                          Year {r.POLICY_YEAR}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-extrabold text-emerald-700">
                          {Number(r.BONUS_PCT).toFixed(2)}%
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {r.CALC_BASIS === 'VESTED_BONUS' ? '% of Vested Bonus' : '% of Sum Assured'}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 max-w-xs truncate">{r.REMARKS || '—'}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEditRow(r)}
                              className="p-1.5 rounded-lg text-indigo-700 hover:bg-indigo-50"
                              title="Edit"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(r.BONUS_RATE_ID)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                              title="Delete"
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
            <TablePagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={pagination.totalItems}
              pageSize={pagination.pageSize}
              onPageChange={pagination.setPage}
            />
          </div>
        </div>
      )}

      {/* TAB 3: ENDOWMENT BONUS SIMULATOR */}
      {activeTab === 'SIMULATOR' && (
        <div className="space-y-5">
          <form onSubmit={handleSimulate} className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Endowment Product</label>
              <select
                value={simProd}
                onChange={(e) => setSimProd(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              >
                {products.map((p) => (
                  <option key={p.PROD_CODE} value={p.PROD_CODE}>
                    {p.PROD_CODE} — {p.PROD_NAME}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Sum Assured ({ccy})</label>
              <input
                type="number"
                step="any"
                min={1000}
                value={simSa}
                onChange={(e) => setSimSa(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Policy Term (Years)</label>
              <input
                type="number"
                min={1}
                max={60}
                value={simTerm}
                onChange={(e) => setSimTerm(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={simLoading}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
            >
              <Calculator className="w-4 h-4" />
              {simLoading ? 'Calculating...' : 'Simulate Bonus'}
            </button>
          </form>

          {simResult && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-slate-900 text-sm">
                  Year-by-Year Bonus Projection — {simResult.prodCode} ({simResult.term} Yrs, SA: {ccy} {fmt(simResult.sumAssured)})
                </div>
                <div className="text-xs font-mono font-bold text-emerald-700">
                  Total Maturity Value: {ccy} {fmt(simResult.totalMaturityValue)}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-900 text-white uppercase">
                    <tr>
                      <th className="px-4 py-2.5 text-center">Policy Year</th>
                      <th className="px-4 py-2.5 text-right">Rev. Bonus %</th>
                      <th className="px-4 py-2.5 text-right">Yearly Rev. Bonus ({ccy})</th>
                      <th className="px-4 py-2.5 text-right">Accumulated Rev. Bonus ({ccy})</th>
                      <th className="px-4 py-2.5 text-right">Terminal Bonus %</th>
                      <th className="px-4 py-2.5 text-right">Terminal Bonus ({ccy})</th>
                      <th className="px-4 py-2.5 text-right">Total Maturity Value ({ccy})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {simResult.rows.map((row) => (
                      <tr key={row.policyYear} className={row.policyYear === simResult.term ? 'bg-emerald-50 font-bold' : 'hover:bg-slate-50'}>
                        <td className="px-4 py-2 text-center font-mono font-bold text-indigo-700">Year {row.policyYear}</td>
                        <td className="px-4 py-2 text-right font-mono">{row.reversionaryPct.toFixed(2)}%</td>
                        <td className="px-4 py-2 text-right font-mono">{ccy} {fmt(row.yearlyReversionaryBonus)}</td>
                        <td className="px-4 py-2 text-right font-mono font-semibold text-indigo-700">{ccy} {fmt(row.accumulatedReversionaryBonus)}</td>
                        <td className="px-4 py-2 text-right font-mono">{row.terminalPct > 0 ? `${row.terminalPct.toFixed(2)}%` : '—'}</td>
                        <td className="px-4 py-2 text-right font-mono font-semibold text-amber-700">
                          {row.terminalBonus > 0 ? `${ccy} ${fmt(row.terminalBonus)}` : '—'}
                        </td>
                        <td className="px-4 py-2 text-right font-mono font-extrabold text-emerald-700">
                          {row.totalMaturityBenefit > 0 ? `${ccy} ${fmt(row.totalMaturityBenefit)}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default BonusSetupPage;
