import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  Search,
  RefreshCw,
  Edit3,
  Trash2,
  GitBranch,
  Table2,
  Percent,
  CheckCircle2,
  AlertTriangle,
  X,
  Save,
  Users,
  Briefcase,
  Handshake,
  Globe
} from 'lucide-react';
import { agencyService } from '../services/agencyService';
import { TablePagination, usePagination } from '../components/TablePagination';
import { productService } from '../services/productService';
import { AgencyRecord, AgencyCommRateRecord, DistributionChannelType } from '../types/agency';

const CHANNEL_META: Record<
  DistributionChannelType,
  { label: string; badge: string; icon: React.FC<any>; subChannels: string[]; levels: Array<{ code: string; label: string; tier: number }> }
> = {
  AGENCY: {
    label: 'Tied Agency (Hierarchy)',
    badge: 'bg-blue-100 text-blue-800 border-blue-200',
    icon: Users,
    subChannels: ['TIED_AGENCY', 'CAREER_AGENCY', 'PREMIER_AGENCY'],
    levels: [
      { code: 'REGIONAL_DIRECTOR', label: 'Tier 1 — Regional Director', tier: 1 },
      { code: 'BRANCH_MANAGER', label: 'Tier 2 — Branch Manager', tier: 2 },
      { code: 'UNIT_MANAGER', label: 'Tier 3 — Unit Manager', tier: 3 },
      { code: 'SENIOR_AGENT', label: 'Tier 4 — Senior Agent', tier: 4 },
      { code: 'WRITING_AGENT', label: 'Tier 4 — Writing Agent', tier: 4 }
    ]
  },
  BROKER: {
    label: 'Insurance Broker',
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    icon: Briefcase,
    subChannels: ['CORPORATE_BROKER', 'RETAIL_BROKER', 'INTERNATIONAL_BROKER'],
    levels: [
      { code: 'PRINCIPAL_BROKER', label: 'Tier 1 — Principal Broker / House', tier: 1 },
      { code: 'BROKER_MANAGER', label: 'Tier 2 — Brokerage Manager', tier: 2 },
      { code: 'SUB_BROKER', label: 'Tier 4 — Sub-Broker / Producer', tier: 4 }
    ]
  },
  PARTNER: {
    label: 'Strategic Partner',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    icon: Handshake,
    subChannels: ['BANCASSURANCE', 'CORPORATE_AGENT', 'AFFINITY_PARTNER', 'TPA_PARTNER'],
    levels: [
      { code: 'PARTNER_HEAD', label: 'Tier 1 — Partner Head Office', tier: 1 },
      { code: 'PARTNER_BRANCH', label: 'Tier 2 — Partner Regional Branch', tier: 2 },
      { code: 'PARTNER_ADVISOR', label: 'Tier 4 — Partner Relationship Advisor', tier: 4 }
    ]
  },
  OTHER: {
    label: 'Other Distribution Channels',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    icon: Globe,
    subChannels: ['AGGREGATOR', 'WORKSITE', 'DIRECT_SALES', 'TELE_SALES', 'DIGITAL_EMBEDDED'],
    levels: [
      { code: 'CHANNEL_HEAD', label: 'Tier 1 — Channel Director', tier: 1 },
      { code: 'CHANNEL_REP', label: 'Tier 4 — Channel Producer / Desk', tier: 4 }
    ]
  }
};

const emptyEntityForm = (): Partial<AgencyRecord> => ({
  AGENCY_CODE: '',
  AGENCY_NAME: '',
  CHANNEL_TYPE: 'AGENCY',
  SUB_CHANNEL: 'TIED_AGENCY',
  HIERARCHY_LEVEL: 'WRITING_AGENT',
  TIER_ORDER: 4,
  PARENT_AGENCY_ID: null,
  BRANCH_NAME: '',
  LICENSE_NO: '',
  LICENSE_EXPIRY_DATE: '',
  CONTACT_PERSON: '',
  MOBILE: '',
  EMAIL: '',
  TAX_ID: '',
  BANK_NAME: '',
  BANK_ACCOUNT_NO: '',
  FY_COMM_PCT: 20,
  RN_COMM_PCT: 5,
  OVERRIDE_FY_PCT: 0,
  OVERRIDE_RN_PCT: 0,
  STATUS: 'ACTIVE',
  REMARKS: ''
});

