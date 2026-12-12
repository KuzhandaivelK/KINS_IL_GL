import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Hash,
  Plus,
  Edit2,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Save,
  X,
  ShieldCheck
} from 'lucide-react';
import { numberGenService, NumberGenSetupItem } from '../services/numberGenService';
import { TablePagination, usePagination } from '../components/TablePagination';

const CORE_ENTITIES = new Set(['CUSTOMER', 'PROPOSAL', 'POLICY', 'SURRENDER']);

function formatClientPreview(form: {
  prefix: string;
  separator: string;
  dateFormat: string;
  seqPadding: number;
  startSeqNo: number;
  lastSeqNo: number;
  suffix: string;
}): string {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const yy = yyyy.slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');

  let datePart = '';
  if (form.dateFormat === 'YYYY') datePart = yyyy;
  else if (form.dateFormat === 'YYYYMM') datePart = `${yyyy}${mm}`;
  else if (form.dateFormat === 'YYYYMMDD') datePart = `${yyyy}${mm}${dd}`;
  else if (form.dateFormat === 'YYMM') datePart = `${yy}${mm}`;
  else if (form.dateFormat === 'YYMMDD') datePart = `${yy}${mm}${dd}`;

  const nextSeq = Math.max(Number(form.lastSeqNo || 0) + 1, Number(form.startSeqNo || 1));
  const pad = Math.max(2, Math.min(10, Number(form.seqPadding || 4)));
  const seqStr = String(nextSeq).padStart(pad, '0');
  const sep = form.separator || '';
  const parts = [form.prefix.trim().toUpperCase() || 'NUM'];
  if (datePart) parts.push(datePart);
  parts.push(seqStr);
  if (form.suffix.trim()) parts.push(form.suffix.trim().toUpperCase());
  return parts.join(sep);
}

const DEFAULT_FORM = {
  entityCode: '',
  entityName: '',
  prefix: '',
  suffix: '',
  separator: '-',
  dateFormat: 'YYYYMMDD',
  seqPadding: 4,
  startSeqNo: 1,
  lastSeqNo: 0,
  resetFreq: 'NONE',
  isActive: 'Y' as 'Y' | 'N'
};

