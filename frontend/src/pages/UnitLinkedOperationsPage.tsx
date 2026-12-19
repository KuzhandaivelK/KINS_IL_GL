import React, { useEffect, useState } from 'react';
import {
  Layers,
  RefreshCw,
  PieChart,
  ArrowLeftRight,
  Wallet,
  TrendingDown,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import {
  unitLinkedService,
  UlipFundItem,
  UlipPolicyListItem,
  UlipPolicySummary
} from '../services/unitLinkedService';
import { TablePagination, usePagination } from '../components/TablePagination';
import { getCurrencyCode } from '../utils/currency';

type TabKey = 'allocation' | 'redirection' | 'withdrawal' | 'redemption' | 'ledger';

const fmt = (n: number, dec = 2) =>
  Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec
  });

export const UnitLinkedOperationsPage: React.FC = () => {
  const [funds, setFunds] = useState<UlipFundItem[]>([]);
  const [policies, setPolicies] = useState<UlipPolicyListItem[]>([]);
  const [selectedPolNo, setSelectedPolNo] = useState<string>('');
  const [summary, setSummary] = useState<UlipPolicySummary | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('allocation');

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // 1. Fund Allocation for Premium state
  const [allocMap, setAllocMap] = useState<Record<string, number>>({});
  const [premAmount, setPremAmount] = useState<string>('0');
  const [allocChargePct, setAllocChargePct] = useState<string>('5');
  const [allocRemarks, setAllocRemarks] = useState<string>('');

  // 2. Premium Redirection state
  const [redirMap, setRedirMap] = useState<Record<string, number>>({});
  const [redirEffDate, setRedirEffDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [redirRemarks, setRedirRemarks] = useState<string>('');

  // 3. Partial Withdrawal state
  const [wdFundCode, setWdFundCode] = useState<string>('');
  const [wdAmount, setWdAmount] = useState<string>('');
  const [wdChargePct, setWdChargePct] = useState<string>('1');
  const [wdRemarks, setWdRemarks] = useState<string>('');

  // 4. Unit Redemption state
  const [redType, setRedType] = useState<'PARTIAL_FUND' | 'FULL_SURRENDER' | 'MATURITY'>('PARTIAL_FUND');
  const [redFundCode, setRedFundCode] = useState<string>('');
  const [redUnits, setRedUnits] = useState<string>('');
  const [redChargePct, setRedChargePct] = useState<string>('2');
  const [redRemarks, setRedRemarks] = useState<string>('');

  const ledgerPagination = usePagination(summary?.ledger || [], 10);

  const loadInitial = async () => {
    setLoading(true);
    setError(null);
    try {
      const [fList, pList] = await Promise.all([
        unitLinkedService.getFunds(),
        unitLinkedService.getPolicies()
      ]);
      setFunds(fList);
      setPolicies(pList);
      if (!selectedPolNo && pList.length > 0) {
        setSelectedPolNo(pList[0].POL_NO);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load Unit Linked master data');
    } finally {
      setLoading(false);
    }
  };

  const loadSummary = async (polNo: string) => {
    if (!polNo) return;
    setLoading(true);
    setError(null);
    try {
      const s = await unitLinkedService.getPolicySummary(polNo);
      setSummary(s);

      // Sync allocation & redirection maps
      const map: Record<string, number> = {};
      funds.forEach((f) => { map[f.FUND_CODE] = 0; });
      (s.allocations || []).forEach((a: any) => {
        map[a.FUND_CODE] = Number(a.ALLOC_PCT || 0);
      });
      setAllocMap(map);
      setRedirMap({ ...map });
      setAllocChargePct(String(s.policy?.PROD_ALLOC_CHARGE_PCT ?? 5));

      if (s.holdings && s.holdings.length > 0) {
        setWdFundCode(s.holdings[0].FUND_CODE);
        setRedFundCode(s.holdings[0].FUND_CODE);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load policy holdings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedPolNo && funds.length > 0) {
      loadSummary(selectedPolNo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPolNo, funds.length]);

  const allocTotal = Object.values(allocMap).reduce((s, v) => s + Number(v || 0), 0);
  const redirTotal = Object.values(redirMap).reduce((s, v) => s + Number(v || 0), 0);

  const handleAllocatePremium = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolNo) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const allocations = Object.entries(allocMap)
        .filter(([, pct]) => Number(pct) > 0)
        .map(([fundCode, allocPct]) => ({ fundCode, allocPct: Number(allocPct) }));
      const res = await unitLinkedService.allocatePremium(selectedPolNo, {
        allocations,
        premiumAmount: premAmount ? Number(premAmount) : 0,
        allocChargePct: Number(allocChargePct || 0),
        remarks: allocRemarks
      });
      setSuccessMsg(
        res.result?.txnRef
          ? `Premium allocated & units purchased (Ref: ${res.result.txnRef}).`
          : 'Policy premium fund allocation percentages saved.'
      );
      setAllocRemarks('');
      await loadSummary(selectedPolNo);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRedirectPremium = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolNo) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const allocations = Object.entries(redirMap)
        .filter(([, pct]) => Number(pct) > 0)
        .map(([fundCode, allocPct]) => ({ fundCode, allocPct: Number(allocPct) }));
      const res = await unitLinkedService.redirectPremium(selectedPolNo, {
        allocations,
        effectiveDate: redirEffDate,
        remarks: redirRemarks
      });
      setSuccessMsg(res.message || 'Future premium redirection saved.');
      setRedirRemarks('');
      await loadSummary(selectedPolNo);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolNo) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await unitLinkedService.processWithdrawal(selectedPolNo, {
        fundCode: wdFundCode,
        withdrawalAmount: Number(wdAmount || 0),
        withdrawalChargePct: Number(wdChargePct || 0),
        remarks: wdRemarks
      });
      setSuccessMsg(res.message || 'Partial withdrawal settled.');
      setWdAmount('');
      setWdRemarks('');
      await loadSummary(selectedPolNo);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRedemption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolNo) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await unitLinkedService.processRedemption(selectedPolNo, {
        redemptionType: redType,
        fundCode: redType === 'PARTIAL_FUND' ? redFundCode : undefined,
        unitsToRedeem: redType === 'PARTIAL_FUND' && redUnits ? Number(redUnits) : undefined,
        redemptionChargePct: Number(redChargePct || 0),
        remarks: redRemarks
      });
      setSuccessMsg(res.message || 'Unit redemption settled.');
      setRedUnits('');
      setRedRemarks('');
      await loadSummary(selectedPolNo);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const cur = getCurrencyCode();

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-600 text-white">
              <Layers className="w-5 h-5" />
            </div>
            Unit Linked Policy Operations (ULIP / VUL)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage Premium Fund Allocation, Future Premium Redirection, Partial Withdrawals, Unit Redemptions, and live NAV Unit Holdings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedPolNo}
            onChange={(e) => setSelectedPolNo(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 min-w-[300px]"
          >
            <option value="">-- Select Policy --</option>
            {policies.map((p) => (
              <option key={p.POL_NO} value={p.POL_NO}>
                {p.POL_NO} — {p.INSURED_NAME} ({p.POL_PROD_CODE} • {p.PROD_TYPE})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => selectedPolNo && loadSummary(selectedPolNo)}
            className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Portfolio Summary Bar */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-[11px] font-bold uppercase text-slate-400">Policy &amp; Product</span>
            <div className="text-sm font-black text-slate-900 mt-1">{summary.policy.POL_NO}</div>
            <div className="text-xs text-slate-600">{summary.policy.PROD_NAME} ({summary.policy.POL_PROD_CODE})</div>
          </div>
          <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-[11px] font-bold uppercase text-slate-400">Sum Assured</span>
            <div className="text-lg font-black font-mono text-slate-900 mt-1">
              {cur} {fmt(summary.policy.POL_SUM_ASSURED)}
            </div>
            <div className="text-xs text-slate-500">Assured: {summary.policy.INSURED_NAME}</div>
          </div>
          <div className="p-4 bg-indigo-50 rounded-2xl border border-indigo-200 shadow-xs">
            <span className="text-[11px] font-bold uppercase text-indigo-700">Total Allocated Fund / Paid Premium</span>
            <div className="text-lg font-black font-mono text-indigo-900 mt-1">
              {cur} {fmt(summary.totalAllocatedFund)}
            </div>
            <div className="text-xs text-indigo-700 font-mono">
              of {cur} {fmt(summary.totalPaidPremium)} Paid ({fmt(summary.allocationRatioPct, 1)}%)
              {typeof (summary as any).paidReceiptsCount === 'number' && (summary as any).paidReceiptsCount > 0
                ? ` • ${(summary as any).paidReceiptsCount} Receipt(s)`
                : ''}
            </div>
          </div>
          <div className="p-4 bg-teal-50 rounded-2xl border border-teal-200 shadow-xs">
            <span className="text-[11px] font-bold uppercase text-teal-700">Live Total Fund Value</span>
            <div className="text-xl font-black font-mono text-teal-900 mt-1">
              {cur} {fmt(summary.totalFundValue)}
            </div>
            <div className="text-xs text-teal-700">{summary.holdings.length} Active Fund Holding(s)</div>
          </div>
          <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-[11px] font-bold uppercase text-slate-400">Active Allocation Mix</span>
            <div className="text-xs font-semibold text-slate-700 mt-1 space-y-0.5">
              {summary.allocations.length > 0
                ? summary.allocations.map((a: any) => (
                    <div key={a.FUND_CODE} className="flex justify-between">
                      <span>{a.FUND_CODE}</span>
                      <span className="font-mono font-bold text-teal-700">{a.ALLOC_PCT}%</span>
                    </div>
                  ))
                : <span className="text-slate-400">Not configured yet</span>}
            </div>
          </div>
        </div>
      )}

      {/* Live Fund Holdings Table */}
      {summary && summary.holdings.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-3">
            Current Unit Holdings Portfolio (Live NAV Valuation)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 uppercase font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">Fund Code</th>
                  <th className="py-2 px-3">Fund Name</th>
                  <th className="py-2 px-3">Risk</th>
                  <th className="py-2 px-3 text-right">Units Held</th>
                  <th className="py-2 px-3 text-right">Avg NAV</th>
                  <th className="py-2 px-3 text-right">Current NAV</th>
                  <th className="py-2 px-3 text-right">Market Value ({cur})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {summary.holdings.map((h: any) => (
                  <tr key={h.FUND_CODE}>
                    <td className="py-2 px-3 font-bold text-teal-800">{h.FUND_CODE}</td>
                    <td className="py-2 px-3 font-sans text-slate-800">{h.FUND_NAME}</td>
                    <td className="py-2 px-3 font-sans text-slate-600">{h.RISK_PROFILE}</td>
                    <td className="py-2 px-3 text-right font-bold">{fmt(h.UNITS_HELD, 4)}</td>
                    <td className="py-2 px-3 text-right text-slate-600">{fmt(h.AVG_NAV, 4)}</td>
                    <td className="py-2 px-3 text-right text-slate-800">{fmt(h.CURRENT_NAV, 4)}</td>
                    <td className="py-2 px-3 text-right font-bold text-emerald-700">{fmt(h.MARKET_VALUE)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Operation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'allocation', label: '1. Fund Allocation (Premium)', icon: PieChart },
          { id: 'redirection', label: '2. Premium Redirection', icon: ArrowLeftRight },
          { id: 'withdrawal', label: '3. Partial Withdrawal', icon: Wallet },
          { id: 'redemption', label: '4. Unit Redemption', icon: TrendingDown },
          { id: 'ledger', label: `5. Unit Ledger (${summary?.ledger?.length || 0})`, icon: FileSpreadsheet }
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as TabKey)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                active
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: FUND ALLOCATION FOR PREMIUM */}
      {activeTab === 'allocation' && (
        <form onSubmit={handleAllocatePremium} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">1. Fund Allocation for Premium</h2>
              <p className="text-xs text-slate-500">
                Define investment fund allocation percentages (must total 100%) and optionally allocate a premium payment into live NAV units now.
              </p>
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-black ${Math.abs(allocTotal - 100) < 0.01 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
              Total Allocation: {allocTotal}%
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Premium Amount to Invest ({cur})</label>
              <input
                type="number"
                min="0"
                step="100"
                value={premAmount}
                onChange={(e) => setPremAmount(e.target.value)}
                placeholder="0 = save percentages only"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Allocation Charge (%)</label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.25"
                value={allocChargePct}
                onChange={(e) => setAllocChargePct(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Remarks</label>
              <input
                type="text"
                value={allocRemarks}
                onChange={(e) => setAllocRemarks(e.target.value)}
                placeholder="e.g. Initial / Renewal Premium Allocation"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase font-bold">
                <tr>
                  <th className="py-2.5 px-3">Fund Code</th>
                  <th className="py-2.5 px-3">Fund Name</th>
                  <th className="py-2.5 px-3">Risk Profile</th>
                  <th className="py-2.5 px-3 text-right">Current NAV</th>
                  <th className="py-2.5 px-3 text-right">Allocation %</th>
                  <th className="py-2.5 px-3 text-right">Est. Units Bought</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {funds.map((f) => {
                  const pct = Number(allocMap[f.FUND_CODE] || 0);
                  const netPrem = Number(premAmount || 0) * (1 - Number(allocChargePct || 0) / 100);
                  const estUnits = f.NAV_PRICE > 0 ? (netPrem * (pct / 100)) / f.NAV_PRICE : 0;
                  return (
                    <tr key={f.FUND_CODE}>
                      <td className="py-2.5 px-3 font-mono font-bold text-teal-800">{f.FUND_CODE}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">{f.FUND_NAME}</td>
                      <td className="py-2.5 px-3 text-slate-600">{f.RISK_PROFILE}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{fmt(f.NAV_PRICE, 4)}</td>
                      <td className="py-2.5 px-3 text-right">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          value={pct}
                          onChange={(e) => setAllocMap({ ...allocMap, [f.FUND_CODE]: Number(e.target.value || 0) })}
                          className="w-24 px-2 py-1 border border-slate-300 rounded-lg text-right font-mono font-bold"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-700 font-bold">
                        {fmt(estUnits, 4)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || !selectedPolNo || Math.abs(allocTotal - 100) > 0.01}
              className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Processing...' : 'Save Allocation & Purchase Units'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: PREMIUM REDIRECTION */}
      {activeTab === 'redirection' && (
        <div className="space-y-6">
          <form onSubmit={handleRedirectPremium} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">2. Future Premium Redirection</h2>
                <p className="text-xs text-slate-500">
                  Redirect future incoming premiums into a new fund mix without altering existing accumulated unit holdings.
                </p>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-black ${Math.abs(redirTotal - 100) < 0.01 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                New Mix Total: {redirTotal}%
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Effective Date</label>
                <input
                  type="date"
                  value={redirEffDate}
                  onChange={(e) => setRedirEffDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Redirection Remarks</label>
                <input
                  type="text"
                  value={redirRemarks}
                  onChange={(e) => setRedirRemarks(e.target.value)}
                  placeholder="e.g. Shift future premiums toward conservative debt"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {funds.map((f) => (
                <div key={f.FUND_CODE} className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                  <div className="text-xs font-bold text-teal-800 font-mono">{f.FUND_CODE}</div>
                  <div className="text-[11px] text-slate-600 truncate">{f.FUND_NAME}</div>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={Number(redirMap[f.FUND_CODE] || 0)}
                    onChange={(e) => setRedirMap({ ...redirMap, [f.FUND_CODE]: Number(e.target.value || 0) })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono text-sm font-bold text-right"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || !selectedPolNo || Math.abs(redirTotal - 100) > 0.01}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Applying...' : 'Confirm Premium Redirection'}
              </button>
            </div>
          </form>

          {/* Redirection History */}
          {summary && summary.redirections.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <h3 className="text-xs font-black uppercase text-slate-700 mb-3">Premium Redirection History</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 uppercase font-bold">
                    <tr>
                      <th className="py-2 px-3">Ref No</th>
                      <th className="py-2 px-3">Effective Date</th>
                      <th className="py-2 px-3">New Allocation Mix</th>
                      <th className="py-2 px-3">Remarks</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.redirections.map((r: any) => (
                      <tr key={r.REDIR_ID}>
                        <td className="py-2 px-3 font-mono font-bold text-indigo-700">{r.REDIR_NO}</td>
                        <td className="py-2 px-3">{r.EFFECTIVE_DATE}</td>
                        <td className="py-2 px-3 font-mono text-[11px]">{r.NEW_ALLOC_JSON}</td>
                        <td className="py-2 px-3 text-slate-600">{r.REMARKS}</td>
                        <td className="py-2 px-3">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">{r.STATUS}</span>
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

      {/* TAB 3: PARTIAL WITHDRAWAL */}
      {activeTab === 'withdrawal' && (
        <div className="space-y-6">
          <form onSubmit={handleWithdrawal} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">3. Partial Withdrawal Process</h2>
              <p className="text-xs text-slate-500">
                Withdraw cash liquidity from an active fund holding at live NAV while keeping the Unit Linked policy active.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Source Fund Holding</label>
                <select
                  value={wdFundCode}
                  onChange={(e) => setWdFundCode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                >
                  <option value="">-- Select Fund --</option>
                  {(summary?.holdings || []).map((h: any) => (
                    <option key={h.FUND_CODE} value={h.FUND_CODE}>
                      {h.FUND_CODE} (Val: {cur} {fmt(h.MARKET_VALUE)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Withdrawal Amount ({cur})</label>
                <input
                  type="number"
                  min="1"
                  step="100"
                  value={wdAmount}
                  onChange={(e) => setWdAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Withdrawal Charge (%)</label>
                <input
                  type="number"
                  min="0"
                  max="20"
                  step="0.25"
                  value={wdChargePct}
                  onChange={(e) => setWdChargePct(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={wdRemarks}
                  onChange={(e) => setWdRemarks(e.target.value)}
                  placeholder="e.g. Partial liquidity withdrawal"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || !selectedPolNo || !wdFundCode || !wdAmount}
                className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Processing...' : 'Process Partial Withdrawal'}
              </button>
            </div>
          </form>

          {summary && summary.withdrawals.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <h3 className="text-xs font-black uppercase text-slate-700 mb-3">Partial Withdrawal Register</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 uppercase font-bold">
                    <tr>
                      <th className="py-2 px-3">Withdrawal No</th>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Fund</th>
                      <th className="py-2 px-3 text-right">Units Redeemed</th>
                      <th className="py-2 px-3 text-right">Gross ({cur})</th>
                      <th className="py-2 px-3 text-right">Charge ({cur})</th>
                      <th className="py-2 px-3 text-right">Net Payable ({cur})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {summary.withdrawals.map((w: any) => (
                      <tr key={w.WITHDRAWAL_ID}>
                        <td className="py-2 px-3 font-bold text-amber-800">{w.WITHDRAWAL_NO}</td>
                        <td className="py-2 px-3">{w.REQUEST_DATE}</td>
                        <td className="py-2 px-3 font-bold">{w.FUND_CODE}</td>
                        <td className="py-2 px-3 text-right">{fmt(w.UNITS_REDEEMED, 4)}</td>
                        <td className="py-2 px-3 text-right">{fmt(w.WITHDRAWAL_AMOUNT)}</td>
                        <td className="py-2 px-3 text-right text-rose-600">{fmt(w.WITHDRAWAL_CHARGE_AMT)}</td>
                        <td className="py-2 px-3 text-right font-bold text-emerald-700">{fmt(w.NET_PAYABLE_AMOUNT)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: UNIT REDEMPTION */}
      {activeTab === 'redemption' && (
        <div className="space-y-6">
          <form onSubmit={handleRedemption} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">4. Unit Redemption Process</h2>
              <p className="text-xs text-slate-500">
                Redeem specific fund units (Partial Fund Redemption) or liquidate all policy units (Full Surrender / Maturity Redemption).
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Redemption Type</label>
                <select
                  value={redType}
                  onChange={(e) => setRedType(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                >
                  <option value="PARTIAL_FUND">Partial Fund Unit Redemption</option>
                  <option value="FULL_SURRENDER">Full Surrender Redemption (All Funds)</option>
                  <option value="MATURITY">Maturity Unit Redemption (All Funds)</option>
                </select>
              </div>
              {redType === 'PARTIAL_FUND' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Fund to Redeem</label>
                    <select
                      value={redFundCode}
                      onChange={(e) => setRedFundCode(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                    >
                      <option value="">-- Select Fund --</option>
                      {(summary?.holdings || []).map((h: any) => (
                        <option key={h.FUND_CODE} value={h.FUND_CODE}>
                          {h.FUND_CODE} ({fmt(h.UNITS_HELD, 4)} units)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Units to Redeem (blank = All)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={redUnits}
                      onChange={(e) => setRedUnits(e.target.value)}
                      placeholder="All units in fund"
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Redemption Charge (%)</label>
                <input
                  type="number"
                  min="0"
                  max="25"
                  step="0.25"
                  value={redChargePct}
                  onChange={(e) => setRedChargePct(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Remarks</label>
                <input
                  type="text"
                  value={redRemarks}
                  onChange={(e) => setRedRemarks(e.target.value)}
                  placeholder="e.g. Fund unit redemption instruction"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || !selectedPolNo || (redType === 'PARTIAL_FUND' && !redFundCode)}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Redeeming...' : 'Execute Unit Redemption'}
              </button>
            </div>
          </form>

          {summary && summary.redemptions.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <h3 className="text-xs font-black uppercase text-slate-700 mb-3">Unit Redemption Register</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 uppercase font-bold">
                    <tr>
                      <th className="py-2 px-3">Redemption No</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3">Fund</th>
                      <th className="py-2 px-3 text-right">Units</th>
                      <th className="py-2 px-3 text-right">Gross ({cur})</th>
                      <th className="py-2 px-3 text-right">Charge ({cur})</th>
                      <th className="py-2 px-3 text-right">Net Payout ({cur})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {summary.redemptions.map((r: any) => (
                      <tr key={r.REDEMPTION_ID}>
                        <td className="py-2 px-3 font-bold text-rose-700">{r.REDEMPTION_NO}</td>
                        <td className="py-2 px-3 font-sans">{r.REDEMPTION_TYPE}</td>
                        <td className="py-2 px-3 font-bold">{r.FUND_CODE}</td>
                        <td className="py-2 px-3 text-right">{fmt(r.UNITS_REDEEMED, 4)}</td>
                        <td className="py-2 px-3 text-right">{fmt(r.GROSS_AMOUNT)}</td>
                        <td className="py-2 px-3 text-right text-rose-600">{fmt(r.REDEMPTION_CHARGE_AMT)}</td>
                        <td className="py-2 px-3 text-right font-bold text-emerald-700">{fmt(r.NET_PAYOUT_AMOUNT)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: UNIT LEDGER */}
      {activeTab === 'ledger' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-700">
            Unit Movement Ledger ({summary?.ledger?.length || 0} Entries)
          </h2>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 uppercase font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Ref No</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Fund</th>
                  <th className="py-2.5 px-3 text-right">Units Delta</th>
                  <th className="py-2.5 px-3 text-right">NAV</th>
                  <th className="py-2.5 px-3 text-right">Amount ({cur})</th>
                  <th className="py-2.5 px-3">Narration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledgerPagination.pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">No unit movements recorded yet.</td>
                  </tr>
                ) : (
                  ledgerPagination.pageItems.map((l: any) => (
                    <tr key={l.LEDGER_ID}>
                      <td className="py-2 px-3 font-mono text-slate-500">{l.CREATED_ON}</td>
                      <td className="py-2 px-3 font-mono font-bold text-slate-800">{l.TXN_REF_NO}</td>
                      <td className="py-2 px-3 font-bold text-teal-800">{l.TXN_TYPE}</td>
                      <td className="py-2 px-3 font-mono">{l.FUND_CODE}</td>
                      <td className={`py-2 px-3 text-right font-mono font-bold ${Number(l.UNITS_DELTA) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {Number(l.UNITS_DELTA) >= 0 ? '+' : ''}{fmt(l.UNITS_DELTA, 4)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">{fmt(l.NAV_PRICE, 4)}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold">{fmt(l.AMOUNT)}</td>
                      <td className="py-2 px-3 text-slate-600">{l.NARRATION}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <TablePagination
              page={ledgerPagination.page}
              totalPages={ledgerPagination.totalPages}
              totalItems={ledgerPagination.totalItems}
              onPageChange={ledgerPagination.setPage}
              itemLabel="unit movements"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default UnitLinkedOperationsPage;
