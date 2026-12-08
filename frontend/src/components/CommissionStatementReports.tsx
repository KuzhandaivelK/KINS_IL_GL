import React, { useState } from 'react';
import { getCurrencyCode } from '../utils/currency';
import { ChevronDown, ChevronRight, Users, FileText, GitBranch } from 'lucide-react';

const fmt = (val: any, decimals = 2) =>
  Number(val || 0).toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/* ========================================================================= */
/* 1. SEPARATE REPORT: AGENT COMMISSION STATEMENT (PKG_AGENCY_COMMISSION)    */
/* ========================================================================= */
export const AgentCommissionStatementView: React.FC<{ data: any }> = ({ data }) => {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const summary = data?.summary || {};
  const agents = data?.agents || [];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Agents / Partners Paid</div>
          <div className="text-xl font-extrabold text-slate-900 mt-1">{summary.totalAgents || 0}</div>
          <div className="text-[11px] text-slate-400">{summary.totalEntries || 0} earning line(s)</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-emerald-700">Direct Commission</div>
          <div className="text-xl font-extrabold font-mono text-emerald-700 mt-1">{getCurrencyCode()} {fmt(summary.totalDirectCommission)}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-purple-700">Hierarchy Override</div>
          <div className="text-xl font-extrabold font-mono text-purple-700 mt-1">{getCurrencyCode()} {fmt(summary.totalOverrideCommission)}</div>
        </div>
        <div className="bg-indigo-950 text-white p-4 rounded-xl shadow-2xs lg:col-span-2">
          <div className="text-[11px] font-semibold text-indigo-300">Grand Total Agent Commission Statement</div>
          <div className="text-2xl font-extrabold font-mono text-cyan-300 mt-1">{getCurrencyCode()} {fmt(summary.grandTotalCommission)}</div>
          <div className="text-[11px] text-indigo-200">Source: Agency Commission Ledger</div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            Agent / Broker / Partner Commission Statement ({agents.length} Recipients) — Click any row for policy-level earnings
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 w-8"></th>
                <th className="py-2.5 px-3">Entity Code &amp; Name</th>
                <th className="py-2.5 px-3">Channel / Hierarchy Role</th>
                <th className="py-2.5 px-3">Hierarchy Path</th>
                <th className="py-2.5 px-3 text-center">Policies</th>
                <th className="py-2.5 px-3 text-right">Direct Comm</th>
                <th className="py-2.5 px-3 text-right">Override Comm</th>
                <th className="py-2.5 px-3 text-right">Total Payable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {agents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    No agent commission records found for the selected filters.
                  </td>
                </tr>
              ) : (
                agents.map((ag: any) => {
                  const isOpen = expandedId === ag.AGENCY_ID;
                  return (
                    <React.Fragment key={ag.AGENCY_ID}>
                      <tr
                        onClick={() => setExpandedId(isOpen ? null : ag.AGENCY_ID)}
                        className="cursor-pointer hover:bg-indigo-50/40 transition-colors"
                      >
                        <td className="py-3 px-3 text-slate-400">
                          {isOpen ? <ChevronDown className="w-4 h-4 text-indigo-600" /> : <ChevronRight className="w-4 h-4" />}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-mono font-bold text-indigo-700">{ag.AGENCY_CODE}</div>
                          <div className="font-semibold text-slate-900">{ag.AGENCY_NAME}</div>
                          <div className="text-[10px] text-slate-500">Branch: {ag.BRANCH_NAME} &bull; License: {ag.LICENSE_NO}</div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">{ag.CHANNEL_TYPE}</span>
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            T{ag.TIER_ORDER} — {String(ag.HIERARCHY_LEVEL || '').replace(/_/g, ' ')}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-slate-600">{ag.HIERARCHY_PATH}</td>
                        <td className="py-3 px-3 text-center font-mono font-bold">
                          {ag.POLICIES_COUNT}
                          <div className="text-[10px] font-normal text-slate-400">
                            {ag.DIRECT_POLICIES}D / {ag.OVERRIDE_POLICIES}O
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-emerald-700">{getCurrencyCode()} {fmt(ag.DIRECT_COMM_AMOUNT)}</td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-purple-700">{getCurrencyCode()} {fmt(ag.OVERRIDE_COMM_AMOUNT)}</td>
                        <td className="py-3 px-3 text-right font-mono font-extrabold text-slate-900">{getCurrencyCode()} {fmt(ag.TOTAL_COMM_AMOUNT)}</td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={8} className="bg-slate-50/90 px-6 py-3">
                            <div className="text-[11px] font-bold text-indigo-900 mb-2">
                              Detailed Policy Earnings for {ag.AGENCY_CODE} ({(ag.earnings || []).length} line(s))
                            </div>
                            <table className="w-full text-[11px] bg-white border border-slate-200 rounded-lg overflow-hidden">
                              <thead className="bg-slate-100 text-slate-600 uppercase">
                                <tr>
                                  <th className="py-1.5 px-2.5 text-left">Comm No / Date</th>
                                  <th className="py-1.5 px-2.5 text-left">Policy &amp; Life Assured</th>
                                  <th className="py-1.5 px-2.5 text-left">Writing Producer</th>
                                  <th className="py-1.5 px-2.5 text-center">Basis / Type</th>
                                  <th className="py-1.5 px-2.5 text-right">Base Prem</th>
                                  <th className="py-1.5 px-2.5 text-right">Rate %</th>
                                  <th className="py-1.5 px-2.5 text-right">Commission</th>
                                  <th className="py-1.5 px-2.5 text-center">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {(ag.earnings || []).map((e: any) => (
                                  <tr key={e.POL_COMM_DTL_ID}>
                                    <td className="py-1.5 px-2.5 font-mono">
                                      <span className="font-bold text-indigo-700">{e.COMM_NO}</span>
                                      <span className="block text-[10px] text-slate-400">{e.COMM_DATE}</span>
                                    </td>
                                    <td className="py-1.5 px-2.5">
                                      <span className="font-mono font-bold text-slate-800">{e.POL_NO}</span> — {e.INSURED_NAME}
                                      <span className="block text-[10px] text-slate-500">{e.PROD_NAME}</span>
                                    </td>
                                    <td className="py-1.5 px-2.5 text-slate-700">
                                      {e.WRITING_AGENT_CODE} — {e.WRITING_AGENT_NAME}
                                    </td>
                                    <td className="py-1.5 px-2.5 text-center">
                                      <span className="font-bold">{e.PREM_TYPE}</span>{' '}
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                          e.IS_OVERRIDE_YN === 'Y' ? 'bg-purple-100 text-purple-800' : 'bg-emerald-100 text-emerald-800'
                                        }`}
                                      >
                                        {e.IS_OVERRIDE_YN === 'Y' ? 'OVERRIDE' : 'DIRECT'}
                                      </span>
                                    </td>
                                    <td className="py-1.5 px-2.5 text-right font-mono">{getCurrencyCode()} {fmt(e.BASE_PREMIUM)}</td>
                                    <td className="py-1.5 px-2.5 text-right font-mono font-bold">{e.COMM_PCT}%</td>
                                    <td className="py-1.5 px-2.5 text-right font-mono font-bold text-emerald-700">{getCurrencyCode()} {fmt(e.COMM_AMOUNT)}</td>
                                    <td className="py-1.5 px-2.5 text-center font-bold">{e.COMM_STATUS}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ========================================================================= */
/* 2. SEPARATE REPORT: POLICY COMMISSION STATEMENT (PKG_AGENCY_COMMISSION)   */
/* ========================================================================= */
export const PolicyCommissionStatementView: React.FC<{ data: any }> = ({ data }) => {
  const [expandedCommId, setExpandedCommId] = useState<number | null>(null);
  const summary = data?.summary || {};
  const policies = data?.policies || [];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Commissioned Policies</div>
          <div className="text-xl font-extrabold text-slate-900 mt-1">{summary.uniquePolicies || 0}</div>
          <div className="text-[11px] text-slate-400">{summary.totalRecords || 0} statement entry(ies)</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Total Base Premium</div>
          <div className="text-xl font-extrabold font-mono text-slate-900 mt-1">{getCurrencyCode()} {fmt(summary.totalBasePremium)}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-emerald-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-emerald-700">Direct Commission</div>
          <div className="text-xl font-extrabold font-mono text-emerald-700 mt-1">{getCurrencyCode()} {fmt(summary.totalDirectCommission)}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-purple-700">Hierarchy Overrides</div>
          <div className="text-xl font-extrabold font-mono text-purple-700 mt-1">{getCurrencyCode()} {fmt(summary.totalOverrideCommission)}</div>
        </div>
        <div className="bg-indigo-950 text-white p-4 rounded-xl shadow-2xs">
          <div className="text-[11px] font-semibold text-indigo-300">Total Policy Commission</div>
          <div className="text-xl font-extrabold font-mono text-cyan-300 mt-1">{getCurrencyCode()} {fmt(summary.totalCommission)}</div>
          <div className="text-[11px] text-indigo-200">Avg Rate: {summary.avgCommissionPct || 0}%</div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            Policy-Wise Commission Statement ({policies.length} Record(s)) — Click any policy to view full hierarchy payout tiers
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 w-8"></th>
                <th className="py-2.5 px-3">Comm No / Date</th>
                <th className="py-2.5 px-3">Policy &amp; Insured</th>
                <th className="py-2.5 px-3">Writing Agent / Channel</th>
                <th className="py-2.5 px-3 text-center">Basis</th>
                <th className="py-2.5 px-3 text-right">Base Prem</th>
                <th className="py-2.5 px-3 text-right">Direct</th>
                <th className="py-2.5 px-3 text-right">Override</th>
                <th className="py-2.5 px-3 text-right">Total Comm</th>
                <th className="py-2.5 px-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {policies.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-400">
                    No policy commission records found for the selected filters.
                  </td>
                </tr>
              ) : (
                policies.map((p: any) => {
                  const isOpen = expandedCommId === p.POL_COMM_ID;
                  const tiers = p.hierarchyLines || [];
                  return (
                    <React.Fragment key={p.POL_COMM_ID}>
                      <tr
                        onClick={() => setExpandedCommId(isOpen ? null : p.POL_COMM_ID)}
                        className="cursor-pointer hover:bg-indigo-50/40 transition-colors"
                      >
                        <td className="py-3 px-3 text-slate-400">
                          {isOpen ? <ChevronDown className="w-4 h-4 text-indigo-600" /> : <ChevronRight className="w-4 h-4" />}
                        </td>
                        <td className="py-3 px-3 font-mono">
                          <div className="font-bold text-indigo-700">{p.COMM_NO}</div>
                          <div className="text-[10px] text-slate-400">{p.COMM_DATE}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-mono font-bold text-slate-900">{p.POL_NO}</div>
                          <div className="text-slate-700">{p.INSURED_NAME}</div>
                          <div className="text-[10px] text-slate-500">{p.PROD_NAME}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{p.AGENCY_CODE} — {p.AGENCY_NAME}</div>
                          <div className="text-[10px] text-indigo-700 font-bold">
                            {p.CHANNEL_TYPE} &bull; {tiers.length} hierarchy tier(s)
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-bold">{p.PREM_TYPE}</td>
                        <td className="py-3 px-3 text-right font-mono">{getCurrencyCode()} {fmt(p.BASE_PREMIUM)}</td>
                        <td className="py-3 px-3 text-right font-mono text-emerald-700">
                          {getCurrencyCode()} {fmt(p.DIRECT_COMM_AMOUNT)}
                          <div className="text-[10px]">({p.DIRECT_COMM_PCT}%)</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-purple-700">
                          {getCurrencyCode()} {fmt(p.OVERRIDE_COMM_AMOUNT)}
                          <div className="text-[10px]">({p.OVERRIDE_COMM_PCT}%)</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-extrabold text-slate-900">
                          {getCurrencyCode()} {fmt(p.TOTAL_COMM_AMOUNT)}
                          <div className="text-[10px] text-indigo-700">({p.TOTAL_COMM_PCT}%)</div>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              p.COMM_STATUS === 'PAID'
                                ? 'bg-emerald-100 text-emerald-800'
                                : p.COMM_STATUS === 'APPROVED'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {p.COMM_STATUS}
                          </span>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={10} className="bg-slate-50/90 px-6 py-3">
                            <div className="text-[11px] font-bold text-indigo-900 mb-2 flex items-center gap-1.5">
                              <GitBranch className="w-3.5 h-3.5 text-indigo-600" />
                              Policy Hierarchy Commission Split for {p.POL_NO} ({p.COMM_NO})
                            </div>
                            <table className="w-full text-[11px] bg-white border border-slate-200 rounded-lg overflow-hidden">
                              <thead className="bg-slate-100 text-slate-600 uppercase">
                                <tr>
                                  <th className="py-1.5 px-2.5 text-left">Tier</th>
                                  <th className="py-1.5 px-2.5 text-left">Entity Code &amp; Name</th>
                                  <th className="py-1.5 px-2.5 text-left">Hierarchy Role</th>
                                  <th className="py-1.5 px-2.5 text-center">Type</th>
                                  <th className="py-1.5 px-2.5 text-right">Base Prem</th>
                                  <th className="py-1.5 px-2.5 text-right">Rate %</th>
                                  <th className="py-1.5 px-2.5 text-right">Commission</th>
                                  <th className="py-1.5 px-2.5 text-center">Payout</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {tiers.map((t: any, i: number) => (
                                  <tr key={t.POL_COMM_DTL_ID || i}>
                                    <td className="py-1.5 px-2.5 font-mono font-bold text-indigo-700">T{t.TIER_ORDER}</td>
                                    <td className="py-1.5 px-2.5">
                                      <span className="font-mono font-bold">{t.AGENCY_CODE}</span> — {t.AGENCY_NAME}
                                    </td>
                                    <td className="py-1.5 px-2.5">{String(t.HIERARCHY_LEVEL || '').replace(/_/g, ' ')}</td>
                                    <td className="py-1.5 px-2.5 text-center">
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                          t.IS_OVERRIDE_YN === 'Y' ? 'bg-purple-100 text-purple-800' : 'bg-emerald-100 text-emerald-800'
                                        }`}
                                      >
                                        {t.IS_OVERRIDE_YN === 'Y' ? 'OVERRIDE' : 'DIRECT'}
                                      </span>
                                    </td>
                                    <td className="py-1.5 px-2.5 text-right font-mono">{getCurrencyCode()} {fmt(t.BASE_PREMIUM)}</td>
                                    <td className="py-1.5 px-2.5 text-right font-mono font-bold">{t.COMM_PCT}%</td>
                                    <td className="py-1.5 px-2.5 text-right font-mono font-bold text-emerald-700">{getCurrencyCode()} {fmt(t.COMM_AMOUNT)}</td>
                                    <td className="py-1.5 px-2.5 text-center font-bold">{t.PAYOUT_STATUS}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