export const NumberGenerationPage: React.FC = () => {
  const [setups, setSetups] = useState<NumberGenSetupItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [form, setForm] = useState(DEFAULT_FORM);

  const pagination = usePagination(setups, 10);

  const loadSetups = async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await numberGenService.getAll();
      setSetups(rows);
    } catch (e: any) {
      setError(e.message || 'Failed to load number generation setups');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSetups();
  }, []);

  const livePreview = useMemo(() => formatClientPreview(form), [form]);

  const startNew = () => {
    setEditingCode(null);
    setForm(DEFAULT_FORM);
    setError(null);
    setSuccess(null);
  };

  const startEdit = (item: NumberGenSetupItem) => {
    setEditingCode(item.ENTITY_CODE);
    setForm({
      entityCode: item.ENTITY_CODE,
      entityName: item.ENTITY_NAME,
      prefix: item.PREFIX,
      suffix: item.SUFFIX || '',
      separator: item.SEPARATOR ?? '',
      dateFormat: item.DATE_FORMAT || 'NONE',
      seqPadding: Number(item.SEQ_PADDING || 4),
      startSeqNo: Number(item.START_SEQ_NO || 1),
      lastSeqNo: Number(item.LAST_SEQ_NO || 0),
      resetFreq: item.RESET_FREQ || 'NONE',
      isActive: item.IS_ACTIVE || 'Y'
    });
    setError(null);
    setSuccess(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      if (editingCode) {
        const res = await numberGenService.update(editingCode, {
          entityName: form.entityName,
          prefix: form.prefix,
          suffix: form.suffix || null,
          separator: form.separator,
          dateFormat: form.dateFormat,
          seqPadding: Number(form.seqPadding),
          startSeqNo: Number(form.startSeqNo),
          lastSeqNo: Number(form.lastSeqNo),
          resetFreq: form.resetFreq,
          isActive: form.isActive
        });
        setSuccess(res.message);
        setEditingCode(null);
        setForm(DEFAULT_FORM);
      } else {
        const res = await numberGenService.create({
          entityCode: form.entityCode,
          entityName: form.entityName,
          prefix: form.prefix,
          suffix: form.suffix || null,
          separator: form.separator,
          dateFormat: form.dateFormat,
          seqPadding: Number(form.seqPadding),
          startSeqNo: Number(form.startSeqNo),
          lastSeqNo: Number(form.lastSeqNo),
          resetFreq: form.resetFreq,
          isActive: form.isActive
        });
        setSuccess(res.message);
        setForm(DEFAULT_FORM);
      }
      await loadSetups();
    } catch (err: any) {
      setError(err.message || 'Failed to save number generation setup');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entityCode: string) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await numberGenService.remove(entityCode);
      setSuccess(res.message);
      await loadSetups();
    } catch (err: any) {
      setError(err.message || 'Failed to delete setup');
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs font-medium text-slate-500">
        <Link to="/dashboard" className="hover:text-navy transition-colors">Dashboard</Link>
        <span className="text-slate-300">/</span>
        <span>Administration</span>
        <span className="text-slate-300">/</span>
        <span className="text-navy font-semibold">Number Generation Setup</span>
      </nav>

      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy tracking-tight flex items-center gap-2.5">
            <Hash className="w-6 h-6 text-indigo-600" />
            Number Generation Setup
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Configure gap-free sequential numbering formats for Customer ID, Proposal Number, Policy Number, Surrender Number, and any future modules.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadSetups}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={startNew}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-navy hover:bg-navy-light text-white text-xs font-semibold shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Add New Entity Format
          </button>
        </div>
      </div>

      {/* Gap-Free Guarantee Banner */}
      <div className="p-4 rounded-xl bg-indigo-50/80 border border-indigo-200/80 flex items-start gap-3 text-xs text-indigo-900">
        <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
        <div>
          <strong>Gap-Free Transactional Sequencing Enabled:</strong> All numbers are allocated inside the active business transaction using row-level locking. If a save or conversion rolls back, the sequence number is never consumed or skipped.
        </div>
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

      {/* Create / Edit Form + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">
              {editingCode ? `Edit Format: ${editingCode}` : 'Add New Number Format'}
            </h2>
            {editingCode && (
              <button
                type="button"
                onClick={startNew}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Cancel Edit
              </button>
            )}
          </div>

          {/* Live Preview Pill */}
          <div className="mb-4 p-3.5 rounded-xl bg-slate-900 text-white">
            <span className="text-[10px] uppercase tracking-wider text-indigo-300 font-semibold block">
              Live Next Number Preview
            </span>
            <div className="text-lg font-mono font-bold tracking-wide mt-0.5 text-emerald-300">
              {livePreview}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Entity Code *</label>
                <input
                  type="text"
                  required
                  disabled={!!editingCode}
                  value={form.entityCode}
                  onChange={(e) => setForm({ ...form, entityCode: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_') })}
                  placeholder="e.g. CLAIM, RECEIPT"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono uppercase disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Entity Name *</label>
                <input
                  type="text"
                  required
                  value={form.entityName}
                  onChange={(e) => setForm({ ...form, entityName: e.target.value })}
                  placeholder="e.g. Claim Number"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Prefix *</label>
                <input
                  type="text"
                  required
                  maxLength={20}
                  value={form.prefix}
                  onChange={(e) => setForm({ ...form, prefix: e.target.value.toUpperCase() })}
                  placeholder="POL"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Separator</label>
                <select
                  value={form.separator}
                  onChange={(e) => setForm({ ...form, separator: e.target.value })}
                  className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs font-mono"
                >
                  <option value="-">Hyphen (-)</option>
                  <option value="/">Slash (/)</option>
                  <option value="">None</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Suffix</label>
                <input
                  type="text"
                  maxLength={20}
                  value={form.suffix}
                  onChange={(e) => setForm({ ...form, suffix: e.target.value.toUpperCase() })}
                  placeholder="Optional"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Date Format</label>
                <select
                  value={form.dateFormat}
                  onChange={(e) => setForm({ ...form, dateFormat: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                >
                  <option value="NONE">None (No Date)</option>
                  <option value="YYYY">Year (YYYY)</option>
                  <option value="YYYYMM">Year + Month (YYYYMM)</option>
                  <option value="YYYYMMDD">Full Date (YYYYMMDD)</option>
                  <option value="YYMM">Short Year + Month (YYMM)</option>
                  <option value="YYMMDD">Short Date (YYMMDD)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Sequence Padding</label>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={form.seqPadding}
                  onChange={(e) => setForm({ ...form, seqPadding: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Start Seq No</label>
                <input
                  type="number"
                  min={1}
                  value={form.startSeqNo}
                  onChange={(e) => setForm({ ...form, startSeqNo: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Last Issued Seq</label>
                <input
                  type="number"
                  min={0}
                  value={form.lastSeqNo}
                  onChange={(e) => setForm({ ...form, lastSeqNo: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Reset Frequency</label>
                <select
                  value={form.resetFreq}
                  onChange={(e) => setForm({ ...form, resetFreq: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                >
                  <option value="NONE">Never (Continuous)</option>
                  <option value="YEARLY">Yearly Reset</option>
                  <option value="MONTHLY">Monthly Reset</option>
                </select>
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

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : editingCode ? 'Update Format Setup' : 'Create Format Setup'}
            </button>
          </form>
        </div>

        {/* Configured Setups Table */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900">Configured Number Formats</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Format Components</th>
                  <th className="px-4 py-3">Next Number</th>
                  <th className="px-4 py-3 text-right">Last Seq</th>
                  <th className="px-4 py-3">Reset</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagination.pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No number generation rules configured.
                    </td>
                  </tr>
                ) : (
                  pagination.pageItems.map((item) => {
                    const isCore = CORE_ENTITIES.has(item.ENTITY_CODE);
                    return (
                      <tr key={item.ENTITY_CODE} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-bold text-indigo-700 flex items-center gap-1.5">
                            {item.ENTITY_CODE}
                            {isCore && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                                CORE
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-600">{item.ENTITY_NAME}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 font-mono">
                          Prefix: <strong>{item.PREFIX}</strong> | Date: {item.DATE_FORMAT} | Pad: {item.SEQ_PADDING}
                          {item.SUFFIX ? ` | Suffix: ${item.SUFFIX}` : ''}
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-xs font-bold">
                            {item.NEXT_PREVIEW || 'INACTIVE'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-700">
                          {item.LAST_SEQ_NO}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{item.RESET_FREQ}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-indigo-700 hover:bg-indigo-50 text-xs font-semibold"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            {!isCore && (
                              <button
                                type="button"
                                onClick={() => handleDelete(item.ENTITY_CODE)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                                title="Delete custom entity setup"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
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
    </div>
  );
};

export default NumberGenerationPage;
