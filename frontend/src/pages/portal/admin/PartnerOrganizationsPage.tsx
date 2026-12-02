import React, { useEffect, useState } from 'react';
import { Building2, RefreshCw, CheckCircle2, XCircle, ShieldAlert, Search, ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { portalService } from '../../../services/portalService';

export const PartnerOrganizationsPage: React.FC = () => {
  const navigate = useNavigate();
  const [orgs, setOrgs] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const loadOrgs = async () => {
    setLoading(true);
    try {
      const list = await portalService.adminGetOrganizations(statusFilter, 'ALL', search);
      setOrgs(list);
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to load organizations' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrgs();
  }, [statusFilter]);

  const handleDecision = async (orgId: number, decision: 'APPROVED' | 'REJECTED' | 'SUSPENDED') => {
    setActionLoading(orgId);
    setFeedback(null);
    try {
      const res = await portalService.adminDecideOrganization(orgId, decision, `${decision} via Internal Admin Portal`);
      setFeedback({ type: 'success', msg: res.message });
      await loadOrgs();
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to update organization' });
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
            <Building2 className="w-7 h-7 text-indigo-600" />
            B2B Partner Organizations &amp; Onboarding Governance
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Review, approve, reject, or suspend B2B distribution partners (Brokers, Agents, Bancassurance, Corporate Policyholders, TPAs)
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/portal')}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 rounded-lg text-xs font-bold"
        >
          <ExternalLink className="w-4 h-4" />
          <span>Open 3-Channel Portal Gateway</span>
        </button>
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-xl border text-xs font-semibold ${
          feedback.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800'
        }`}>
          {feedback.msg}
        </div>
      )}

      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search Org Code, Name, Email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && loadOrgs()}
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-xs"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {['ALL', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SUSPENDED'].map(st => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                statusFilter === st ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {st.replace(/_/g, ' ')}
            </button>
          ))}
          <button type="button" onClick={loadOrgs} className="p-2 border border-gray-200 rounded-lg hover:bg-gray-50">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-gray-50 text-gray-700 uppercase font-semibold border-b border-gray-200">
              <tr>
                <th className="py-3 px-4">Org Code &amp; Name</th>
                <th className="py-3 px-4">Partner Type</th>
                <th className="py-3 px-4">License &amp; Region</th>
                <th className="py-3 px-4">Primary Contact</th>
                <th className="py-3 px-4 text-center">Network</th>
                <th className="py-3 px-4 text-center">Approval Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {orgs.map(o => (
                <tr key={o.ORG_ID} className="hover:bg-indigo-50/20">
                  <td className="py-3 px-4">
                    <div className="font-mono font-bold text-indigo-700">{o.ORG_CODE}</div>
                    <div className="font-semibold text-gray-900">{o.ORG_NAME}</div>
                  </td>
                  <td className="py-3 px-4 font-semibold text-gray-800">{o.PARTNER_TYPE}</td>
                  <td className="py-3 px-4">
                    <div className="font-mono text-gray-700">{o.LICENSE_NO || '-'}</div>
                    <div className="text-[10px] text-gray-500">{o.COUNTRY_CODE} &bull; {o.CURRENCY_CODE}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-gray-900">{o.CONTACT_NAME || '-'}</div>
                    <div className="text-[11px] text-gray-500">{o.CONTACT_EMAIL}</div>
                  </td>
                  <td className="py-3 px-4 text-center font-mono text-gray-700">
                    {o.BRANCH_COUNT || 0} Br / {o.USER_COUNT || 0} Usr / {o.POLICY_COUNT || 0} Pol
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                      o.APPROVAL_STATUS === 'APPROVED'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : o.APPROVAL_STATUS === 'PENDING_APPROVAL'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-red-50 text-red-800 border-red-200'
                    }`}>
                      {o.APPROVAL_STATUS.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {o.APPROVAL_STATUS !== 'APPROVED' && (
                        <button
                          type="button"
                          disabled={actionLoading === o.ORG_ID}
                          onClick={() => handleDecision(o.ORG_ID, 'APPROVED')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                      )}
                      {o.APPROVAL_STATUS === 'PENDING_APPROVAL' && (
                        <button
                          type="button"
                          disabled={actionLoading === o.ORG_ID}
                          onClick={() => handleDecision(o.ORG_ID, 'REJECTED')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[11px] font-bold"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      )}
                      {o.APPROVAL_STATUS === 'APPROVED' && (
                        <button
                          type="button"
                          disabled={actionLoading === o.ORG_ID}
                          onClick={() => handleDecision(o.ORG_ID, 'SUSPENDED')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded text-[11px] font-bold"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>Suspend</span>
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
    </div>
  );
};

export default PartnerOrganizationsPage;
