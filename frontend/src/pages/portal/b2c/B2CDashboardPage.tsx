import React, { useEffect, useState } from 'react';
import { getCurrencyCode } from '../../../utils/currency';
import { useNavigate } from 'react-router-dom';
import {
  Shield,
  LayoutDashboard,
  FileText,
  Calculator,
  Sliders,
  LifeBuoy,
  User,
  LogOut,
  Bell,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  DollarSign,
  Calendar,
  ShieldCheck,
  Clock,
  Send,
  FilePlus2,
  TrendingUp,
  HeartHandshake,
  CreditCard,
  Printer,
  Download,
  FileSpreadsheet,
  Landmark
} from 'lucide-react';
import { portalService, portalSession } from '../../../services/portalService';
import {
  B2CProductComparePanel,
  B2COnlineProposalPanel,
  B2CUlipPanel,
  PortalClaimsAndDocsPanel,
  B2CPaymentCheckoutModal,
  B2CPolicyScheduleModal
} from '../../../components/portal/B2CPhase2Panels';
import { PortalQuickQuotePanel } from '../../../components/portal/PortalQuickQuotePanel';
import { B2BPremiumStatementPanel } from '../../../components/portal/B2BPremiumStatementPanel';
import { PortalAnnuityPanel } from '../../../components/portal/PortalAnnuityPanel';
import { ChatbotWidget } from '../../../components/ChatbotWidget';

type B2CTab = 'dashboard' | 'quick_quote' | 'annuity' | 'policies' | 'premium_statement' | 'catalogue' | 'proposals' | 'ulip' | 'claims' | 'requests' | 'support' | 'profile';

