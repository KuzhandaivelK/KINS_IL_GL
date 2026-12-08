import React, { useEffect, useMemo, useState } from 'react';
import { getCurrencyCode } from '../utils/currency';
import {
  Building2,
  Calculator,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  GitBranch,
  Percent,
  CheckCheck
} from 'lucide-react';
import { agencyService } from '../services/agencyService';
import {
  AgencyRecord,
  HierarchyCommLine,
  PolicyCommissionHeader,
  ProposalCommissionDetail
} from '../types/agency';

export interface PendingProposalCommissionSelection {
  agencyId: number;
  premType: string;
  basePremium: number;
  remarks: string;
  customRates: Array<{ agencyId: number; commPct: number }>;
}

interface AgencyCommissionStepProps {
  mode: 'proposal' | 'policy';
  refNo?: string | null; // PROP_NO or POL_NO
  prodCode: string;
  defaultBasePremium: number;
  readOnly?: boolean;
  onPendingChange?: (selection: PendingProposalCommissionSelection | null) => void;
  onSaved?: (msg: string) => void;
}

const fmt = (n: any) =>
  Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const AgencyCommissionStep: React.FC<AgencyCommissionStepProps> = ({
  mode,
  refNo,
  prodCode,
  defaultBasePremium,
  readOnly = false,
  onPendingChange,
  onSaved
}) => {
  const [entities, setEntities] = useState<AgencyRecord[]>([]);
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [selectedAgencyId, setSelectedAgencyId] = useState<number | ''>('');
  const [premType, setPremType] = useState<'FY' | 'RN'>('FY');
  const [basePremium, setBasePremium] = useState<number>(defaultBasePremium || 0);
  const [remarks, setRemarks] = useState<string>('');

  const [lines, setLines] = useState<HierarchyCommLine[]>([]);
  const [savedProposalComm, setSavedProposalComm] = useState<ProposalCommissionDetail | null>(null);
  const [savedPolicyComms, setSavedPolicyComms] = useState<PolicyCommissionHeader[]>([]);

  const [loading, setLoading] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusLoadingNo, setStatusLoadingNo] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    if (defaultBasePremium > 0 && basePremium === 0) {
      setBasePremium(defaultBasePremium);
    }
  }, [defaultBasePremium]);

  const loadInitial = async () => {
    setLoading(true);
    try {
      const ents = await agencyService.getEntities({ status: 'ACTIVE' });
      setEntities(ents);

      if (refNo && mode === 'proposal') {
        const existing = await agencyService.getProposalCommission(refNo);
        setSavedProposalComm(existing);
        if (existing) {
          setSelectedAgencyId(Number(existing.header.AGENCY_ID));
          setChannelFilter(existing.header.CHANNEL_TYPE);
          setPremType((existing.header.PREM_TYPE as 'FY' | 'RN') || 'FY');
          setBasePremium(Number(existing.header.BASE_PREMIUM || defaultBasePremium || 0));
          setRemarks(existing.header.REMARKS || '');
          setLines(existing.hierarchyLines || []);
        }
      } else if (refNo && mode === 'policy') {
        const list = await agencyService.getPolicyCommissions(refNo);
        setSavedPolicyComms(list);
        if (list.length > 0) {
          const latest = list[0];
          setSelectedAgencyId(Number(latest.AGENCY_ID));
          setChannelFilter(latest.CHANNEL_TYPE);
          setBasePremium(Number(latest.BASE_PREMIUM || defaultBasePremium || 0));
          setLines(latest.hierarchyLines || []);
        } else if (defaultBasePremium > 0) {
          setBasePremium(defaultBasePremium);
        }
      }
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to load agency commission data' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitial();
  }, [refNo, mode]);

  const filteredAgents = useMemo(() => {
    return entities.filter(e => channelFilter === 'ALL' || e.CHANNEL_TYPE === channelFilter);
  }, [entities, channelFilter]);

  const totals = useMemo(() => {
    const directPct = lines.filter(l => l.IS_OVERRIDE_YN === 'N').reduce((s, l) => s + Number(l.COMM_PCT || 0), 0);
    const directAmt = lines.filter(l => l.IS_OVERRIDE_YN === 'N').reduce((s, l) => s + Number(l.COMM_AMOUNT || 0), 0);
    const overridePct = lines.filter(l => l.IS_OVERRIDE_YN === 'Y').reduce((s, l) => s + Number(l.COMM_PCT || 0), 0);
    const overrideAmt = lines.filter(l => l.IS_OVERRIDE_YN === 'Y').reduce((s, l) => s + Number(l.COMM_AMOUNT || 0), 0);
    return {
      directPct: Math.round(directPct * 100) / 100,
      directAmt: Math.round(directAmt * 100) / 100,
      overridePct: Math.round(overridePct * 100) / 100,
      overrideAmt: Math.round(overrideAmt * 100) / 100,
      totalPct: Math.round((directPct + overridePct) * 100) / 100,
      totalAmt: Math.round((directAmt + overrideAmt) * 100) / 100
    };
  }, [lines]);

  // Notify parent when proposal draft has pending unsaved commission selection
  useEffect(() => {
    if (!onPendingChange) return;
    if (selectedAgencyId && lines.length > 0) {
      onPendingChange({
        agencyId: Number(selectedAgencyId),
        premType,
        basePremium,
        remarks,
        customRates: lines.map(l => ({ agencyId: Number(l.AGENCY_ID), commPct: Number(l.COMM_PCT || 0) }))
      });
    } else {
      onPendingChange(null);
    }
  }, [selectedAgencyId, premType, basePremium, remarks, lines]);

  const handleCalculatePreview = async (overrideAgencyId?: number, overridePremType?: 'FY' | 'RN') => {
    const agyId = overrideAgencyId ?? Number(selectedAgencyId);
    const pType = overridePremType ?? premType;
    if (!agyId) {
      setFeedback({ type: 'error', msg: 'Select an Agent, Broker, Partner, or Channel Entity first.' });
      return;
    }
    const prem = Number(basePremium || defaultBasePremium || 0);
    if (prem <= 0) {
      setFeedback({ type: 'error', msg: 'Please calculate Premium in Step 8 first (Base Premium must be > 0).' });
      return;
    }
    setCalculating(true);
    setFeedback(null);
    try {
      const preview = await agencyService.previewCommission({
        agencyId: agyId,
        prodCode: prodCode || 'ALL',
        basePremium: prem,
        premType: pType
      });
      setBasePremium(prem);
      setLines(preview.hierarchyLines || []);
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Commission calculation preview failed' });
    } finally {
      setCalculating(false);
    }
  };

  const handleTierPctEdit = (idx: number, newPct: number) => {
    const pct = Math.max(0, Math.min(100, Number(newPct || 0)));
    const next = [...lines];
    const amt = Math.round(((basePremium * pct) / 100) * 100) / 100;
    next[idx] = { ...next[idx], COMM_PCT: pct, COMM_AMOUNT: amt, BASE_PREMIUM: basePremium };
    setLines(next);
  };

  const handleSave = async () => {
    if (!selectedAgencyId) {
      setFeedback({ type: 'error', msg: 'Please select an Agent / Broker / Partner.' });
      return;
    }
    if (!refNo) {
      setFeedback({
        type: 'success',
        msg: 'Agent & Hierarchy Commission staged! Click "Save Proposal" to persist both the Proposal and Commission.'
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const customRates = lines.map(l => ({
        agencyId: Number(l.AGENCY_ID),
        commPct: Number(l.COMM_PCT || 0)
      }));
      if (mode === 'proposal') {
        const res = await agencyService.saveProposalCommission(refNo, {
          agencyId: Number(selectedAgencyId),
          prodCode: prodCode || 'ALL',
          basePremium: Number(basePremium || defaultBasePremium || 0),
          premType,
          remarks,
          customRates
        });
        setSavedProposalComm(res.data);
        setLines(res.data.hierarchyLines || []);
        setFeedback({ type: 'success', msg: res.message });
        if (onSaved) onSaved(res.message);
      } else {
        const res = await agencyService.savePolicyCommission(refNo, {
          agencyId: Number(selectedAgencyId),
          premType,
          basePremium: Number(basePremium || defaultBasePremium || 0),
          remarks,
          customRates
        });
        setSavedPolicyComms(res.data.commissions || []);
        if (res.data.commissions?.[0]?.hierarchyLines) {
          setLines(res.data.commissions[0].hierarchyLines);
        }
        setFeedback({ type: 'success', msg: res.message });
        if (onSaved) onSaved(res.message);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to save commission' });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (commNo: string, status: 'APPROVED' | 'PAID') => {
    setStatusLoadingNo(commNo);
    setFeedback(null);
    try {
      const res = await agencyService.updatePolicyCommissionStatus(commNo, status);
      setFeedback({ type: 'success', msg: res.message });
      if (refNo) {
        const list = await agencyService.getPolicyCommissions(refNo);
        setSavedPolicyComms(list);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to update status' });
    } finally {
      setStatusLoadingNo(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-200 pb-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-indigo-600" />
            Step 9: Agency / Broker &amp; Hierarchy Commission
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Assign the writing Agent, Broker, Partner, or Other Channel and calculate full multi-tier hierarchy commission.
          </p>
        </div>
        {savedProposalComm && mode === 'proposal' && (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            Saved: {savedProposalComm.header.AGENCY_CODE} (${fmt(savedProposalComm.header.TOTAL_COMM_AMOUNT)})
          </span>
        )}
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Selection & Calculation Bar */}
      {!readOnly && (
        <div className="bg-slate-50 border border-indigo-200 rounded-xl p-4 space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-2">
              <label className="block font-bold text-gray-700 mb-1">Channel Type</label>
              <select
                value={channelFilter}
                onChange={e => {
                  setChannelFilter(e.target.value);
                  setSelectedAgencyId('');
                  setLines([]);
                }}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-lg bg-white font-semibold"
              >
                <option value="ALL">All Channels</option>
                <option value="AGENCY">Agency (Tied)</option>
                <option value="BROKER">Broker</option>
                <option value="PARTNER">Partner</option>
                <option value="OTHER">Other Channel</option>
              </select>
            </div>

            <div className="md:col-span-5">
              <label className="block font-bold text-gray-700 mb-1">Writing Agent / Broker / Partner *</label>
              <select
                value={selectedAgencyId}
                onChange={e => {
                  const id = e.target.value ? Number(e.target.value) : '';
                  setSelectedAgencyId(id);
                  if (id && (basePremium > 0 || defaultBasePremium > 0)) {
                    handleCalculatePreview(Number(id), premType);
                  } else {
                    setLines([]);
                  }
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white font-medium"
              >
                <option value="">-- Select Producer / Broker / Partner --</option>
                {filteredAgents.map(a => (
                  <option key={a.AGENCY_ID} value={a.AGENCY_ID}>
                    [{a.CHANNEL_TYPE}] {a.AGENCY_CODE} — {a.AGENCY_NAME} (FY {a.FY_COMM_PCT}% | {a.HIERARCHY_PATH})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold text-gray-700 mb-1">Commission Basis</label>
              <select
                value={premType}
                onChange={e => {
                  const pt = e.target.value as 'FY' | 'RN';
                  setPremType(pt);
                  if (selectedAgencyId) handleCalculatePreview(Number(selectedAgencyId), pt);
                }}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-lg bg-white font-semibold"
              >
                <option value="FY">First Year (FY)</option>
                <option value="RN">Renewal (RN)</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block font-bold text-gray-700 mb-1">Commissionable Premium ({getCurrencyCode()})</label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={basePremium}
                onChange={e => setBasePremium(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white font-mono font-bold text-indigo-700"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <input
              type="text"
              value={remarks}
              onChange={e => setRemarks(e.target.value)}
              placeholder="Commission remarks / special approval notes (optional)..."
              className="flex-1 min-w-[220px] px-3 py-2 border border-gray-300 rounded-lg bg-white"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={calculating || !selectedAgencyId}
                onClick={() => handleCalculatePreview()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg font-bold"
              >
                {calculating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Calculator className="w-3.5 h-3.5" />}
                <span>Calculate Commission &amp; Hierarchy</span>
              </button>
              <button
                type="button"
                disabled={saving || !selectedAgencyId || lines.length === 0}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg font-bold"
              >
                {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{mode === 'proposal' ? (refNo ? 'Save Commission to Proposal' : 'Stage for Proposal Save') : 'Save Commission to Policy'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* KPI Summary Strip */}
      {lines.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white p-3.5 rounded-xl border border-gray-200">
            <div className="text-[11px] text-gray-500 font-semibold">Base Premium</div>
            <div className="text-lg font-extrabold font-mono text-gray-900 mt-0.5">{getCurrencyCode()} {fmt(basePremium)}</div>
          </div>
          <div className="bg-white p-3.5 rounded-xl border border-emerald-200">
            <div className="text-[11px] text-emerald-700 font-semibold">Direct Producer Commission</div>
            <div className="text-lg font-extrabold font-mono text-emerald-700 mt-0.5">
              {getCurrencyCode()} {fmt(totals.directAmt)} <span className="text-xs font-bold">({totals.directPct}%)</span>
            </div>
          </div>
          <div className="bg-white p-3.5 rounded-xl border border-purple-200">
            <div className="text-[11px] text-purple-700 font-semibold">Upline Hierarchy Override</div>
            <div className="text-lg font-extrabold font-mono text-purple-700 mt-0.5">
              {getCurrencyCode()} {fmt(totals.overrideAmt)} <span className="text-xs font-bold">({totals.overridePct}%)</span>
            </div>
          </div>
          <div className="bg-indigo-950 text-white p-3.5 rounded-xl">
            <div className="text-[11px] text-indigo-300 font-semibold">Total Policy Commission</div>
            <div className="text-lg font-extrabold font-mono text-cyan-300 mt-0.5">
              {getCurrencyCode()} {fmt(totals.totalAmt)} <span className="text-xs font-bold">({totals.totalPct}%)</span>
            </div>
          </div>
        </div>
      )}

      {/* Hierarchy Breakdown Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
          <span className="text-xs font-bold text-gray-800 flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-indigo-600" />
            Commission Hierarchy Breakdown ({lines.length} Tier{lines.length === 1 ? '' : 's'})
          </span>
          {!readOnly && lines.length > 0 && (
            <span className="text-[11px] text-gray-500">You may adjust individual tier Rate % before saving</span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-gray-50/70 text-gray-600 uppercase font-semibold border-b border-gray-200">
              <tr>
                <th className="py-2.5 px-3">Tier</th>
                <th className="py-2.5 px-3">Entity Code &amp; Name</th>
                <th className="py-2.5 px-3">Channel / Role</th>
                <th className="py-2.5 px-3 text-center">Type</th>
                <th className="py-2.5 px-3 text-right">Base Premium</th>
                <th className="py-2.5 px-3 text-right">Comm Rate (%)</th>
                <th className="py-2.5 px-3 text-right">Comm Amount ({getCurrencyCode()})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-gray-400">Loading agency hierarchy...</td>
                </tr>
              ) : lines.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-gray-400">
                    Select an Agent, Broker, Partner, or Other Channel above to preview hierarchy commission.
                  </td>
                </tr>
              ) : (
                lines.map((line, idx) => (
                  <tr key={`${line.AGENCY_ID}-${idx}`} className={line.IS_OVERRIDE_YN === 'N' ? 'bg-emerald-50/30' : 'hover:bg-slate-50'}>
                    <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">T{line.TIER_ORDER}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-mono font-bold text-gray-900">{line.AGENCY_CODE}</div>
                      <div className="text-gray-700">{line.AGENCY_NAME}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-bold text-indigo-700">{line.CHANNEL_TYPE}</span>
                      <div className="text-[10px] text-gray-500">{line.HIERARCHY_LEVEL.replace(/_/g, ' ')}</div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          line.IS_OVERRIDE_YN === 'N'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-purple-100 text-purple-800'
                        }`}
                      >
                        {line.IS_OVERRIDE_YN === 'N' ? 'DIRECT' : 'OVERRIDE'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{getCurrencyCode()} {fmt(line.BASE_PREMIUM)}</td>
                    <td className="py-2.5 px-3 text-right">
                      {!readOnly ? (
                        <input
                          type="number"
                          step="0.25"
                          min={0}
                          max={100}
                          value={line.COMM_PCT}
                          onChange={e => handleTierPctEdit(idx, Number(e.target.value))}
                          className="w-20 px-2 py-1 border border-gray-300 rounded text-right font-mono font-bold"
                        />
                      ) : (
                        <span className="font-mono font-bold">{line.COMM_PCT}%</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-extrabold text-emerald-700">{getCurrencyCode()} {fmt(line.COMM_AMOUNT)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Policy Mode: Saved Commission Ledger History (FY & RN) */}
      {mode === 'policy' && savedPolicyComms.length > 0 && (
        <div className="bg-white rounded-xl border border-indigo-200 overflow-hidden">
          <div className="px-4 py-3 bg-indigo-50 border-b border-indigo-100 flex items-center justify-between">
            <span className="text-xs font-bold text-indigo-950 flex items-center gap-2">
              <Percent className="w-4 h-4 text-indigo-600" />
              Policy Commission Ledger Entries ({savedPolicyComms.length})
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 text-gray-600 uppercase font-semibold border-b border-gray-200">
                <tr>
                  <th className="py-2.5 px-3">Comm No</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Writing Agent / Broker</th>
                  <th className="py-2.5 px-3 text-right">Base Prem</th>
                  <th className="py-2.5 px-3 text-right">Direct</th>
                  <th className="py-2.5 px-3 text-right">Override</th>
                  <th className="py-2.5 px-3 text-right">Total Comm</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {savedPolicyComms.map(c => (
                  <tr key={c.COMM_NO} className="hover:bg-indigo-50/20">
                    <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">
                      <div>{c.COMM_NO}</div>
                      <div className="text-[10px] text-gray-400">{c.COMM_DATE}</div>
                    </td>
                    <td className="py-2.5 px-3 font-bold">{c.PREM_TYPE}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-gray-900">{c.AGENCY_CODE} — {c.AGENCY_NAME}</div>
                      <div className="text-[10px] text-gray-500">{c.CHANNEL_TYPE} &bull; {(c.hierarchyLines || []).length} hierarchy tier(s)</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">{getCurrencyCode()} {fmt(c.BASE_PREMIUM)}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-700">{getCurrencyCode()} {fmt(c.DIRECT_COMM_AMOUNT)}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-purple-700">{getCurrencyCode()} {fmt(c.OVERRIDE_COMM_AMOUNT)}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-extrabold text-gray-900">{getCurrencyCode()} {fmt(c.TOTAL_COMM_AMOUNT)} ({c.TOTAL_COMM_PCT}%)</td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          c.COMM_STATUS === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : c.COMM_STATUS === 'APPROVED'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {c.COMM_STATUS}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex gap-1.5">
                        {c.COMM_STATUS === 'CALCULATED' && (
                          <button
                            type="button"
                            disabled={statusLoadingNo === c.COMM_NO}
                            onClick={() => handleStatusChange(c.COMM_NO, 'APPROVED')}
                            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-bold"
                          >
                            Approve
                          </button>
                        )}
                        {c.COMM_STATUS === 'APPROVED' && (
                          <button
                            type="button"
                            disabled={statusLoadingNo === c.COMM_NO}
                            onClick={() => handleStatusChange(c.COMM_NO, 'PAID')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold"
                          >
                            <CheckCheck className="w-3 h-3" /> Mark Paid
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default AgencyCommissionStep;
