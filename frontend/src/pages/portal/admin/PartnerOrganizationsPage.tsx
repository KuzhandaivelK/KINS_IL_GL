import React, { useEffect, useState } from 'react';
import { getCurrencyCode } from '../../../utils/currency';
import {
  Building2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  ShieldAlert,
  Search,
  ExternalLink,
  Sliders,
  Inbox,
  X,
  Save,
  CheckCheck
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { portalService } from '../../../services/portalService';

type AdminTab = 'organizations' | 'service_requests';

interface OrgProductRow {
  PROD_CODE: string;
  PROD_NAME: string;
  CAN_QUOTE_YN: string;
  CAN_ISSUE_YN: string;
  MAX_SA_LIMIT: number;
  ASSIGNED_YN: string;
}

export const PartnerOrganizationsPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AdminTab>('organizations');

  // Organizations state
  const [orgs, setOrgs] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Product Access Modal state
  const [prodModalOrg, setProdModalOrg] = useState<any | null>(null);
  const [orgProducts, setOrgProducts] = useState<OrgProductRow[]>([]);
  const [prodLoading, setProdLoading] = useState(false);
  const [prodSaving, setProdSaving] = useState(false);

  // Portal Service Requests Queue state
  const [srList, setSrList] = useState<any[]>([]);
  const [srStatusFilter, setSrStatusFilter] = useState('ALL');
  const [srLoading, setSrLoading] = useState(false);
  const [srActionNo, setSrActionNo] = useState<string | null>(null);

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

  const loadServiceRequests = async () => {
    setSrLoading(true);
    try {
      const list = await portalService.adminGetServiceRequests(srStatusFilter);
      setSrList(list);
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to load portal service requests' });
    } finally {
      setSrLoading(false);
    }
  };

  useEffect(() => {
    loadOrgs();
  }, [statusFilter]);

  useEffect(() => {
    loadServiceRequests();
  }, [srStatusFilter]);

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

  const handleOpenProductsModal = async (org: any) => {
    setProdModalOrg(org);
    setProdLoading(true);
    setFeedback(null);
    try {
      const rows = await portalService.adminGetOrgProducts(org.ORG_ID);
      setOrgProducts(
        rows.map((r: any) => ({
          PROD_CODE: r.PROD_CODE,
          PROD_NAME: r.PROD_NAME,
          CAN_QUOTE_YN: r.ASSIGNED_YN === 'Y' ? r.CAN_QUOTE_YN : 'N',
          CAN_ISSUE_YN: r.ASSIGNED_YN === 'Y' ? r.CAN_ISSUE_YN : 'N',
          MAX_SA_LIMIT: Number(r.MAX_SA_LIMIT || 5000000),
          ASSIGNED_YN: r.ASSIGNED_YN
        }))
      );
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to load organization product access' });
      setProdModalOrg(null);
    } finally {
      setProdLoading(false);
    }
  };

  const handleSaveOrgProducts = async () => {
    if (!prodModalOrg) return;
    setProdSaving(true);
    setFeedback(null);
    try {
      const payload = orgProducts.map(p => ({
        prodCode: p.PROD_CODE,
        canQuote: p.CAN_QUOTE_YN === 'Y',
        canIssue: p.CAN_ISSUE_YN === 'Y',
        maxSaLimit: Number(p.MAX_SA_LIMIT || 5000000)
      }));
      const res = await portalService.adminSaveOrgProducts(prodModalOrg.ORG_ID, payload);
      setFeedback({ type: 'success', msg: res.message || `Updated product permissions for ${prodModalOrg.ORG_NAME}` });
      setProdModalOrg(null);
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to save product permissions' });
    } finally {
      setProdSaving(false);
    }
  };

  const handleDecideSR = async (srNo: string, decision: 'APPROVED' | 'COMPLETED' | 'REJECTED') => {
    setSrActionNo(srNo);
    setFeedback(null);
    try {
      const res = await portalService.adminDecideServiceRequest(srNo, decision, `${decision} via Internal Admin Governance`);
      setFeedback({ type: 'success', msg: res.message || `Service request ${srNo} marked as ${decision}` });
      await loadServiceRequests();
    } catch (err: any) {
      setFeedback({ type: 'error', msg: err.message || 'Failed to decide service request' });
    } finally {
      setSrActionNo(null);
    }
  };

  const pendingSrCount = srList.filter(s => s.STATUS === 'SUBMITTED' || s.STATUS === 'PENDING').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
            <Building2 className="w-7 h-7 text-indigo-600" />
            B2B &amp; B2C Portal Governance Console
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Approve B2B partners, configure per-organization product limits, and adjudicate B2C/B2B portal service requests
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

      {/* Top Tab Switcher */}
      <div className="flex items-center gap-2 border-b border-gray-200 pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('organizations')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-bold border-b-2 transition-colors ${
            activeTab === 'organizations'
              ? 'border-indigo-600 text-indigo-700 bg-indigo-50/60'
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Partner Organizations &amp; Product Access ({orgs.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('service_requests')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-bold border-b-2 transition-colors ${
            activeTab === 'service_requests'
              ? 'border-indigo-600 text-indigo-700 bg-indigo-50/60'
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          <Inbox className="w-4 h-4" />
          <span>Portal Service Requests Queue</span>
          {pendingSrCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800">
              {pendingSrCount} Pending
            </span>
          )}
        </button>
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-xl border text-xs font-semibold ${
          feedback.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800'
        }`}>
          {feedback.msg}
        </div>
      )}

      {/* TAB 1: PARTNER ORGANIZATIONS */}
      {activeTab === 'organizations' && (
        <>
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

            <div className="flex items-center gap-1.5 flex-wrap">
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
                        <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                          <button
                            type="button"
                            onClick={() => handleOpenProductsModal(o)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 rounded text-[11px] font-bold"
                            title="Configure Product Access & Max SA Limits"
                          >
                            <Sliders className="w-3.5 h-3.5" />
                            <span>Products</span>
                          </button>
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
        </>
      )}

      {/* TAB 2: PORTAL SERVICE REQUESTS APPROVAL QUEUE */}
      {activeTab === 'service_requests' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-semibold text-gray-700">
              All Customer (B2C) &amp; Partner (B2B) Service &amp; Endorsement Requests
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {['ALL', 'SUBMITTED', 'APPROVED', 'COMPLETED', 'REJECTED'].map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSrStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                    srStatusFilter === st ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {st}
                </button>
              ))}
              <button type="button" onClick={loadServiceRequests} className="p-2 border border-gray-200 rounded-lg hover:bg-gray-50">
                <RefreshCw className={`w-4 h-4 ${srLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 text-gray-700 uppercase font-semibold border-b border-gray-200">
                  <tr>
                    <th className="py-3 px-4">SR No &amp; Channel</th>
                    <th className="py-3 px-4">Requester</th>
                    <th className="py-3 px-4">Policy No</th>
                    <th className="py-3 px-4">Request Type &amp; Summary</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Governance Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {srList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-gray-400">
                        No portal service requests found for this status filter.
                      </td>
                    </tr>
                  ) : (
                    srList.map(sr => (
                      <tr key={sr.SR_NO} className="hover:bg-indigo-50/20">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-indigo-700">{sr.SR_NO}</div>
                          <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            sr.PORTAL_TYPE === 'B2B' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
                          }`}>
                            {sr.PORTAL_TYPE}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-gray-900">{sr.ORG_NAME || sr.CUSTOMER_NAME || sr.CREATED_BY}</div>
                          <div className="text-[10px] font-mono text-gray-500">{sr.CREATED_AT}</div>
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-gray-800">{sr.POL_NO}</td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-gray-900">{sr.SR_TYPE}</div>
                          <div className="text-gray-600 mt-0.5">{sr.REQUEST_SUMMARY}</div>
                          {sr.REVIEW_REMARKS && (
                            <div className="text-[10px] text-gray-400 mt-0.5">Note: {sr.REVIEW_REMARKS}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            sr.STATUS === 'COMPLETED' || sr.STATUS === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : sr.STATUS === 'REJECTED'
                              ? 'bg-red-50 text-red-800 border-red-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}>
                            {sr.STATUS}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                            {sr.STATUS !== 'APPROVED' && sr.STATUS !== 'COMPLETED' && (
                              <button
                                type="button"
                                disabled={srActionNo === sr.SR_NO}
                                onClick={() => handleDecideSR(sr.SR_NO, 'APPROVED')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-bold"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                            )}
                            {sr.STATUS !== 'COMPLETED' && (
                              <button
                                type="button"
                                disabled={srActionNo === sr.SR_NO}
                                onClick={() => handleDecideSR(sr.SR_NO, 'COMPLETED')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold"
                              >
                                <CheckCheck className="w-3.5 h-3.5" />
                                <span>Complete</span>
                              </button>
                            )}
                            {sr.STATUS !== 'REJECTED' && sr.STATUS !== 'COMPLETED' && (
                              <button
                                type="button"
                                disabled={srActionNo === sr.SR_NO}
                                onClick={() => handleDecideSR(sr.SR_NO, 'REJECTED')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[11px] font-bold"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PRODUCT ACCESS CONFIGURATION MODAL */}
      {prodModalOrg && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden border border-gray-200">
            <div className="bg-indigo-950 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-indigo-300 font-bold">Product Access &amp; Underwriting Limits</div>
                <h3 className="text-sm font-bold">{prodModalOrg.ORG_NAME} ({prodModalOrg.ORG_CODE})</h3>
              </div>
              <button type="button" onClick={() => setProdModalOrg(null)} className="p-1 text-indigo-200 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {prodLoading ? (
                <div className="py-10 text-center text-xs text-gray-500">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                  Loading product permissions...
                </div>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 text-gray-600 uppercase font-semibold border-b border-gray-200">
                    <tr>
                      <th className="py-2.5 px-3">Product Code &amp; Name</th>
                      <th className="py-2.5 px-3 text-center">Can Quote</th>
                      <th className="py-2.5 px-3 text-center">Can Submit / Issue</th>
                      <th className="py-2.5 px-3 text-right">Max Sum Assured ({getCurrencyCode()})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {orgProducts.map((p, idx) => (
                      <tr key={p.PROD_CODE} className="hover:bg-indigo-50/20">
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-bold text-indigo-700">{p.PROD_CODE}</div>
                          <div className="text-gray-800 font-medium">{p.PROD_NAME}</div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={p.CAN_QUOTE_YN === 'Y'}
                            onChange={e => {
                              const next = [...orgProducts];
                              next[idx] = { ...p, CAN_QUOTE_YN: e.target.checked ? 'Y' : 'N' };
                              setOrgProducts(next);
                            }}
                            className="w-4 h-4 accent-indigo-600"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={p.CAN_ISSUE_YN === 'Y'}
                            onChange={e => {
                              const next = [...orgProducts];
                              next[idx] = { ...p, CAN_ISSUE_YN: e.target.checked ? 'Y' : 'N' };
                              setOrgProducts(next);
                            }}
                            className="w-4 h-4 accent-emerald-600"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <input
                            type="number"
                            min={10000}
                            step={50000}
                            value={p.MAX_SA_LIMIT}
                            onChange={e => {
                              const next = [...orgProducts];
                              next[idx] = { ...p, MAX_SA_LIMIT: Number(e.target.value) };
                              setOrgProducts(next);
                            }}
                            className="w-36 px-2.5 py-1 border border-gray-300 rounded text-right font-mono"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setProdModalOrg(null)}
                className="px-4 py-2 bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 rounded-lg text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={prodSaving || prodLoading}
                onClick={handleSaveOrgProducts}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold"
              >
                {prodSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{prodSaving ? 'Saving...' : 'Save Product Permissions'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PartnerOrganizationsPage;
