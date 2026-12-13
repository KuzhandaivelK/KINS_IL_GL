import React, { useEffect, useState } from 'react';
import { getCurrencyCode } from '../../../utils/currency';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  LayoutDashboard,
  FileText,
  Briefcase,
  Percent,
  GitBranch,
  Users,
  LogOut,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  DollarSign,
  ShieldAlert,
  TrendingUp,
  Plus,
  FilePlus2,
  Upload,
  HeartHandshake,
  Download,
  Calculator,
  FileSpreadsheet,
  Landmark
} from 'lucide-react';
import { portalService, portalSession } from '../../../services/portalService';
import { B2BQuoteProposalPanel, B2BGroupUploadPanel } from '../../../components/portal/B2BPhase2Panels';
import { PortalClaimsAndDocsPanel } from '../../../components/portal/B2CPhase2Panels';
import { PortalQuickQuotePanel } from '../../../components/portal/PortalQuickQuotePanel';
import { B2BPremiumStatementPanel } from '../../../components/portal/B2BPremiumStatementPanel';
import { PortalAnnuityPanel } from '../../../components/portal/PortalAnnuityPanel';
import { ChatbotWidget } from '../../../components/ChatbotWidget';

type B2BTab = 'dashboard' | 'quick_quote' | 'annuity' | 'quote_proposal' | 'group_upload' | 'policies' | 'premium_statement' | 'proposals' | 'claims_docs' | 'commissions' | 'branches' | 'users';