export const B2CDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<B2CTab>('dashboard');
  const [data, setData] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Live PKG_TARIFF Calculator state
  const [calcProd, setCalcProd] = useState('');
  const [calcAge, setCalcAge] = useState(32);
  const [calcTerm, setCalcTerm] = useState(20);
  const [calcGender, setCalcGender] = useState<'M' | 'F' | 'O'>('M');
  const [calcSA, setCalcSA] = useState(250000);
  const [calcFreq, setCalcFreq] = useState('ANNUAL');
  const [calcResult, setCalcResult] = useState<any>(null);
  const [calcLoading, setCalcLoading] = useState(false);

  // Service request form
  const [srPolNo, setSrPolNo] = useState('');
  const [srType, setSrType] = useState('ADDRESS_CHANGE');
  const [srSummary, setSrSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Support ticket form
  const [tktCategory, setTktCategory] = useState('POLICY_QUERY');
  const [tktPriority, setTktPriority] = useState('NORMAL');
  const [tktSubject, setTktSubject] = useState('');
  const [tktDesc, setTktDesc] = useState('');

  // Profile form
  const [profName, setProfName] = useState('');
  const [profMobile, setProfMobile] = useState('');
  const [profNationalId, setProfNationalId] = useState('');
  const [profAddress, setProfAddress] = useState('');

  // Phase 2 modal & deep-link states
  const [preselectedProd, setPreselectedProd] = useState<string>('');
  const [checkoutTarget, setCheckoutTarget] = useState<{ purpose: 'FPR' | 'RPR'; propNo?: string; polNo?: string; amount: number } | null>(null);
  const [policyDetail, setPolicyDetail] = useState<any | null>(null);
  const [loadingPolicyNo, setLoadingPolicyNo] = useState<string | null>(null);
  const [stmtPolNo, setStmtPolNo] = useState<string>('');

  const loadAll = async () => {
    if (!portalSession.getB2CToken()) {
      navigate('/b2c/login');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [dash, prods, tkts] = await Promise.all([
        portalService.getB2CDashboard(),
        portalService.getPublicProducts(),
        portalService.getB2CTickets()
      ]);
      setData(dash);
      setProducts(prods);
      setTickets(tkts);
      if (prods.length > 0 && !calcProd) setCalcProd(prods[0].PROD_CODE);
      if (dash.policies?.length > 0 && !srPolNo) setSrPolNo(dash.policies[0].POL_NO);
      if (dash.profile) {
        setProfName(dash.profile.FULL_NAME || '');
        setProfMobile(dash.profile.MOBILE || '');
        setProfNationalId(dash.profile.NATIONAL_ID || '');
        setProfAddress(dash.profile.ADDRESS || '');
      }
    } catch (err: any) {
      if (/session|auth|token/i.test(err.message || '')) {
        portalSession.clearB2CToken();
        navigate('/b2c/login');
        return;
      }
      setError(err.message || 'Failed to load customer dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCalculatePremium = async (e: React.FormEvent) => {
    e.preventDefault();
    setCalcLoading(true);
    setError(null);
    try {
      const res = await portalService.calculateB2CPremium({
        prodCode: calcProd,
        age: calcAge,
        term: calcTerm,
        gender: calcGender,
        sumAssured: calcSA,
        payFreq: calcFreq
      });
      setCalcResult(res);
    } catch (err: any) {
      setError(err.message || 'Tariff calculation failed');
      setCalcResult(null);
    } finally {
      setCalcLoading(false);
    }
  };

  const handleSubmitSR = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await portalService.createB2CServiceRequest({
        polNo: srPolNo,
        srType,
        requestSummary: srSummary
      });
      setSuccess(res.message);
      setSrSummary('');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to submit service request');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await portalService.createB2CTicket({
        polNo: srPolNo || undefined,
        category: tktCategory,
        priority: tktPriority,
        subject: tktSubject,
        description: tktDesc
      });
      setSuccess(res.message);
      setTktSubject('');
      setTktDesc('');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to create support ticket');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent, submitKyc: boolean = false) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await portalService.updateB2CProfile({
        fullName: profName,
        mobile: profMobile,
        nationalId: profNationalId,
        address: profAddress,
        submitKyc
      });
      setSuccess(res.message);
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to update profile');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenPolicyDoc = async (polNo: string) => {
    setLoadingPolicyNo(polNo);
    setError(null);
    try {
      const detail = await portalService.b2cGetPolicyDetail(polNo);
      setPolicyDetail(detail);
    } catch (err: any) {
      setError(err.message || 'Failed to load policy schedule document');
    } finally {
      setLoadingPolicyNo(null);
    }
  };

  const handleLogout = () => {
    portalSession.clearB2CToken();
    navigate('/b2c/login');
  };

  const navItems: Array<{ id: B2CTab; label: string; icon: any }> = [
    { id: 'dashboard', label: 'Customer Dashboard', icon: LayoutDashboard },
    { id: 'quick_quote', label: 'IL Quick Quote', icon: Calculator },
    { id: 'annuity', label: 'Annuity Plans', icon: Landmark },
    { id: 'policies', label: 'My Policies & Benefits', icon: FileText },
    { id: 'premium_statement', label: 'Premium Statement', icon: FileSpreadsheet },
    { id: 'catalogue', label: 'Products & Compare', icon: Calculator },
    { id: 'proposals', label: 'Apply Online & Track', icon: FilePlus2 },
    { id: 'ulip', label: 'ULIP Funds & Switch', icon: TrendingUp },
    { id: 'claims', label: 'Claims & Documents', icon: HeartHandshake },
    { id: 'requests', label: 'Service Requests', icon: Sliders },
    { id: 'support', label: 'Support & Complaints', icon: LifeBuoy },
    { id: 'profile', label: 'Profile & KYC', icon: User }
  ];

  const kpis = data?.kpis || {};

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* B2C Branded Sidebar */}
      <aside className="w-64 bg-slate-900 text-white hidden md:flex flex-col justify-between shrink-0">
        <div>
          <div className="p-5 border-b border-white/10 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">KINSURE LIFE</div>
              <div className="text-sm font-extrabold">B2C Customer Portal</div>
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
                    active ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-300 hover:bg-white/10'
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
            className="w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-cyan-200"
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

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="bg-white border-b border-gray-200 px-6 py-3.5 flex items-center justify-between gap-4">
          <div>
            <div className="text-xs text-gray-500">KINSURE LIFE B2C Portal &bull; Strictly Customer-Scoped Data</div>
            <h1 className="text-lg font-bold text-gray-900">
              Welcome, {data?.profile?.FULL_NAME || 'Customer'}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
              data?.profile?.KYC_STATUS === 'VERIFIED'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}>
              KYC: {data?.profile?.KYC_STATUS || 'PENDING'}
            </span>
            <button
              type="button"
              onClick={loadAll}
              className="p-2 border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-50"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="md:hidden px-3 py-1.5 bg-red-50 text-red-700 rounded-lg text-xs font-bold"
            >
              Logout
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
                activeTab === item.id ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'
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

          {/* TAB 1: CUSTOMER DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>Active Policies</span>
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-gray-900 mt-1">{kpis.totalActivePolicies || 0}</div>
                  <div className="text-[11px] text-gray-500">Total Sum Assured: {getCurrencyCode()} {Number(kpis.totalSumAssured || 0).toLocaleString()}</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>Total Premium Paid</span>
                    <DollarSign className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-emerald-700 font-mono mt-1">
                    {getCurrencyCode()} {Number(kpis.totalPremiumPaid || 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-gray-500">Live from premium receipts</div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>Upcoming Premium Due</span>
                    <Calendar className="w-4 h-4 text-amber-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-amber-700 font-mono mt-1">
                    {getCurrencyCode()} {Number(kpis.upcomingPremiumDue || 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-gray-500">
                    Due: {kpis.upcomingDueDate || 'None'} &bull; Maturity: {kpis.nearestMaturityDate || '-'}
                  </div>
                </div>
                <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>Pending Service Requests</span>
                    <Clock className="w-4 h-4 text-indigo-600" />
                  </div>
                  <div className="text-2xl font-extrabold text-indigo-700 mt-1">{kpis.pendingServiceRequests || 0}</div>
                  <div className="text-[11px] text-gray-500">Claims filed: {kpis.activeClaimsCount || 0}</div>
                </div>
              </div>

              {/* Recent Transactions & Notifications */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3">
                  <h2 className="text-sm font-bold text-gray-900">Recent Premium Transactions</h2>
                  {(data?.recentTransactions || []).length === 0 ? (
                    <p className="text-xs text-gray-400 py-4 text-center">No recent premium receipts found for your account.</p>
                  ) : (
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
                        <tr>
                          <th className="py-2 px-2">Receipt</th>
                          <th className="py-2 px-2">Policy</th>
                          <th className="py-2 px-2">Paid Date</th>
                          <th className="py-2 px-2 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {data.recentTransactions.map((t: any) => (
                          <tr key={t.RECEIPT_NO}>
                            <td className="py-2 px-2 font-mono font-bold text-blue-700">{t.RECEIPT_NO}</td>
                            <td className="py-2 px-2 font-mono">{t.POL_NO}</td>
                            <td className="py-2 px-2 font-mono text-gray-600">{t.PAID_DATE}</td>
                            <td className="py-2 px-2 text-right font-mono font-bold text-emerald-700">
                              {getCurrencyCode()} {Number(t.TOTAL_PAID || 0).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3">
                  <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                    <Bell className="w-4 h-4 text-blue-600" />
                    Customer Notifications
                  </h2>
                  {(data?.notifications || []).length === 0 ? (
                    <p className="text-xs text-gray-400 py-4 text-center">No notifications yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {data.notifications.map((n: any) => (
                        <div key={n.NOTIF_ID} className="p-3 bg-blue-50/50 border border-blue-100 rounded-lg text-xs">
                          <div className="font-bold text-gray-900">{n.TITLE}</div>
                          <div className="text-gray-600 mt-0.5">{n.MESSAGE}</div>
                          <div className="text-[10px] text-gray-400 mt-1 font-mono">{n.CREATED_AT}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MY POLICIES */}
          {activeTab === 'policies' && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-gray-100 font-bold text-sm text-gray-900">
                My Individual Life Policies ({(data?.policies || []).length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 text-gray-700 uppercase font-semibold border-b border-gray-200">
                    <tr>
                      <th className="py-3 px-4">Policy No</th>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4 text-right">Sum Assured</th>
                      <th className="py-3 px-4 text-right">Installment</th>
                      <th className="py-3 px-4">Next Due</th>
                      <th className="py-3 px-4">Maturity</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {(data?.policies || []).length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-gray-400">
                          No policies linked to your customer account yet. Explore Products &amp; Calculator to get a quote!
                        </td>
                      </tr>
                    ) : (
                      data.policies.map((p: any) => (
                        <tr key={p.POL_NO} className="hover:bg-blue-50/30">
                          <td className="py-3 px-4 font-mono font-bold text-blue-700">{p.POL_NO}</td>
                          <td className="py-3 px-4 font-medium text-gray-900">{p.PROD_NAME}</td>
                          <td className="py-3 px-4 text-right font-mono font-bold">{getCurrencyCode()} {Number(p.SUM_ASSURED || 0).toLocaleString()}</td>
                          <td className="py-3 px-4 text-right font-mono text-emerald-700">{getCurrencyCode()} {Number(p.INSTALLMENT_PREM || 0).toLocaleString()}</td>
                          <td className="py-3 px-4 font-mono">{p.NEXT_DUE_DATE || '-'}</td>
                          <td className="py-3 px-4 font-mono">{p.MATURITY_DATE || '-'}</td>
                          <td className="py-3 px-4 text-center">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              {p.POL_STATUS}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                              <button
                                type="button"
                                disabled={loadingPolicyNo === p.POL_NO}
                                onClick={() => handleOpenPolicyDoc(p.POL_NO)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-800 hover:bg-slate-200 rounded text-[11px] font-bold"
                                title="View / Print Official Policy Schedule"
                              >
                                <Printer className="w-3 h-3" />
                                <span>{loadingPolicyNo === p.POL_NO ? '...' : 'Policy Doc'}</span>
                              </button>
                              {Number(p.INSTALLMENT_PREM || 0) > 0 && ['IN_FORCE', 'ACTIVE', 'GRACE'].includes(String(p.POL_STATUS || '').toUpperCase()) && (
                                <button
                                  type="button"
                                  onClick={() => setCheckoutTarget({ purpose: 'RPR', polNo: p.POL_NO, amount: Number(p.INSTALLMENT_PREM || 0) })}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 text-white hover:bg-emerald-700 rounded text-[11px] font-bold"
                                >
                                  <CreditCard className="w-3 h-3" />
                                  <span>Pay Renewal</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => { setStmtPolNo(p.POL_NO); setActiveTab('premium_statement'); }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded text-[11px] font-bold"
                                title="View Policy Premium Statement"
                              >
                                <FileSpreadsheet className="w-3 h-3" />
                                <span>Statement</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => { setSrPolNo(p.POL_NO); setActiveTab('requests'); }}
                                className="px-2.5 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded text-[11px] font-bold"
                              >
                                Service
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 1C: ANNUITY PLANS */}
          {activeTab === 'annuity' && (
            <PortalAnnuityPanel
              channel="B2C"
              defaultAnnuitantName={data?.profile?.FULL_NAME || ''}
              onSuccess={setSuccess}
              onError={setError}
            />
          )}

          {/* TAB 2B: MY POLICY PREMIUM STATEMENT */}
          {activeTab === 'premium_statement' && (
            <B2BPremiumStatementPanel
              channel="B2C"
              initialPolNo={stmtPolNo}
              onError={setError}
            />
          )}

          {/* TAB 3: PRODUCT CATALOGUE, SIDE-BY-SIDE COMPARISON & LIVE ACTUARIAL CALCULATOR */}
          {activeTab === 'catalogue' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-4">
                  <h2 className="text-sm font-bold text-gray-900">Life Insurance Product Catalogue</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {products.map(pr => (
                      <div key={pr.PROD_CODE} className="p-4 rounded-xl border border-gray-200 hover:border-blue-400 transition-colors space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-bold text-blue-700">{pr.PROD_CODE}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-semibold">{pr.PROD_TYPE || 'LIFE'}</span>
                        </div>
                        <div className="font-bold text-sm text-gray-900">{pr.PROD_NAME}</div>
                        <div className="flex items-center gap-4 pt-1">
                          <button
                            type="button"
                            onClick={() => setCalcProd(pr.PROD_CODE)}
                            className="text-xs font-bold text-blue-600 hover:underline"
                          >
                            Calculate Premium &rarr;
                          </button>
                          <button
                            type="button"
                            onClick={() => { setPreselectedProd(pr.PROD_CODE); setActiveTab('proposals'); }}
                            className="text-xs font-bold text-emerald-700 hover:underline"
                          >
                            Apply Online &rarr;
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleCalculatePremium} className="bg-white p-5 rounded-xl border border-blue-200 shadow-xs space-y-3 text-xs">
                  <h3 className="text-sm font-bold text-blue-950 flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-blue-600" />
                    Live Actuarial Calculator
                  </h3>
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">Product</label>
                    <select value={calcProd} onChange={e => setCalcProd(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
                      {products.map(pr => (
                        <option key={pr.PROD_CODE} value={pr.PROD_CODE}>{pr.PROD_NAME} ({pr.PROD_CODE})</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Age</label>
                      <input type="number" min={18} max={70} value={calcAge} onChange={e => setCalcAge(Number(e.target.value))} className="w-full px-2 py-2 border border-gray-300 rounded-lg" />
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Term (Yrs)</label>
                      <input type="number" min={5} max={40} value={calcTerm} onChange={e => setCalcTerm(Number(e.target.value))} className="w-full px-2 py-2 border border-gray-300 rounded-lg" />
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Gender</label>
                      <select value={calcGender} onChange={e => setCalcGender(e.target.value as any)} className="w-full px-2 py-2 border border-gray-300 rounded-lg">
                        <option value="M">M</option>
                        <option value="F">F</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Sum Assured ({getCurrencyCode()})</label>
                      <input type="number" min={10000} step={10000} value={calcSA} onChange={e => setCalcSA(Number(e.target.value))} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Frequency</label>
                      <select value={calcFreq} onChange={e => setCalcFreq(e.target.value)} className="w-full px-2 py-2 border border-gray-300 rounded-lg">
                        <option value="ANNUAL">ANNUAL</option>
                        <option value="SEMI_ANNUAL">SEMI ANNUAL</option>
                        <option value="QUARTERLY">QUARTERLY</option>
                        <option value="MONTHLY">MONTHLY</option>
                      </select>
                    </div>
                  </div>
                  <button type="submit" disabled={calcLoading} className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold">
                    {calcLoading ? 'Calculating...' : 'Calculate Actuarial Premium'}
                  </button>
                  {calcResult && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1.5">
                      <div className="flex justify-between"><span>Tariff Rate:</span><strong className="font-mono">{calcResult.tariffRate ?? calcResult.baseRate} / {calcResult.ratePer || 1000}</strong></div>
                      <div className="flex justify-between"><span>Annual Premium:</span><strong className="font-mono">{getCurrencyCode()} {Number(calcResult.netAnnualPremium || 0).toLocaleString()}</strong></div>
                      <div className="flex justify-between text-sm pt-1 border-t border-emerald-200">
                        <span className="font-bold text-emerald-900">Installment Payable:</span>
                        <strong className="font-mono text-emerald-700">{getCurrencyCode()} {Number(calcResult.totalPayable || 0).toLocaleString()}</strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setPreselectedProd(calcProd); setActiveTab('proposals'); }}
                        className="w-full mt-2 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs"
                      >
                        Proceed to Online Proposal &rarr;
                      </button>
                    </div>
                  )}
                </form>
              </div>

              <B2CProductComparePanel
                products={products}
                onError={setError}
                onSelectForProposal={code => {
                  setPreselectedProd(code);
                  setActiveTab('proposals');
                }}
              />
            </div>
          )}

          {/* TAB 1B: INDIVIDUAL LIFE (IL) QUICK QUOTE */}
          {activeTab === 'quick_quote' && (
            <PortalQuickQuotePanel
              channel="B2C"
              defaultProspectName={data?.profile?.FULL_NAME || ''}
              defaultGender={(data?.profile?.GENDER as 'M' | 'F' | 'O') || 'M'}
              onSuccess={setSuccess}
              onError={setError}
              onProceedToProposal={code => {
                setPreselectedProd(code);
                setActiveTab('proposals');
              }}
            />
          )}

          {/* TAB 3B: ONLINE PROPOSAL SUBMISSION, TRACKING & FPR CHECKOUT */}
          {activeTab === 'proposals' && (
            <B2COnlineProposalPanel
              products={products}
              profile={data?.profile}
              preselectedProd={preselectedProd}
              onSuccess={msg => { setSuccess(msg); loadAll(); }}
              onError={setError}
              onOpenCheckout={target => setCheckoutTarget(target)}
            />
          )}

          {/* TAB 3C: ULIP FUND VALUE ENQUIRY & LIVE FUND SWITCHING */}
          {activeTab === 'ulip' && (
            <B2CUlipPanel
              onSuccess={msg => { setSuccess(msg); loadAll(); }}
              onError={setError}
            />
          )}

          {/* TAB 3D: ONLINE CLAIMS INTIMATION & SECURE DOCUMENT VAULT */}
          {activeTab === 'claims' && (
            <PortalClaimsAndDocsPanel
              portal="B2C"
              policies={data?.policies || []}
              claims={data?.claims || []}
              defaultIntimant={data?.profile?.FULL_NAME || ''}
              onSuccess={setSuccess}
              onError={setError}
              onRefresh={loadAll}
            />
          )}

          {/* TAB 4: SERVICE REQUESTS */}
          {activeTab === 'requests' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form onSubmit={handleSubmitSR} className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3 text-xs">
                <h2 className="text-sm font-bold text-gray-900">Submit Policy Servicing Request</h2>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Policy Number *</label>
                  <input type="text" required value={srPolNo} onChange={e => setSrPolNo(e.target.value)} placeholder="POL-..." className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Request Type</label>
                  <select value={srType} onChange={e => setSrType(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
                    <option value="ADDRESS_CHANGE">Address &amp; Contact Change</option>
                    <option value="NOMINEE_CHANGE">Nominee / Beneficiary Update</option>
                    <option value="FUND_SWITCH">ULIP Fund Switching</option>
                    <option value="PARTIAL_WITHDRAWAL">Partial Withdrawal Request</option>
                    <option value="SURRENDER_REQUEST">Policy Surrender Request</option>
                    <option value="CLAIM_INTIMATION">Claim Intimation</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Request Details *</label>
                  <textarea rows={3} required value={srSummary} onChange={e => setSrSummary(e.target.value)} placeholder="Describe your requested change..." className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <button type="submit" disabled={submitting} className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold flex items-center justify-center gap-2">
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Submitting...' : 'Submit Request'}</span>
                </button>
              </form>

              <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3">
                <h2 className="text-sm font-bold text-gray-900">My Service Requests ({(data?.serviceRequests || []).length})</h2>
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
                    <tr>
                      <th className="py-2 px-3">SR No</th>
                      <th className="py-2 px-3">Policy</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3">Summary</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {(data?.serviceRequests || []).map((sr: any) => (
                      <tr key={sr.SR_ID}>
                        <td className="py-2 px-3 font-mono font-bold text-blue-700">{sr.SR_NO}</td>
                        <td className="py-2 px-3 font-mono">{sr.POL_NO}</td>
                        <td className="py-2 px-3 font-semibold">{sr.SR_TYPE}</td>
                        <td className="py-2 px-3 text-gray-700">{sr.REQUEST_SUMMARY}</td>
                        <td className="py-2 px-3"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">{sr.STATUS}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: SUPPORT & COMPLAINTS */}
          {activeTab === 'support' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <form onSubmit={handleSubmitTicket} className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3 text-xs">
                <h2 className="text-sm font-bold text-gray-900">Raise Support Ticket / Complaint</h2>
                <div className="grid grid-cols-2 gap-2">
                  <select value={tktCategory} onChange={e => setTktCategory(e.target.value)} className="px-2 py-2 border border-gray-300 rounded-lg">
                    <option value="POLICY_QUERY">Policy Query</option>
                    <option value="BILLING">Premium / Billing</option>
                    <option value="CLAIM_SUPPORT">Claims Support</option>
                    <option value="COMPLAINT">Formal Complaint</option>
                  </select>
                  <select value={tktPriority} onChange={e => setTktPriority(e.target.value)} className="px-2 py-2 border border-gray-300 rounded-lg">
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
                <input type="text" required placeholder="Subject *" value={tktSubject} onChange={e => setTktSubject(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                <textarea rows={3} required placeholder="Describe your query or complaint..." value={tktDesc} onChange={e => setTktDesc(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                <button type="submit" disabled={submitting} className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold">
                  {submitting ? 'Creating Ticket...' : 'Create Support Ticket'}
                </button>
              </form>

              <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3">
                <h2 className="text-sm font-bold text-gray-900">My Support Tickets ({tickets.length})</h2>
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
                    <tr>
                      <th className="py-2 px-3">Ticket No</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3">Subject</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {tickets.map(t => (
                      <tr key={t.TICKET_ID}>
                        <td className="py-2 px-3 font-mono font-bold text-blue-700">{t.TICKET_NO}</td>
                        <td className="py-2 px-3">{t.CATEGORY}</td>
                        <td className="py-2 px-3 font-medium text-gray-900">{t.SUBJECT}</td>
                        <td className="py-2 px-3"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">{t.STATUS}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6: PROFILE & KYC */}
          {activeTab === 'profile' && (
            <form onSubmit={e => handleUpdateProfile(e, false)} className="bg-white p-6 rounded-xl border border-gray-200 shadow-xs max-w-2xl space-y-4 text-xs">
              <h2 className="text-sm font-bold text-gray-900">Customer Profile &amp; KYC Verification</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Full Name</label>
                  <input type="text" value={profName} onChange={e => setProfName(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Mobile Phone</label>
                  <input type="text" value={profMobile} onChange={e => setProfMobile(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">National ID / Passport</label>
                  <input type="text" value={profNationalId} onChange={e => setProfNationalId(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Residential Address</label>
                  <input type="text" value={profAddress} onChange={e => setProfAddress(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
              </div>
              <div className="flex gap-3">
                <button type="submit" disabled={submitting} className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold">
                  Save Profile
                </button>
                {data?.profile?.KYC_STATUS === 'PENDING' && (
                  <button type="button" disabled={submitting} onClick={e => handleUpdateProfile(e, true)} className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold">
                    Submit for KYC Verification
                  </button>
                )}
              </div>
            </form>
          )}
        </main>
      </div>

      {/* Phase 2 Modals: Online Payment Gateway & Printable Policy Schedule */}
      {checkoutTarget && (
        <B2CPaymentCheckoutModal
          target={checkoutTarget}
          onClose={() => setCheckoutTarget(null)}
          onSuccess={msg => {
            setSuccess(msg);
            loadAll();
          }}
          onError={setError}
        />
      )}

      {policyDetail && (
        <B2CPolicyScheduleModal
          detail={policyDetail}
          onClose={() => setPolicyDetail(null)}
        />
      )}

      {/* B2C Customer Role-Aware AI Chatbot */}
      <ChatbotWidget
        portal="B2C"
        onSelectTab={(tab) => {
          const map: Record<string, B2CTab> = {
            POLICIES: 'policies',
            STATEMENT: 'premium_statement',
            CLAIMS: 'claims',
            QUICK_QUOTE: 'quick_quote',
            ANNUITY: 'annuity'
          };
          if (map[tab]) setActiveTab(map[tab]);
        }}
      />
    </div>
  );
};

export default B2CDashboardPage;