export const AgencySetupPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'entities' | 'rates'>('entities');
  const [viewMode, setViewMode] = useState<'tree' | 'table'>('tree');
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const [entities, setEntities] = useState<AgencyRecord[]>([]);
  const [rates, setRates] = useState<AgencyCommRateRecord[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Entity Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<AgencyRecord>>(emptyEntityForm());
  const [saving, setSaving] = useState(false);

  // Rate Rule Form state
  const [rateForm, setRateForm] = useState<Partial<AgencyCommRateRecord>>({
    CHANNEL_TYPE: 'AGENCY',
    PROD_CODE: 'ALL',
    HIERARCHY_LEVEL: 'WRITING_AGENT',
    FY_COMM_PCT: 20,
    RN_COMM_PCT: 5,
    OVERRIDE_FY_PCT: 0,
    OVERRIDE_RN_PCT: 0,
    REMARKS: ''
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ents, rts, prodRes] = await Promise.all([
        agencyService.getEntities(),
        agencyService.getRates(),
        productService.getProducts().catch(() => ({ data: [] }))
      ]);
      setEntities(ents);
      setRates(rts);
      setProducts(Array.isArray(prodRes) ? prodRes : (prodRes as any)?.data || []);
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to load agency setup data' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const filteredEntities = useMemo(() => {
    return entities.filter(e => {
      if (channelFilter !== 'ALL' && e.CHANNEL_TYPE !== channelFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          e.AGENCY_CODE.toLowerCase().includes(q) ||
          e.AGENCY_NAME.toLowerCase().includes(q) ||
          (e.BRANCH_NAME || '').toLowerCase().includes(q) ||
          (e.LICENSE_NO || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [entities, channelFilter, search]);

  const entityPagination = usePagination(filteredEntities, 10);

  const channelCounts = useMemo(() => {
    const map: Record<string, number> = { AGENCY: 0, BROKER: 0, PARTNER: 0, OTHER: 0 };
    for (const e of entities) map[e.CHANNEL_TYPE] = (map[e.CHANNEL_TYPE] || 0) + 1;
    return map;
  }, [entities]);

  // Build hierarchical tree for visual Tree View
  const treeRoots = useMemo(() => {
    const idSet = new Set(filteredEntities.map(e => Number(e.AGENCY_ID)));
    const childrenMap = new Map<number, AgencyRecord[]>();
    const roots: AgencyRecord[] = [];
    for (const e of filteredEntities) {
      if (e.PARENT_AGENCY_ID && idSet.has(Number(e.PARENT_AGENCY_ID))) {
        const pid = Number(e.PARENT_AGENCY_ID);
        if (!childrenMap.has(pid)) childrenMap.set(pid, []);
        childrenMap.get(pid)!.push(e);
      } else {
        roots.push(e);
      }
    }
    return { roots, childrenMap };
  }, [filteredEntities]);

  const openCreateModal = (defaultChannel: DistributionChannelType = 'AGENCY', parentId: number | null = null) => {
    const meta = CHANNEL_META[defaultChannel];
    const defaultLvl = parentId ? meta.levels[meta.levels.length - 1] : meta.levels[0];
    setEditingId(null);
    setForm({
      ...emptyEntityForm(),
      CHANNEL_TYPE: defaultChannel,
      SUB_CHANNEL: meta.subChannels[0],
      HIERARCHY_LEVEL: defaultLvl.code,
      TIER_ORDER: defaultLvl.tier,
      PARENT_AGENCY_ID: parentId,
      FY_COMM_PCT: defaultLvl.tier === 4 ? 20 : 0,
      RN_COMM_PCT: defaultLvl.tier === 4 ? 5 : 0,
      OVERRIDE_FY_PCT: defaultLvl.tier < 4 ? 3 : 0,
      OVERRIDE_RN_PCT: defaultLvl.tier < 4 ? 1 : 0
    });
    setModalOpen(true);
  };

  const openEditModal = (rec: AgencyRecord) => {
    setEditingId(rec.AGENCY_ID);
    setForm({ ...rec });
    setModalOpen(true);
  };

  const handleSaveEntity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!String(form.MOBILE || '').trim()) {
      setFeedback({ type: 'error', msg: 'Phone / Mobile number is required.' });
      return;
    }
    if (!String(form.EMAIL || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(form.EMAIL || '').trim())) {
      setFeedback({ type: 'error', msg: 'A valid Email address is required.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = editingId
        ? await agencyService.updateEntity(editingId, form)
        : await agencyService.createEntity(form);
      setFeedback({ type: 'success', msg: res.message });
      setModalOpen(false);
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to save distribution entity' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntity = async (rec: AgencyRecord) => {
    if (!window.confirm(`Deactivate ${rec.AGENCY_CODE} (${rec.AGENCY_NAME})?`)) return;
    setFeedback(null);
    try {
      const res = await agencyService.deleteEntity(rec.AGENCY_ID);
      setFeedback({ type: 'success', msg: res.message });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to deactivate entity' });
    }
  };

  const handleSaveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await agencyService.saveRate(rateForm);
      setRates(res.data);
      setFeedback({ type: 'success', msg: res.message });
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to save commission rate rule' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRate = async (rateId: number) => {
    try {
      await agencyService.deleteRate(rateId);
      setFeedback({ type: 'success', msg: 'Commission rate rule deleted.' });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to delete rate' });
    }
  };

  const renderTreeNode = (node: AgencyRecord, depth: number = 0): React.ReactNode => {
    const children = treeRoots.childrenMap.get(Number(node.AGENCY_ID)) || [];
    const chMeta = CHANNEL_META[node.CHANNEL_TYPE] || CHANNEL_META.AGENCY;
    return (
      <div key={node.AGENCY_ID} className="space-y-1.5">
        <div
          style={{ marginLeft: `${depth * 24}px` }}
          className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-white border border-gray-200 hover:border-indigo-300 shadow-2xs transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-xs font-extrabold text-indigo-700 shrink-0">
              T{node.TIER_ORDER}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-indigo-700">{node.AGENCY_CODE}</span>
                <span className="text-xs font-bold text-gray-900">{node.AGENCY_NAME}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${chMeta.badge}`}>
                  {node.CHANNEL_TYPE} {node.SUB_CHANNEL ? `• ${node.SUB_CHANNEL.replace(/_/g, ' ')}` : ''}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                  {node.HIERARCHY_LEVEL.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="text-[11px] text-gray-500 mt-0.5 flex flex-wrap gap-3">
                <span>Branch: <strong>{node.BRANCH_NAME || '-'}</strong></span>
                <span>License: <strong className="font-mono">{node.LICENSE_NO || '-'}</strong></span>
                <span>Direct FY/RN: <strong className="font-mono text-emerald-700">{node.FY_COMM_PCT}% / {node.RN_COMM_PCT}%</strong></span>
                <span>Upline Override FY/RN: <strong className="font-mono text-purple-700">{node.OVERRIDE_FY_PCT}% / {node.OVERRIDE_RN_PCT}%</strong></span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openCreateModal(node.CHANNEL_TYPE, node.AGENCY_ID)}
              className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
              title="Add subordinate under this hierarchy node"
            >
              <Plus className="w-3 h-3" /> Add Sub-Tier
            </button>
            <button
              type="button"
              onClick={() => openEditModal(node)}
              className="p-1.5 text-gray-600 hover:text-indigo-700 hover:bg-gray-100 rounded-lg"
              title="Edit entity"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleDeleteEntity(node)}
              className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg"
              title="Deactivate entity"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        {children.map(child => renderTreeNode(child, depth + 1))}
      </div>
    );
  };

  const currentChannelMeta = CHANNEL_META[(form.CHANNEL_TYPE as DistributionChannelType) || 'AGENCY'];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
            <Building2 className="w-7 h-7 text-indigo-600" />
            Agency &amp; Distribution Channel Setup
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Configure Tied Agency Hierarchies, Brokers, Strategic Partners, Other Distribution Channels, and Commission Rate Rules
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="p-2.5 border border-gray-200 bg-white rounded-xl hover:bg-gray-50 text-gray-600"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => openCreateModal('AGENCY', null)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Create Agency / Channel Entity</span>
          </button>
        </div>
      </div>

      {/* 4 Distribution Channel KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {(['AGENCY', 'BROKER', 'PARTNER', 'OTHER'] as DistributionChannelType[]).map(ch => {
          const meta = CHANNEL_META[ch];
          const Icon = meta.icon;
          const active = channelFilter === ch;
          return (
            <button
              key={ch}
              type="button"
              onClick={() => setChannelFilter(active ? 'ALL' : ch)}
              className={`text-left p-4 rounded-xl border transition-all ${
                active ? 'bg-indigo-50 border-indigo-500 ring-2 ring-indigo-200' : 'bg-white border-gray-200 hover:border-indigo-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badge}`}>{ch}</span>
                <Icon className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-2xl font-extrabold text-gray-900 mt-2">{channelCounts[ch] || 0}</div>
              <div className="text-xs text-gray-600 font-medium">{meta.label}</div>
            </button>
          );
        })}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Main Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-3 border-b border-gray-200 pb-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('entities')}
            className={`px-4 py-2.5 rounded-t-xl text-xs font-bold border-b-2 inline-flex items-center gap-2 ${
              activeTab === 'entities' ? 'border-indigo-600 text-indigo-700 bg-indigo-50/60' : 'border-transparent text-gray-600'
            }`}
          >
            <GitBranch className="w-4 h-4" />
            <span>Agencies, Brokers, Partners &amp; Hierarchy ({entities.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rates')}
            className={`px-4 py-2.5 rounded-t-xl text-xs font-bold border-b-2 inline-flex items-center gap-2 ${
              activeTab === 'rates' ? 'border-indigo-600 text-indigo-700 bg-indigo-50/60' : 'border-transparent text-gray-600'
            }`}
          >
            <Percent className="w-4 h-4" />
            <span>Product / Channel Commission Rate Rules ({rates.length})</span>
          </button>
        </div>

        {activeTab === 'entities' && (
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search code, name, branch..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 border border-gray-300 rounded-lg text-xs w-56"
              />
            </div>
            <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('tree')}
                className={`px-2.5 py-1 rounded-md font-bold inline-flex items-center gap-1 ${
                  viewMode === 'tree' ? 'bg-indigo-600 text-white' : 'text-gray-600'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" /> Hierarchy Tree
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1 rounded-md font-bold inline-flex items-center gap-1 ${
                  viewMode === 'table' ? 'bg-indigo-600 text-white' : 'text-gray-600'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" /> Table
              </button>
            </div>
          </div>
        )}
      </div>

      {/* TAB 1: ENTITIES & HIERARCHY */}
      {activeTab === 'entities' && (
        viewMode === 'tree' ? (
          <div className="space-y-2.5">
            {treeRoots.roots.length === 0 ? (
              <div className="bg-white p-10 rounded-xl border border-gray-200 text-center text-xs text-gray-400">
                No distribution entities match the current filter.
              </div>
            ) : (
              treeRoots.roots.map(root => renderTreeNode(root, 0))
            )}
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 text-gray-700 uppercase font-semibold border-b border-gray-200">
                  <tr>
                    <th className="py-3 px-4">Code &amp; Name</th>
                    <th className="py-3 px-4">Channel / Sub-Channel</th>
                    <th className="py-3 px-4">Hierarchy Level &amp; Path</th>
                    <th className="py-3 px-4">Branch &amp; License</th>
                    <th className="py-3 px-4 text-right">Direct FY / RN</th>
                    <th className="py-3 px-4 text-right">Override FY / RN</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {entityPagination.pageItems.map(e => (
                    <tr key={e.AGENCY_ID} className="hover:bg-indigo-50/20">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-indigo-700">{e.AGENCY_CODE}</div>
                        <div className="font-semibold text-gray-900">{e.AGENCY_NAME}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${CHANNEL_META[e.CHANNEL_TYPE]?.badge || ''}`}>
                          {e.CHANNEL_TYPE}
                        </span>
                        <div className="text-[10px] text-gray-500 mt-0.5">{e.SUB_CHANNEL || '-'}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-gray-800">T{e.TIER_ORDER} — {e.HIERARCHY_LEVEL.replace(/_/g, ' ')}</div>
                        <div className="text-[10px] font-mono text-gray-500">{e.HIERARCHY_PATH}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div>{e.BRANCH_NAME || '-'}</div>
                        <div className="text-[10px] font-mono text-gray-500">{e.LICENSE_NO || '-'}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                        {e.FY_COMM_PCT}% / {e.RN_COMM_PCT}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-purple-700">
                        {e.OVERRIDE_FY_PCT}% / {e.OVERRIDE_RN_PCT}%
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex gap-1.5">
                          <button type="button" onClick={() => openEditModal(e)} className="px-2 py-1 bg-indigo-50 text-indigo-700 rounded font-bold text-[11px]">
                            Edit
                          </button>
                          <button type="button" onClick={() => handleDeleteEntity(e)} className="px-2 py-1 bg-red-50 text-red-700 rounded font-bold text-[11px]">
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <TablePagination
                page={entityPagination.page}
                totalPages={entityPagination.totalPages}
                totalItems={entityPagination.totalItems}
                onPageChange={entityPagination.setPage}
                itemLabel="agencies"
              />
            </div>
          </div>
        )
      )}

      {/* TAB 2: PRODUCT / CHANNEL COMMISSION RATE RULES */}
      {activeTab === 'rates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveRate} className="lg:col-span-4 bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3 text-xs">
            <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2">
              Add Product / Channel Commission Override Rule
            </h3>
            <p className="text-[11px] text-gray-500">
              The Commission Rating Engine checks product-specific rules here first, then falls back to each entity&apos;s default rates.
            </p>
            <div>
              <label className="block font-bold text-gray-700 mb-1">Distribution Channel</label>
              <select
                value={rateForm.CHANNEL_TYPE}
                onChange={e => {
                  const ch = e.target.value as DistributionChannelType;
                  setRateForm({ ...rateForm, CHANNEL_TYPE: ch, HIERARCHY_LEVEL: CHANNEL_META[ch].levels[0].code });
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="AGENCY">AGENCY</option>
                <option value="BROKER">BROKER</option>
                <option value="PARTNER">PARTNER</option>
                <option value="OTHER">OTHER</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-gray-700 mb-1">Product Code</label>
              <select
                value={rateForm.PROD_CODE}
                onChange={e => setRateForm({ ...rateForm, PROD_CODE: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="ALL">ALL — All Products</option>
                {products.map((p: any) => (
                  <option key={p.PROD_CODE} value={p.PROD_CODE}>
                    {p.PROD_CODE} — {p.PROD_NAME}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-gray-700 mb-1">Hierarchy Level</label>
              <select
                value={rateForm.HIERARCHY_LEVEL}
                onChange={e => setRateForm({ ...rateForm, HIERARCHY_LEVEL: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                {CHANNEL_META[(rateForm.CHANNEL_TYPE as DistributionChannelType) || 'AGENCY'].levels.map(l => (
                  <option key={l.code} value={l.code}>{l.label}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Direct FY %</label>
                <input type="number" step="0.25" min={0} max={100} value={rateForm.FY_COMM_PCT} onChange={e => setRateForm({ ...rateForm, FY_COMM_PCT: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Direct RN %</label>
                <input type="number" step="0.25" min={0} max={100} value={rateForm.RN_COMM_PCT} onChange={e => setRateForm({ ...rateForm, RN_COMM_PCT: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Override FY %</label>
                <input type="number" step="0.25" min={0} max={100} value={rateForm.OVERRIDE_FY_PCT} onChange={e => setRateForm({ ...rateForm, OVERRIDE_FY_PCT: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Override RN %</label>
                <input type="number" step="0.25" min={0} max={100} value={rateForm.OVERRIDE_RN_PCT} onChange={e => setRateForm({ ...rateForm, OVERRIDE_RN_PCT: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg font-mono" />
              </div>
            </div>
            <input type="text" placeholder="Remarks (optional)" value={rateForm.REMARKS || ''} onChange={e => setRateForm({ ...rateForm, REMARKS: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
            <button type="submit" disabled={saving} className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold">
              {saving ? 'Saving...' : 'Save Commission Rate Rule'}
            </button>
          </form>

          <div className="lg:col-span-8 bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-gray-100 font-bold text-sm">Active Product/Channel Rate Rules ({rates.length})</div>
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Channel</th>
                  <th className="py-2.5 px-3">Product</th>
                  <th className="py-2.5 px-3">Hierarchy Level</th>
                  <th className="py-2.5 px-3 text-right">Direct FY/RN</th>
                  <th className="py-2.5 px-3 text-right">Override FY/RN</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rates.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-gray-400">
                      No custom product rate overrides configured. The system uses each entity&apos;s default FY/RN and Override percentages.
                    </td>
                  </tr>
                ) : (
                  rates.map(r => (
                    <tr key={r.RATE_ID}>
                      <td className="py-2.5 px-3 font-bold text-indigo-700">{r.CHANNEL_TYPE}</td>
                      <td className="py-2.5 px-3 font-mono">{r.PROD_CODE} — {r.PROD_NAME}</td>
                      <td className="py-2.5 px-3">{r.HIERARCHY_LEVEL.replace(/_/g, ' ')}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">{r.FY_COMM_PCT}% / {r.RN_COMM_PCT}%</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-purple-700">{r.OVERRIDE_FY_PCT}% / {r.OVERRIDE_RN_PCT}%</td>
                      <td className="py-2.5 px-3 text-right">
                        <button type="button" onClick={() => r.RATE_ID && handleDeleteRate(r.RATE_ID)} className="text-red-600 hover:underline font-bold">
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CREATE / EDIT ENTITY MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSaveEntity} className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-gray-200">
            <div className="bg-indigo-950 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-indigo-300 font-bold">Agency &amp; Distribution Master</div>
                <h3 className="text-sm font-bold">{editingId ? `Edit ${form.AGENCY_CODE}` : 'Create Agency / Broker / Partner / Channel Entity'}</h3>
              </div>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-5 h-5 text-indigo-200 hover:text-white" /></button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Entity Code *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingId)}
                    value={form.AGENCY_CODE || ''}
                    onChange={e => setForm({ ...form, AGENCY_CODE: e.target.value.toUpperCase() })}
                    placeholder="e.g. AGY-AGT-003"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono uppercase disabled:bg-gray-100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-gray-700 mb-1">Agency / Broker / Partner Name *</label>
                  <input
                    type="text"
                    required
                    value={form.AGENCY_NAME || ''}
                    onChange={e => setForm({ ...form, AGENCY_NAME: e.target.value })}
                    placeholder="Full Legal Name or Producer Name"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Distribution Channel *</label>
                  <select
                    value={form.CHANNEL_TYPE || 'AGENCY'}
                    onChange={e => {
                      const ch = e.target.value as DistributionChannelType;
                      const meta = CHANNEL_META[ch];
                      setForm({
                        ...form,
                        CHANNEL_TYPE: ch,
                        SUB_CHANNEL: meta.subChannels[0],
                        HIERARCHY_LEVEL: meta.levels[meta.levels.length - 1].code,
                        TIER_ORDER: meta.levels[meta.levels.length - 1].tier
                      });
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg font-semibold"
                  >
                    <option value="AGENCY">1. AGENCY (Tied Hierarchy)</option>
                    <option value="BROKER">2. BROKER</option>
                    <option value="PARTNER">3. PARTNER (Banca / Corporate)</option>
                    <option value="OTHER">4. OTHER CHANNEL</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Sub-Channel</label>
                  <select
                    value={form.SUB_CHANNEL || ''}
                    onChange={e => setForm({ ...form, SUB_CHANNEL: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  >
                    {currentChannelMeta.subChannels.map(sc => (
                      <option key={sc} value={sc}>{sc.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Hierarchy Level *</label>
                  <select
                    value={form.HIERARCHY_LEVEL || ''}
                    onChange={e => {
                      const found = currentChannelMeta.levels.find(l => l.code === e.target.value);
                      setForm({ ...form, HIERARCHY_LEVEL: e.target.value, TIER_ORDER: found?.tier ?? 4 });
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  >
                    {currentChannelMeta.levels.map(l => (
                      <option key={l.code} value={l.code}>{l.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Reports To (Upline Parent in Hierarchy)</label>
                  <select
                    value={form.PARENT_AGENCY_ID || ''}
                    onChange={e => setForm({ ...form, PARENT_AGENCY_ID: e.target.value ? Number(e.target.value) : null })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  >
                    <option value="">-- Top-Level / No Upline Parent --</option>
                    {entities
                      .filter(e => e.AGENCY_ID !== editingId && e.CHANNEL_TYPE === form.CHANNEL_TYPE)
                      .map(p => (
                        <option key={p.AGENCY_ID} value={p.AGENCY_ID}>
                          [T{p.TIER_ORDER}] {p.AGENCY_CODE} — {p.AGENCY_NAME} ({p.HIERARCHY_LEVEL.replace(/_/g, ' ')})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Branch / Office Location</label>
                  <input type="text" value={form.BRANCH_NAME || ''} onChange={e => setForm({ ...form, BRANCH_NAME: e.target.value })} placeholder="e.g. Muscat Central" className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
              </div>

              {/* Commission Rates Box */}
              <div className="p-4 bg-indigo-50/60 border border-indigo-200 rounded-xl space-y-2.5">
                <div className="font-bold text-indigo-950 uppercase text-[11px]">Default Commission &amp; Hierarchy Override Rates (%)</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Direct FY %</label>
                    <input type="number" step="0.25" min={0} max={100} value={form.FY_COMM_PCT ?? 0} onChange={e => setForm({ ...form, FY_COMM_PCT: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg bg-white font-mono font-bold text-emerald-700" />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Direct Renewal %</label>
                    <input type="number" step="0.25" min={0} max={100} value={form.RN_COMM_PCT ?? 0} onChange={e => setForm({ ...form, RN_COMM_PCT: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg bg-white font-mono font-bold text-emerald-700" />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Override FY %</label>
                    <input type="number" step="0.25" min={0} max={100} value={form.OVERRIDE_FY_PCT ?? 0} onChange={e => setForm({ ...form, OVERRIDE_FY_PCT: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg bg-white font-mono font-bold text-purple-700" />
                  </div>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Override RN %</label>
                    <input type="number" step="0.25" min={0} max={100} value={form.OVERRIDE_RN_PCT ?? 0} onChange={e => setForm({ ...form, OVERRIDE_RN_PCT: Number(e.target.value) })} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg bg-white font-mono font-bold text-purple-700" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">License No</label>
                  <input type="text" value={form.LICENSE_NO || ''} onChange={e => setForm({ ...form, LICENSE_NO: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">License Expiry</label>
                  <input type="date" value={form.LICENSE_EXPIRY_DATE || ''} onChange={e => setForm({ ...form, LICENSE_EXPIRY_DATE: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Status</label>
                  <select value={form.STATUS || 'ACTIVE'} onChange={e => setForm({ ...form, STATUS: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Contact Person</label>
                  <input type="text" value={form.CONTACT_PERSON || ''} onChange={e => setForm({ ...form, CONTACT_PERSON: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Phone / Mobile <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+91 9876543210"
                    value={form.MOBILE || ''}
                    onChange={e => setForm({ ...form, MOBILE: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="agent@agency.com"
                    value={form.EMAIL || ''}
                    onChange={e => setForm({ ...form, EMAIL: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Bank Name</label>
                  <input type="text" value={form.BANK_NAME || ''} onChange={e => setForm({ ...form, BANK_NAME: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-gray-700 mb-1">Bank Account / IBAN</label>
                  <input type="text" value={form.BANK_ACCOUNT_NO || ''} onChange={e => setForm({ ...form, BANK_ACCOUNT_NO: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
                </div>
              </div>
              {String(form.HIERARCHY_LEVEL || '').toUpperCase() === 'WRITING_AGENT' && (
                <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-800">
                  <strong>B2B Portal Auto-Provisioning:</strong> Saving a <strong>Writing Agent</strong> automatically creates an active B2B Partner Portal login using the Agent Code / Email (default password: <code className="font-mono font-bold">Portal@123</code>) and logs/emails the credentials.
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-xs font-bold text-gray-700">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold">
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Entity'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default AgencySetupPage;