export const B2BDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<B2BTab>('dashboard');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Branch form
  const [brCode, setBrCode] = useState('');
  const [brName, setBrName] = useState('');
  const [brCity, setBrCity] = useState('');
  const [brMgr, setBrMgr] = useState('');

  // Staff User form
  const [uId, setUId] = useState('');
  const [uName, setUName] = useState('');
  const [uPass, setUPass] = useState('');
  const [uGroup, setUGroup] = useState('PRODUCER');
  const [uEmail, setUEmail] = useState('');

  // Endorsement Request form
  const [srPolNo, setSrPolNo] = useState('');
  const [srType, setSrType] = useState('ENDORSEMENT_SA_CHANGE');
  const [srSummary, setSrSummary] = useState('');
  const [stmtCustomer, setStmtCustomer] = useState('');
  const [stmtPolNo, setStmtPolNo] = useState('');

  const loadAll = async () => {
    if (!portalSession.getB2BToken()) {
      navigate('/b2b/login');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const dash = await portalService.getB2BDashboard();
      setData(dash);
      if (dash.policies?.length > 0 && !srPolNo) setSrPolNo(dash.policies[0].POL_NO);
    } catch (err: any) {
      if (/session|auth|token/i.test(err.message || '')) {
        portalSession.clearB2BToken();
        navigate('/b2b/login');
        return;
      }
      setError(err.message || 'Failed to load B2B Partner Dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await portalService.createB2BBranch({
        branchCode: brCode,
        branchName: brName,
        city: brCity,
        managerName: brMgr
      });
      setSuccess(res.message);
      setBrCode(''); setBrName(''); setBrCity(''); setBrMgr('');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to add branch');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await portalService.createB2BUser({
        userId: uId,
        userName: uName,
        password: uPass,
        userGroup: uGroup,
        email: uEmail
      });
      setSuccess(res.message);
      setUId(''); setUName(''); setUPass(''); setUEmail('');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to create partner user');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitEndorsementReq = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await portalService.createB2BServiceRequest({
        polNo: srPolNo,
        srType,
        requestSummary: srSummary
      });
      setSuccess(res.message);
      setSrSummary('');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to submit endorsement request');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExport = async (type: 'business' | 'commissions', format: 'xlsx' | 'csv') => {
    setError(null);
    try {
      await portalService.b2bExportReport(type, format);
      setSuccess(`Exported ${type === 'business' ? 'Business Portfolio' : 'Commission Reconciliation'} report ({getCurrencyCode()} {format.toUpperCase()}).`);
    } catch (err: any) {
      setError(err.message || 'Report export failed');
    }
  };

  const handleLogout = () => {
    portalSession.clearB2BToken();
    navigate('/b2b/login');
  };

  const navItems: Array<{ id: B2BTab; label: string; icon: any }> = [
    { id: 'dashboard', label: 'Partner Dashboard', icon: LayoutDashboard },
    { id: 'quick_quote', label: 'IL Quick Quote', icon: Calculator },
    { id: 'annuity', label: 'Annuity Plans', icon: Landmark },
    { id: 'quote_proposal', label: 'Quote & New Proposal', icon: FilePlus2 },
    { id: 'group_upload', label: 'Group Bulk Upload', icon: Upload },
    { id: 'policies', label: 'Policies & Endorsements', icon: Briefcase },
    { id: 'premium_statement', label: 'Premium Statement', icon: FileSpreadsheet },
    { id: 'proposals', label: 'Proposals Pipeline', icon: FileText },
    { id: 'claims_docs', label: 'Claims & Documents', icon: HeartHandshake },
    { id: 'commissions', label: 'Commission Statements', icon: Percent },
    { id: 'branches', label: 'Branch Management', icon: GitBranch },
    { id: 'users', label: 'Partner Staff & Users', icon: Users }
  ];

  const org = data?.organization;
  const kpis = data?.kpis || {};

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* B2B Sidebar */}
      <aside className="w-64 bg-indigo-950 text-white hidden md:flex flex-col justify-between shrink-0">
        <div>
          <div className="p-5 border-b border-white/10 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center">
              <Building2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-indigo-300">KINSURE LIFE</div>
              <div className="text-sm font-extrabold">B2B Partner Portal</div>
            </div>
          </div>
          <nav className="p-3 space-y-1">
            {navItems.map(item => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setActiveTab(item.id); setError(null); setSuccess(null); }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    active ? 'bg-indigo-600 text-white shadow-sm' : 'text-indigo-200 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-2">
          <a
            href="/docs/KINSURE_B2B_B2C_Portal_User_Manual.pdf"
            download="KINSURE_B2B_B2C_Portal_User_Manual.pdf"
            className="w-full py-2 px-3 rounded-lg bg-cyan-600/25 hover:bg-cyan-600/40 text-xs font-semibold text-cyan-200 flex items-center justify-center gap-2"
          >
            <Download className="w-3.5 h-3.5" />
            <span>User Manual (PDF)</span>
          </a>
          <button
            type="button"
            onClick={() => navigate('/portal')}
            className="w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-indigo-200"
          >
            Switch Portal Channel
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2 px-3 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-xs font-semibold text-red-200 flex items-center justify-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="bg-white border-b border-gray-200 px-6 py-3.5 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs text-gray-500">
              Organization-Isolated B2B Workspace &bull; Code: <strong className="font-mono text-indigo-700">{org?.ORG_CODE || '-'}</strong>
            </div>
            <h1 className="text-lg font-bold text-gray-900">
              {org?.ORG_NAME || 'Partner Organization'}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
              {org?.PARTNER_TYPE || 'PARTNER'} &bull; {org?.COUNTRY_CODE || 'OM'} ({org?.CURRENCY_CODE || getCurrencyCode()})
            </span>
            <button type="button" onClick={loadAll} className="p-2 border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </header>

        {/* Mobile Tab Bar */}
        <div className="md:hidden flex overflow-x-auto gap-1.5 bg-white border-b border-gray-200 px-4 py-2">
          {navItems.map(item => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${
                activeTab === item.id ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {/* TAB 1: PARTNER PERFORMANCE DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 rounded-xl border border-gray-200 shadow-xs">
                <div className="text-xs font-semibold text-gray-700">
                  Quick Business &amp; Reconciliation Reports (Live Export)
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => handleExport('business', 'xlsx')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Business Report (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('business', 'csv')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg font-bold"
                  >
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('commissions', 'xlsx')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Commission Recon (.xlsx)</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>Total Business Generated</span>
                    <TrendingUp className="w-4 h-4 text-indigo-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-gray-900 font-mono mt-1">
                    {getCurrencyCode()} {Number(kpis.totalBusinessGenerated || 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-gray-500">{kpis.totalPoliciesIssued || 0} Policies Issued ({kpis.inForcePolicies || 0} In-Force)</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>Total Premium Collected</span>
                    <DollarSign className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-emerald-700 font-mono mt-1">
                    {getCurrencyCode()} {Number(kpis.totalPremiumCollected || 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-gray-500">Renewal Book: {getCurrencyCode()} {Number(kpis.renewalBusiness || 0).toLocaleString()}/yr</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>Commission Payable</span>
                    <Percent className="w-4 h-4 text-purple-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-purple-700 font-mono mt-1">
                    {getCurrencyCode()} {Number(kpis.commissionPayable || 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-gray-500">Pending Proposals: {kpis.pendingProposals || 0} &bull; Approvals: {kpis.pendingApprovals || 0}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>Claims &amp; Network</span>
                    <ShieldAlert className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-gray-900 mt-1">{kpis.totalClaims || 0} Claims</div>
                  <div className="text-[11px] text-gray-500">{kpis.branchCount || 0} Branch(es) &bull; {kpis.userCount || 0} Staff User(s)</div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3">
                  <h2 className="text-sm font-bold text-gray-900">Recent Issued Policies (Org-Scoped)</h2>
                  <table className="w-full text-xs text-left">
                    <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
                      <tr>
                        <th className="py-2 px-2">Policy No</th>
                        <th className="py-2 px-2">Assured</th>
                        <th className="py-2 px-2 text-right">Sum Assured</th>
                        <th className="py-2 px-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {(data?.policies || []).slice(0, 6).map((p: any) => (
                        <tr key={p.POL_NO}>
                          <td className="py-2 px-2 font-mono font-bold text-indigo-700">{p.POL_NO}</td>
                          <td className="py-2 px-2">{p.PAS_NAME || '-'}</td>
                          <td className="py-2 px-2 text-right font-mono">{getCurrencyCode()} {Number(p.SUM_ASSURED || 0).toLocaleString()}</td>
                          <td className="py-2 px-2"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">{p.POL_STATUS}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3">
                  <h2 className="text-sm font-bold text-gray-900">Recent Commissions Earned</h2>
                  {(data?.commissions || []).length === 0 ? (
                    <p className="text-xs text-gray-400 py-6 text-center">No commission entries calculated for this organization yet.</p>
                  ) : (
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
                        <tr>
                          <th className="py-2 px-2">Comm No</th>
                          <th className="py-2 px-2">Policy</th>
                          <th className="py-2 px-2">Type</th>
                          <th className="py-2 px-2 text-right">Commission</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {data.commissions.slice(0, 6).map((c: any) => (
                          <tr key={c.COMM_NO}>
                            <td className="py-2 px-2 font-mono font-bold text-purple-700">{c.COMM_NO}</td>
                            <td className="py-2 px-2 font-mono">{c.POL_NO}</td>
                            <td className="py-2 px-2">{c.PREM_TYPE}</td>
                            <td className="py-2 px-2 text-right font-mono font-bold text-emerald-700">{getCurrencyCode()} {Number(c.TOTAL_COMM_AMOUNT || 0).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 1A: INDIVIDUAL LIFE (IL) QUICK QUOTE */}
          {activeTab === 'quick_quote' && (
            <PortalQuickQuotePanel
              channel="B2B"
              onSuccess={setSuccess}
              onError={setError}
              onProceedToProposal={() => setActiveTab('quote_proposal')}
            />
          )}

          {/* TAB 1A2: ANNUITY PLANS */}
          {activeTab === 'annuity' && (
            <PortalAnnuityPanel
              channel="B2B"
              onSuccess={setSuccess}
              onError={setError}
            />
          )}

          {/* TAB 1B: AUTHORIZED QUOTE & INDIVIDUAL PROPOSAL SUBMISSION */}
          {activeTab === 'quote_proposal' && (
            <B2BQuoteProposalPanel
              onSuccess={setSuccess}
              onError={setError}
              onRefresh={loadAll}
            />
          )}

          {/* TAB 1C: GROUP LIFE BULK EMPLOYEE CENSUS UPLOAD & EOI */}
          {activeTab === 'group_upload' && (
            <B2BGroupUploadPanel
              defaultCorpName={org?.ORG_NAME || ''}
              onSuccess={setSuccess}
              onError={setError}
            />
          )}

          {/* TAB 2: POLICIES & ENDORSEMENT REQUESTS */}
          {activeTab === 'policies' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-gray-100 font-bold text-sm">Organization Policies ({(data?.policies || []).length})</div>
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Policy No</th>
                      <th className="py-2.5 px-3">Assured</th>
                      <th className="py-2.5 px-3">Product</th>
                      <th className="py-2.5 px-3 text-right">Sum Assured</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Statement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {(data?.policies || []).map((p: any) => (
                      <tr key={p.POL_NO} className="hover:bg-indigo-50/20">
                        <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">{p.POL_NO}</td>
                        <td className="py-2.5 px-3">{p.PAS_NAME}</td>
                        <td className="py-2.5 px-3">{p.PROD_NAME}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{getCurrencyCode()} {Number(p.SUM_ASSURED || 0).toLocaleString()}</td>
                        <td className="py-2.5 px-3"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">{p.POL_STATUS}</span></td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setStmtCustomer(p.PAS_NAME || '');
                              setStmtPolNo(p.POL_NO || '');
                              setActiveTab('premium_statement');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-bold"
                          >
                            <FileSpreadsheet className="w-3 h-3" />
                            <span>Statement</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <form onSubmit={handleSubmitEndorsementReq} className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3 text-xs">
                <h3 className="text-sm font-bold text-gray-900">Submit Endorsement Request</h3>
                <input type="text" required value={srPolNo} onChange={e => setSrPolNo(e.target.value)} placeholder="Policy Number *" className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
                <select value={srType} onChange={e => setSrType(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
                  <option value="ENDORSEMENT_SA_CHANGE">Sum Assured Alteration</option>
                  <option value="ENDORSEMENT_FREQ_CHANGE">Payment Frequency Change</option>
                  <option value="ENDORSEMENT_NOMINEE">Nominee / Beneficiary Update</option>
                  <option value="ENDORSEMENT_CONTACT">Address / Contact Change</option>
                </select>
                <textarea rows={3} required value={srSummary} onChange={e => setSrSummary(e.target.value)} placeholder="Alteration details..." className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                <button type="submit" disabled={submitting} className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold">
                  {submitting ? 'Submitting...' : 'Submit Partner Request'}
                </button>
              </form>
            </div>
          )}

          {/* TAB 2B: POLICY PREMIUM STATEMENT (BY CUSTOMER) */}
          {activeTab === 'premium_statement' && (
            <B2BPremiumStatementPanel
              orgName={org?.ORG_NAME}
              initialCustomer={stmtCustomer}
              initialPolNo={stmtPolNo}
              onError={setError}
            />
          )}

          {/* TAB 3: PROPOSALS */}
          {activeTab === 'proposals' && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-gray-100 font-bold text-sm">Organization Proposals Pipeline ({(data?.proposals || []).length})</div>
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
                  <tr>
                    <th className="py-2.5 px-4">Proposal No</th>
                    <th className="py-2.5 px-4">Assured</th>
                    <th className="py-2.5 px-4">Product</th>
                    <th className="py-2.5 px-4 text-right">Sum Assured</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(data?.proposals || []).map((pr: any) => (
                    <tr key={pr.PROP_NO}>
                      <td className="py-2.5 px-4 font-mono font-bold text-indigo-700">{pr.PROP_NO}</td>
                      <td className="py-2.5 px-4">{pr.PAS_NAME || '-'}</td>
                      <td className="py-2.5 px-4">{pr.PROD_NAME}</td>
                      <td className="py-2.5 px-4 text-right font-mono">{getCurrencyCode()} {Number(pr.SUM_ASSURED || 0).toLocaleString()}</td>
                      <td className="py-2.5 px-4"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">{pr.PROP_STATUS}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 3B: PARTNER CLAIMS INTIMATION & DOCUMENT VAULT */}
          {activeTab === 'claims_docs' && (
            <PortalClaimsAndDocsPanel
              portal="B2B"
              policies={data?.policies || []}
              claims={data?.claims || []}
              defaultIntimant={org?.CONTACT_NAME || org?.ORG_NAME || ''}
              onSuccess={setSuccess}
              onError={setError}
              onRefresh={loadAll}
            />
          )}

          {/* TAB 4: COMMISSIONS */}
          {activeTab === 'commissions' && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-sm">Commission Statement Ledger ({(data?.commissions || []).length})</span>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => handleExport('commissions', 'xlsx')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('commissions', 'csv')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg font-bold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>
              <table className="w-full text-xs text-left">
                <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
                  <tr>
                    <th className="py-2.5 px-4">Commission No</th>
                    <th className="py-2.5 px-4">Policy No</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4 text-right">Premium</th>
                    <th className="py-2.5 px-4 text-right">Commission</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(data?.commissions || []).map((c: any) => (
                    <tr key={c.COMM_NO}>
                      <td className="py-2.5 px-4 font-mono font-bold text-purple-700">{c.COMM_NO}</td>
                      <td className="py-2.5 px-4 font-mono">{c.POL_NO}</td>
                      <td className="py-2.5 px-4">{c.PREM_TYPE}</td>
                      <td className="py-2.5 px-4 font-mono">{c.CALC_DATE}</td>
                      <td className="py-2.5 px-4 text-right font-mono">{getCurrencyCode()} {Number(c.PREMIUM_AMOUNT || 0).toLocaleString()}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700">{getCurrencyCode()} {Number(c.TOTAL_COMM_AMOUNT || 0).toLocaleString()}</td>
                      <td className="py-2.5 px-4">{c.STATUS}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 5: BRANCHES */}
          {activeTab === 'branches' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form onSubmit={handleCreateBranch} className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3 text-xs">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5"><Plus className="w-4 h-4 text-indigo-600" /> Add Partner Branch</h3>
                <input type="text" required placeholder="Branch Code (e.g. BR-SLL) *" value={brCode} onChange={e => setBrCode(e.target.value.toUpperCase())} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono uppercase" />
                <input type="text" required placeholder="Branch Name *" value={brName} onChange={e => setBrName(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                <input type="text" placeholder="City" value={brCity} onChange={e => setBrCity(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                <input type="text" placeholder="Branch Manager Name" value={brMgr} onChange={e => setBrMgr(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                <button type="submit" disabled={submitting} className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold">Add Branch</button>
              </form>

              <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-gray-100 font-bold text-sm">Organization Branches ({(data?.branches || []).length})</div>
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
                    <tr>
                      <th className="py-2.5 px-4">Code</th>
                      <th className="py-2.5 px-4">Branch Name</th>
                      <th className="py-2.5 px-4">City</th>
                      <th className="py-2.5 px-4">Manager</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {(data?.branches || []).map((b: any) => (
                      <tr key={b.BRANCH_ID}>
                        <td className="py-2.5 px-4 font-mono font-bold text-indigo-700">{b.BRANCH_CODE}</td>
                        <td className="py-2.5 px-4 font-semibold">{b.BRANCH_NAME}</td>
                        <td className="py-2.5 px-4">{b.CITY || '-'}</td>
                        <td className="py-2.5 px-4">{b.MANAGER_NAME || '-'}</td>
                        <td className="py-2.5 px-4"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">{b.STATUS}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6: PARTNER USERS */}
          {activeTab === 'users' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form onSubmit={handleCreateUser} className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3 text-xs">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5"><Plus className="w-4 h-4 text-indigo-600" /> Add Partner Staff User</h3>
                <input type="text" required maxLength={20} placeholder="User Login ID *" value={uId} onChange={e => setUId(e.target.value.toUpperCase())} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono uppercase" />
                <input type="text" required placeholder="Full Name *" value={uName} onChange={e => setUName(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                <input type="email" placeholder="Email" value={uEmail} onChange={e => setUEmail(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                <select value={uGroup} onChange={e => setUGroup(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
                  <option value="PRODUCER">PRODUCER / AGENT</option>
                  <option value="BRANCH_MGR">BRANCH MANAGER</option>
                  <option value="ORG_ADMIN">ORGANIZATION ADMIN</option>
                  <option value="FINANCE_VIEWER">FINANCE / RECON</option>
                </select>
                <input type="password" required minLength={6} placeholder="Initial Password *" value={uPass} onChange={e => setUPass(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                <button type="submit" disabled={submitting} className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold">Create Staff User</button>
              </form>

              <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-gray-100 font-bold text-sm">Organization Users ({(data?.users || []).length})</div>
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
                    <tr>
                      <th className="py-2.5 px-4">User ID</th>
                      <th className="py-2.5 px-4">Full Name</th>
                      <th className="py-2.5 px-4">Role</th>
                      <th className="py-2.5 px-4">Branch</th>
                      <th className="py-2.5 px-4">Email</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {(data?.users || []).map((u: any) => (
                      <tr key={u.USER_ID}>
                        <td className="py-2.5 px-4 font-mono font-bold text-indigo-700">{u.USER_ID}</td>
                        <td className="py-2.5 px-4 font-semibold">{u.USER_NAME}</td>
                        <td className="py-2.5 px-4">{u.USER_GROUP}</td>
                        <td className="py-2.5 px-4">{u.BRANCH_NAME || 'Head Office'}</td>
                        <td className="py-2.5 px-4 text-gray-600">{u.EMAIL || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* B2B Partner Role-Aware AI Chatbot */}
      <ChatbotWidget
        portal="B2B"
        onSelectTab={(tab) => {
          const map: Record<string, B2BTab> = {
            POLICIES: 'policies',
            COMMISSIONS: 'commissions',
            STATEMENT: 'premium_statement',
            QUICK_QUOTE: 'quick_quote',
            CLAIMS: 'claims_docs',
            ANNUITY: 'annuity'
          };
          if (map[tab]) setActiveTab(map[tab]);
        }}
      />
    </div>
  );
};

export default B2BDashboardPage;
