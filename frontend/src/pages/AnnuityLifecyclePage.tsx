import React, { useEffect, useState } from 'react';
import {
  UserPlus,
  FileText,
  CreditCard,
  Users,
  CalendarClock,
  ShieldCheck,
  HeartOff,
  History,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Play,
  Trash2,
  Award,
  X,
  Search
} from 'lucide-react';
import { annuityService } from '../services/annuityService';
import {
  AnnuityProductRecord,
  AnnuityContractRecord,
  AnnuityPayoutRecord,
  AnnuityCustomerRecord,
  AnnuityProposalRecord,
  AnnuityBeneficiaryRecord,
  AnnuitySurvivalVerifRecord,
  AnnuityDeathClaimRecord,
  AnnuityPaymentHistoryRecord,
  AnnuityPayoutAuditRecord,
  AnnuityOptionType,
  AnnuityPayoutFreq
} from '../types/annuity';
import { TablePagination, usePagination } from '../components/TablePagination';
import { getCurrencyCode } from '../utils/currency';

type LifecycleTab =
  | 'CUSTOMERS'
  | 'PROPOSALS'
  | 'PAYMENT_ISSUANCE'
  | 'BENEFICIARIES'
  | 'PAYOUT_ENGINE'
  | 'SURVIVAL'
  | 'DEATH'
  | 'HISTORY';

const PAYOUT_ENGINE_RULES = [
  '1. Identify the policy and annuity option',
  '2. Retrieve the approved annuity amount',
  '3. Identify the payout frequency',
  '4. Calculate the next due date',
  '5. Validate policy status and payment eligibility',
  '6. Check survival verification requirements',
  '7. Generate the payout instruction',
  '8. Integrate with payment gateway / banking system',
  '9. Update payment status & post GL voucher',
  '10. Generate payment advice and audit records'
];

export const AnnuityLifecyclePage: React.FC = () => {
  const ccy = getCurrencyCode();
  const [activeTab, setActiveTab] = useState<LifecycleTab>('CUSTOMERS');
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Master data
  const [products, setProducts] = useState<AnnuityProductRecord[]>([]);
  const [customers, setCustomers] = useState<AnnuityCustomerRecord[]>([]);
  const [proposals, setProposals] = useState<AnnuityProposalRecord[]>([]);
  const [contracts, setContracts] = useState<AnnuityContractRecord[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<AnnuityBeneficiaryRecord[]>([]);
  const [survivals, setSurvivals] = useState<AnnuitySurvivalVerifRecord[]>([]);
  const [deathClaims, setDeathClaims] = useState<AnnuityDeathClaimRecord[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<AnnuityPaymentHistoryRecord[]>([]);

  // 1. Customer Registration form
  const [custSearch, setCustSearch] = useState('');
  const [custForm, setCustForm] = useState({
    customerCode: '',
    fullName: '',
    dob: '1964-05-15',
    gender: 'M' as 'M' | 'F' | 'O',
    nationalId: '',
    mobile: '',
    email: '',
    address: '',
    city: '',
    bankName: '',
    iban: ''
  });

  // 2, 3, 4. Proposal + Annuity Options + Quotation form
  const [propForm, setPropForm] = useState({
    custId: '',
    prodCode: '',
    annuityOption: 'LIFE_ONLY' as AnnuityOptionType,
    purchasePrice: 500000,
    defermentYears: 0,
    payoutFreq: 'MONTHLY' as AnnuityPayoutFreq,
    jointAnnuitantName: '',
    jointAnnuitantAge: 58,
    guaranteePeriodYrs: 10
  });

  // 5 & 6. Payment Collection & Policy Issuance modals
  const [payProp, setPayProp] = useState<AnnuityProposalRecord | null>(null);
  const [payForm, setPayForm] = useState({
    paymentMethod: 'BANK_TRANSFER',
    transactionRef: '',
    paymentDate: new Date().toISOString().slice(0, 10)
  });
  const [issueProp, setIssueProp] = useState<AnnuityProposalRecord | null>(null);
  const [commencementDate, setCommencementDate] = useState(new Date().toISOString().slice(0, 10));

  // 8. Beneficiary form
  const [benefForm, setBenefForm] = useState({
    contractNo: '',
    annPropNo: '',
    nomineeName: '',
    relationship: 'SPOUSE',
    sharePct: 100,
    contactNo: '',
    idNo: ''
  });

  // 7 & 10-Step Payout Engine state
  const [selectedContractNo, setSelectedContractNo] = useState('');
  const [schedule, setSchedule] = useState<AnnuityPayoutRecord[]>([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [enginePayout, setEnginePayout] = useState<AnnuityPayoutRecord | null>(null);
  const [engineForm, setEngineForm] = useState({
    gatewayChannel: 'BANK_EFT_GATEWAY',
    bankReference: '',
    taxDeducted: 0
  });
  const [adviceAudit, setAdviceAudit] = useState<AnnuityPayoutAuditRecord | null>(null);

  // 9. Survival Verification form
  const [survForm, setSurvForm] = useState({
    contractNo: '',
    verificationDate: new Date().toISOString().slice(0, 10),
    verificationMethod: 'LIFE_CERTIFICATE',
    certificateRef: '',
    verificationStatus: 'VERIFIED' as 'VERIFIED' | 'PENDING' | 'EXPIRED' | 'FAILED',
    validUntilDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10),
    remarks: ''
  });

  // 10. Death Processing form
  const [deathForm, setDeathForm] = useState({
    contractNo: '',
    dateOfDeath: new Date().toISOString().slice(0, 10),
    causeOfDeath: 'NATURAL',
    payeeName: '',
    remarks: ''
  });

  // 11. History filter
  const [historyContractFilter, setHistoryContractFilter] = useState('');

  // Paginations (10 rows per page across all listing grids)
  const custPag = usePagination(customers, 10);
  const propPag = usePagination(proposals, 10);
  const payIssPag = usePagination(proposals, 10);
  const benefPag = usePagination(beneficiaries, 10);
  const schedPag = usePagination(schedule, 10);
  const survPag = usePagination(survivals, 10);
  const deathPag = usePagination(deathClaims, 10);
  const histPag = usePagination(paymentHistory, 10);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [prods, custs, props, conts, benefs, survs, deaths, hist] = await Promise.all([
        annuityService.getProducts(true),
        annuityService.getCustomers(custSearch),
        annuityService.getProposals(),
        annuityService.getContracts(),
        annuityService.getBeneficiaries(),
        annuityService.getSurvivalVerifications(),
        annuityService.getDeathClaims(),
        annuityService.getPaymentHistory(historyContractFilter || undefined)
      ]);
      setProducts(prods);
      setCustomers(custs);
      setProposals(props);
      setContracts(conts);
      setBeneficiaries(benefs);
      setSurvivals(survs);
      setDeathClaims(deaths);
      setPaymentHistory(hist);

      if (!propForm.prodCode && prods.length > 0) {
        setPropForm((prev) => ({ ...prev, prodCode: prods[0].PROD_CODE }));
      }
      if (!selectedContractNo && conts.length > 0) {
        setSelectedContractNo(conts[0].CONTRACT_NO);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load annuity lifecycle data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const loadSchedule = async (contractNo: string) => {
    if (!contractNo) {
      setSchedule([]);
      return;
    }
    setScheduleLoading(true);
    try {
      const rows = await annuityService.getContractPayouts(contractNo);
      setSchedule(rows);
    } catch (e: any) {
      setError(e.message || 'Failed to load payout schedule');
    } finally {
      setScheduleLoading(false);
    }
  };

  useEffect(() => {
    if (selectedContractNo) {
      loadSchedule(selectedContractNo);
    }
  }, [selectedContractNo]);

  const fmtAmt = (val: number | null | undefined) =>
    `${ccy} ${Number(val || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const clearAlerts = () => {
    setError(null);
    setSuccess(null);
  };

  // Handlers
  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setActionLoading(true);
    try {
      const res = await annuityService.createCustomer(custForm);
      setSuccess(res.message);
      setCustForm({
        customerCode: '',
        fullName: '',
        dob: '1964-05-15',
        gender: 'M',
        nationalId: '',
        mobile: '',
        email: '',
        address: '',
        city: '',
        bankName: '',
        iban: ''
      });
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setActionLoading(true);
    try {
      const res = await annuityService.createProposal({
        ...propForm,
        custId: Number(propForm.custId),
        purchasePrice: Number(propForm.purchasePrice),
        defermentYears: Number(propForm.defermentYears),
        jointAnnuitantAge: propForm.annuityOption === 'JOINT_LIFE' ? Number(propForm.jointAnnuitantAge) : undefined,
        guaranteePeriodYrs: propForm.annuityOption === 'PERIOD_CERTAIN' ? Number(propForm.guaranteePeriodYrs) : 0
      });
      setSuccess(res.message);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payProp) return;
    clearAlerts();
    setActionLoading(true);
    try {
      const res = await annuityService.collectPayment(payProp.ANN_PROP_NO, payForm);
      setSuccess(res.message);
      setPayProp(null);
      setPayForm({ paymentMethod: 'BANK_TRANSFER', transactionRef: '', paymentDate: new Date().toISOString().slice(0, 10) });
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleIssuePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueProp) return;
    clearAlerts();
    setActionLoading(true);
    try {
      const res = await annuityService.issuePolicy(issueProp.ANN_PROP_NO, { commencementDate });
      setSuccess(res.message);
      setIssueProp(null);
      setSelectedContractNo(res.data.contractNo);
      await loadAll();
      await loadSchedule(res.data.contractNo);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleAddBeneficiary = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setActionLoading(true);
    try {
      const res = await annuityService.addBeneficiary({
        ...benefForm,
        sharePct: Number(benefForm.sharePct)
      });
      setSuccess(res.message);
      setBenefForm((prev) => ({ ...prev, nomineeName: '', contactNo: '', idNo: '' }));
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteBeneficiary = async (benefId: number) => {
    clearAlerts();
    setActionLoading(true);
    try {
      const res = await annuityService.deleteBeneficiary(benefId);
      setSuccess(res.message);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleExecutePayoutEngine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enginePayout) return;
    clearAlerts();
    setActionLoading(true);
    try {
      const res = await annuityService.executePayoutEngine(enginePayout.PAYOUT_ID, {
        gatewayChannel: engineForm.gatewayChannel,
        bankReference: engineForm.bankReference || undefined,
        taxDeducted: Number(engineForm.taxDeducted || 0)
      });
      setSuccess(res.message);
      setEnginePayout(null);
      setEngineForm({ gatewayChannel: 'BANK_EFT_GATEWAY', bankReference: '', taxDeducted: 0 });
      if (res.data.audit) {
        setAdviceAudit(res.data.audit);
      }
      await loadSchedule(selectedContractNo);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRecordSurvival = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setActionLoading(true);
    try {
      const res = await annuityService.recordSurvivalVerification(survForm);
      setSuccess(res.message);
      setSurvForm((prev) => ({ ...prev, certificateRef: '', remarks: '' }));
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleProcessDeathClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setActionLoading(true);
    try {
      const res = await annuityService.processDeathClaim(deathForm);
      setSuccess(res.message);
      setDeathForm((prev) => ({ ...prev, payeeName: '', remarks: '' }));
      await loadAll();
      if (selectedContractNo) await loadSchedule(selectedContractNo);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const tabs: { id: LifecycleTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'CUSTOMERS', label: '1. Customer Registration', icon: UserPlus, badge: customers.length },
    { id: 'PROPOSALS', label: '2-4. Proposal, Options & Quote', icon: FileText, badge: proposals.length },
    { id: 'PAYMENT_ISSUANCE', label: '5-6. Payment & Policy Issuance', icon: CreditCard },
    { id: 'BENEFICIARIES', label: '8. Beneficiary Details', icon: Users, badge: beneficiaries.length },
    { id: 'PAYOUT_ENGINE', label: '7. Payout Schedule & Engine', icon: CalendarClock },
    { id: 'SURVIVAL', label: '9. Survival Verification', icon: ShieldCheck, badge: survivals.length },
    { id: 'DEATH', label: '10. Death Processing', icon: HeartOff, badge: deathClaims.length },
    { id: 'HISTORY', label: '11. Payment History', icon: History, badge: paymentHistory.length }
  ];

  const selectedContractObj = contracts.find((c) => c.CONTRACT_NO === selectedContractNo) || null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Annuity Lifecycle &amp; 10-Step Payout Engine</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            End-to-end annuity administration: customer onboarding, options &amp; quotation, payment collection, policy issuance, survival checks, 10-step payout engine, and death settlement.
          </p>
        </div>
        <button
          onClick={loadAll}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 shadow-sm"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh All
        </button>
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="flex-1">{error}</div>
          <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {success && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="flex-1">{success}</div>
          <button onClick={() => setSuccess(null)} className="text-emerald-500 hover:text-emerald-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tab Navigation */}
      <div className="bg-white rounded-xl border border-slate-200 p-2 shadow-sm">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setActiveTab(t.id);
                  clearAlerts();
                }}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-all ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {typeof t.badge === 'number' && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      active ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: CUSTOMER REGISTRATION */}
      {activeTab === 'CUSTOMERS' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-indigo-600" />
              Register Annuity Customer
            </h2>
            <form onSubmit={handleCreateCustomer} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Customer ID (Optional)</label>
                  <input
                    type="text"
                    value={custForm.customerCode}
                    onChange={(e) => setCustForm({ ...custForm, customerCode: e.target.value })}
                    placeholder="Auto-generated"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">DOB *</label>
                  <input
                    type="date"
                    required
                    value={custForm.dob}
                    onChange={(e) => setCustForm({ ...custForm, dob: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={custForm.fullName}
                  onChange={(e) => setCustForm({ ...custForm, fullName: e.target.value })}
                  placeholder="e.g. Rajesh Kumar"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Gender</label>
                  <select
                    value={custForm.gender}
                    onChange={(e) => setCustForm({ ...custForm, gender: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  >
                    <option value="M">Male</option>
                    <option value="F">Female</option>
                    <option value="O">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">National ID</label>
                  <input
                    type="text"
                    value={custForm.nationalId}
                    onChange={(e) => setCustForm({ ...custForm, nationalId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Address *</label>
                <textarea
                  required
                  rows={2}
                  value={custForm.address}
                  onChange={(e) => setCustForm({ ...custForm, address: e.target.value })}
                  placeholder="Full residential address"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">City</label>
                  <input
                    type="text"
                    value={custForm.city}
                    onChange={(e) => setCustForm({ ...custForm, city: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Mobile</label>
                  <input
                    type="text"
                    value={custForm.mobile}
                    onChange={(e) => setCustForm({ ...custForm, mobile: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={custForm.bankName}
                    onChange={(e) => setCustForm({ ...custForm, bankName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">IBAN / Account</label>
                  <input
                    type="text"
                    value={custForm.iban}
                    onChange={(e) => setCustForm({ ...custForm, iban: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={actionLoading}
                className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {actionLoading ? 'Registering...' : 'Register Customer'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900">Registered Annuity Customers</h2>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={custSearch}
                    onChange={(e) => setCustSearch(e.target.value)}
                    placeholder="Search code / name..."
                    className="pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <button
                  onClick={loadAll}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
                >
                  Filter
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Customer ID</th>
                    <th className="px-4 py-3">Full Name</th>
                    <th className="px-4 py-3">DOB / Age</th>
                    <th className="px-4 py-3">Address</th>
                    <th className="px-4 py-3">Bank / IBAN</th>
                    <th className="px-4 py-3">KYC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {custPag.pageItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No annuity customers registered yet.
                      </td>
                    </tr>
                  ) : (
                    custPag.pageItems.map((c) => (
                      <tr key={c.CUST_ID} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-700">{c.CUSTOMER_CODE}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{c.FULL_NAME}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {c.DOB} <span className="text-xs text-slate-400">({c.AGE} yrs)</span>
                        </td>
                        <td className="px-4 py-3 text-slate-600 max-w-xs truncate" title={c.ADDRESS}>
                          {c.ADDRESS}
                          {c.CITY ? `, ${c.CITY}` : ''}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {c.BANK_NAME || '—'}
                          {c.IBAN ? <div className="font-mono text-[11px] text-slate-400">{c.IBAN}</div> : null}
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
                            {c.KYC_STATUS}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination page={custPag.page} totalPages={custPag.totalPages} totalItems={custPag.totalItems} pageSize={custPag.pageSize} onPageChange={custPag.setPage} />
          </div>
        </div>
      )}

      {/* TAB 2-4: ANNUITY PROPOSAL + ANNUITY OPTIONS + QUOTATION */}
      {activeTab === 'PROPOSALS' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-600" />
              New Proposal, Options &amp; Quotation
            </h2>
            <form onSubmit={handleCreateProposal} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Registered Customer *</label>
                <select
                  required
                  value={propForm.custId}
                  onChange={(e) => setPropForm({ ...propForm, custId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="">-- Select Customer --</option>
                  {customers.map((c) => (
                    <option key={c.CUST_ID} value={c.CUST_ID}>
                      {c.CUSTOMER_CODE} — {c.FULL_NAME} (Age {c.AGE})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Annuity Product *</label>
                <select
                  required
                  value={propForm.prodCode}
                  onChange={(e) => setPropForm({ ...propForm, prodCode: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  {products.map((p) => (
                    <option key={p.PROD_CODE} value={p.PROD_CODE}>
                      {p.PROD_CODE} — {p.PROD_NAME} ({p.ANNUITY_TYPE})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Annuity Option *</label>
                <select
                  value={propForm.annuityOption}
                  onChange={(e) => setPropForm({ ...propForm, annuityOption: e.target.value as AnnuityOptionType })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="LIFE_ONLY">Life Only (Maximum Annuity Rate)</option>
                  <option value="JOINT_LIFE">Joint Life (Survivor Continuation)</option>
                  <option value="RETURN_OF_PURCHASE_PRICE">Return of Purchase Price (100% ROP)</option>
                  <option value="PERIOD_CERTAIN">Period Certain (Guaranteed Term)</option>
                </select>
              </div>
              {propForm.annuityOption === 'JOINT_LIFE' && (
                <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-indigo-50 border border-indigo-100">
                  <div>
                    <label className="block text-xs font-semibold text-indigo-800 mb-1">Joint Annuitant</label>
                    <input
                      type="text"
                      required
                      value={propForm.jointAnnuitantName}
                      onChange={(e) => setPropForm({ ...propForm, jointAnnuitantName: e.target.value })}
                      placeholder="Spouse name"
                      className="w-full px-2.5 py-1.5 border border-indigo-200 rounded bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-indigo-800 mb-1">Joint Age</label>
                    <input
                      type="number"
                      min={18}
                      max={90}
                      value={propForm.jointAnnuitantAge}
                      onChange={(e) => setPropForm({ ...propForm, jointAnnuitantAge: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 border border-indigo-200 rounded bg-white text-sm"
                    />
                  </div>
                </div>
              )}
              {propForm.annuityOption === 'PERIOD_CERTAIN' && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-100">
                  <label className="block text-xs font-semibold text-amber-800 mb-1">Guarantee Period (Years)</label>
                  <input
                    type="number"
                    min={5}
                    max={25}
                    value={propForm.guaranteePeriodYrs}
                    onChange={(e) => setPropForm({ ...propForm, guaranteePeriodYrs: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-amber-200 rounded bg-white text-sm"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Purchase Price ({ccy}) *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    min={1000}
                    value={propForm.purchasePrice}
                    onChange={(e) => setPropForm({ ...propForm, purchasePrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Deferment (Years)</label>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    value={propForm.defermentYears}
                    onChange={(e) => setPropForm({ ...propForm, defermentYears: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Payout Frequency</label>
                <select
                  value={propForm.payoutFreq}
                  onChange={(e) => setPropForm({ ...propForm, payoutFreq: e.target.value as AnnuityPayoutFreq })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="MONTHLY">Monthly</option>
                  <option value="QUARTERLY">Quarterly</option>
                  <option value="SEMI_ANNUAL">Semi-Annual</option>
                  <option value="ANNUAL">Annual</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={actionLoading}
                className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {actionLoading ? 'Generating Proposal & Quote...' : 'Generate Proposal & Quotation'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">Annuity Proposals &amp; Quotations</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Proposal / Quote</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Product &amp; Option</th>
                    <th className="px-4 py-3 text-right">Purchase Price</th>
                    <th className="px-4 py-3 text-right">Rate %</th>
                    <th className="px-4 py-3 text-right">Annual / Monthly Income</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {propPag.pageItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        No annuity proposals created yet.
                      </td>
                    </tr>
                  ) : (
                    propPag.pageItems.map((p) => (
                      <tr key={p.ANN_PROP_ID} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-semibold text-indigo-700">{p.ANN_PROP_NO}</div>
                          <div className="font-mono text-[11px] text-slate-400">{p.QUOTATION_NO}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{p.CUSTOMER_NAME}</div>
                          <div className="text-xs text-slate-400">{p.CUSTOMER_CODE}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800">{p.PROD_CODE}</div>
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-700">
                            {p.ANNUITY_OPTION}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold">{fmtAmt(p.PURCHASE_PRICE)}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs">{Number(p.ANNUITY_RATE_PCT).toFixed(2)}%</td>
                        <td className="px-4 py-3 text-right">
                          <div className="font-semibold text-emerald-700">{fmtAmt(p.ANNUAL_INCOME_AMT)} / yr</div>
                          <div className="text-xs text-slate-500">{fmtAmt(p.MONTHLY_INCOME_AMT)} / mo</div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              p.PROPOSAL_STATUS === 'ISSUED'
                                ? 'bg-emerald-50 text-emerald-700'
                                : p.PROPOSAL_STATUS === 'PAYMENT_COLLECTED'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {p.PROPOSAL_STATUS}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination page={propPag.page} totalPages={propPag.totalPages} totalItems={propPag.totalItems} pageSize={propPag.pageSize} onPageChange={propPag.setPage} />
          </div>
        </div>
      )}

      {/* TAB 5-6: PAYMENT COLLECTION & POLICY ISSUANCE */}
      {activeTab === 'PAYMENT_ISSUANCE' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900">Payment Collection &amp; Policy Issuance Queue</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Step 5: Collect purchase consideration with payment method &amp; transaction reference. Step 6: Issue Annuity Policy with commencement date and generate payout schedule.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Proposal No</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 text-right">Purchase Price</th>
                  <th className="px-4 py-3">Payment Method / Ref</th>
                  <th className="px-4 py-3">Receipt &amp; GL</th>
                  <th className="px-4 py-3">Policy No &amp; Commencement</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payIssPag.pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No proposals in queue. Create an Annuity Proposal first.
                    </td>
                  </tr>
                ) : (
                  payIssPag.pageItems.map((p) => (
                    <tr key={p.ANN_PROP_ID} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-700">{p.ANN_PROP_NO}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{p.CUSTOMER_NAME}</td>
                      <td className="px-4 py-3 text-right font-semibold">{fmtAmt(p.PURCHASE_PRICE)}</td>
                      <td className="px-4 py-3 text-xs">
                        {p.PAYMENT_STATUS === 'COLLECTED' ? (
                          <div>
                            <span className="font-semibold text-emerald-700">{p.PAYMENT_METHOD}</span>
                            <div className="font-mono text-slate-500">{p.TRANSACTION_REF}</div>
                          </div>
                        ) : (
                          <span className="text-amber-600 font-semibold">Pending Collection</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {p.RECEIPT_NO ? (
                          <div>
                            <div>{p.RECEIPT_NO}</div>
                            <div className="text-[11px] text-slate-400">{p.GL_RECEIPT_VOUCHER_NO}</div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {p.ISSUED_CONTRACT_NO ? (
                          <div>
                            <div className="font-mono text-xs font-bold text-emerald-700">{p.ISSUED_CONTRACT_NO}</div>
                            <div className="text-xs text-slate-500">Commences: {p.COMMENCEMENT_DATE}</div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Not Issued</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        {p.PAYMENT_STATUS !== 'COLLECTED' && (
                          <button
                            onClick={() => {
                              setPayProp(p);
                              setPayForm({
                                paymentMethod: 'BANK_TRANSFER',
                                transactionRef: `TXN-${Date.now().toString().slice(-6)}`,
                                paymentDate: new Date().toISOString().slice(0, 10)
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                          >
                            Collect Payment
                          </button>
                        )}
                        {p.PAYMENT_STATUS === 'COLLECTED' && p.PROPOSAL_STATUS !== 'ISSUED' && (
                          <button
                            onClick={() => {
                              setIssueProp(p);
                              setCommencementDate(new Date().toISOString().slice(0, 10));
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                          >
                            Issue Policy
                          </button>
                        )}
                        {p.PROPOSAL_STATUS === 'ISSUED' && (
                          <button
                            onClick={() => {
                              setSelectedContractNo(p.ISSUED_CONTRACT_NO || '');
                              setActiveTab('PAYOUT_ENGINE');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold"
                          >
                            View Schedule
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination page={payIssPag.page} totalPages={payIssPag.totalPages} totalItems={payIssPag.totalItems} pageSize={payIssPag.pageSize} onPageChange={payIssPag.setPage} />
        </div>
      )}

      {/* TAB 8: BENEFICIARY DETAILS */}
      {activeTab === 'BENEFICIARIES' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              Add Beneficiary / Nominee
            </h2>
            <form onSubmit={handleAddBeneficiary} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Annuity Policy</label>
                <select
                  value={benefForm.contractNo}
                  onChange={(e) => setBenefForm({ ...benefForm, contractNo: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="">-- Select Policy (or Proposal below) --</option>
                  {contracts.map((c) => (
                    <option key={c.CONTRACT_NO} value={c.CONTRACT_NO}>
                      {c.CONTRACT_NO} — {c.ANNUITANT_NAME}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Or Annuity Proposal</label>
                <select
                  value={benefForm.annPropNo}
                  onChange={(e) => setBenefForm({ ...benefForm, annPropNo: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="">-- Optional Proposal --</option>
                  {proposals.map((p) => (
                    <option key={p.ANN_PROP_NO} value={p.ANN_PROP_NO}>
                      {p.ANN_PROP_NO} — {p.CUSTOMER_NAME}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Nominee Name *</label>
                <input
                  type="text"
                  required
                  value={benefForm.nomineeName}
                  onChange={(e) => setBenefForm({ ...benefForm, nomineeName: e.target.value })}
                  placeholder="Full legal name"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Relationship *</label>
                  <select
                    value={benefForm.relationship}
                    onChange={(e) => setBenefForm({ ...benefForm, relationship: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  >
                    <option value="SPOUSE">Spouse</option>
                    <option value="SON">Son</option>
                    <option value="DAUGHTER">Daughter</option>
                    <option value="PARENT">Parent</option>
                    <option value="SIBLING">Sibling</option>
                    <option value="TRUSTEE">Trustee</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Share % *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={100}
                    value={benefForm.sharePct}
                    onChange={(e) => setBenefForm({ ...benefForm, sharePct: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Contact No</label>
                  <input
                    type="text"
                    value={benefForm.contactNo}
                    onChange={(e) => setBenefForm({ ...benefForm, contactNo: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">ID Number</label>
                  <input
                    type="text"
                    value={benefForm.idNo}
                    onChange={(e) => setBenefForm({ ...benefForm, idNo: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={actionLoading}
                className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {actionLoading ? 'Saving...' : 'Add Beneficiary'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">Beneficiary &amp; Nominee Register</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Policy / Proposal</th>
                    <th className="px-4 py-3">Nominee</th>
                    <th className="px-4 py-3">Relationship</th>
                    <th className="px-4 py-3 text-right">Share %</th>
                    <th className="px-4 py-3">Contact / ID</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {benefPag.pageItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No beneficiaries recorded yet.
                      </td>
                    </tr>
                  ) : (
                    benefPag.pageItems.map((b) => (
                      <tr key={b.BENEF_ID} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs text-indigo-700">
                          {b.CONTRACT_NO || b.ANN_PROP_NO}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">{b.NOMINEE_NAME}</td>
                        <td className="px-4 py-3 text-slate-600">{b.RELATIONSHIP}</td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">{b.SHARE_PCT}%</td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {b.CONTACT_NO || '—'} {b.ID_NO ? `| ${b.ID_NO}` : ''}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => handleDeleteBeneficiary(b.BENEF_ID)}
                            className="p-1.5 rounded hover:bg-rose-50 text-rose-600"
                            title="Remove beneficiary"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination page={benefPag.page} totalPages={benefPag.totalPages} totalItems={benefPag.totalItems} pageSize={benefPag.pageSize} onPageChange={benefPag.setPage} />
          </div>
        </div>
      )}

      {/* TAB 7: PAYOUT SCHEDULE & 10-STEP ANNUITY PAYOUT ENGINE */}
      {activeTab === 'PAYOUT_ENGINE' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Payout Schedule</h2>
                  <p className="text-xs text-slate-500">Select an annuity policy to inspect installments and execute the 10-Step Payout Engine.</p>
                </div>
                <select
                  value={selectedContractNo}
                  onChange={(e) => setSelectedContractNo(e.target.value)}
                  className="px-3 py-2 border border-slate-200 rounded-lg text-sm font-medium min-w-[260px]"
                >
                  <option value="">-- Select Annuity Policy --</option>
                  {contracts.map((c) => (
                    <option key={c.CONTRACT_NO} value={c.CONTRACT_NO}>
                      {c.CONTRACT_NO} — {c.ANNUITANT_NAME} ({c.CONTRACT_STATUS})
                    </option>
                  ))}
                </select>
              </div>

              {selectedContractObj && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-400 block">Policy Status</span>
                    <span className="font-bold text-slate-900">{selectedContractObj.CONTRACT_STATUS}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Frequency</span>
                    <span className="font-bold text-slate-900">{selectedContractObj.PAYOUT_FREQ}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Installment Amt</span>
                    <span className="font-bold text-emerald-700">{fmtAmt(selectedContractObj.INSTALLMENT_PAYOUT_AMT)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Total Paid</span>
                    <span className="font-bold text-indigo-700">{fmtAmt(selectedContractObj.TOTAL_PAYOUTS_PAID)}</span>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="px-4 py-3">#</th>
                      <th className="px-4 py-3">Payout No</th>
                      <th className="px-4 py-3">Due Date</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">10-Step Engine</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {scheduleLoading ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          Loading schedule...
                        </td>
                      </tr>
                    ) : schedPag.pageItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          No payout installments found for this policy.
                        </td>
                      </tr>
                    ) : (
                      schedPag.pageItems.map((p) => (
                        <tr key={p.PAYOUT_ID} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-semibold text-slate-700">{p.INSTALLMENT_NO}</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.PAYOUT_NO}</td>
                          <td className="px-4 py-3 text-slate-700">{p.DUE_DATE}</td>
                          <td className="px-4 py-3 text-right font-semibold">{fmtAmt(p.NET_PAYOUT_AMT || p.GROSS_PAYOUT_AMT)}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                                p.PAYOUT_STATUS === 'PAID'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : p.PAYOUT_STATUS === 'HOLD'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {p.PAYOUT_STATUS}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {p.PAYOUT_STATUS === 'DUE' ? (
                              <button
                                onClick={() => {
                                  setEnginePayout(p);
                                  setEngineForm({
                                    gatewayChannel: 'BANK_EFT_GATEWAY',
                                    bankReference: `EFT-${p.PAYOUT_NO}`,
                                    taxDeducted: 0
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                              >
                                <Play className="w-3.5 h-3.5" />
                                Run Payout Engine
                              </button>
                            ) : (
                              <span className="text-xs font-mono text-slate-400">{p.GL_VOUCHER_NO || p.PAYOUT_STATUS}</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <TablePagination page={schedPag.page} totalPages={schedPag.totalPages} totalItems={schedPag.totalItems} pageSize={schedPag.pageSize} onPageChange={schedPag.setPage} />
            </div>

            <div className="bg-slate-900 text-white rounded-xl p-5 shadow-sm">
              <h3 className="text-sm font-bold uppercase tracking-wider text-indigo-300 mb-3 flex items-center gap-2">
                <Award className="w-4 h-4" />
                10-Step Annuity Payout Engine Rules
              </h3>
              <ul className="space-y-2 text-xs text-slate-200">
                {PAYOUT_ENGINE_RULES.map((rule) => (
                  <li key={rule} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 p-3 rounded-lg bg-slate-800 border border-slate-700 text-[11px] text-amber-200">
                Rule 6 Guard: Payouts are automatically blocked unless an active <strong>VERIFIED</strong> Survival Certificate exists in Tab 9 (Survival Verification).
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 9: SURVIVAL VERIFICATION */}
      {activeTab === 'SURVIVAL' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Record Survival Verification
            </h2>
            <form onSubmit={handleRecordSurvival} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Annuity Policy *</label>
                <select
                  required
                  value={survForm.contractNo}
                  onChange={(e) => setSurvForm({ ...survForm, contractNo: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="">-- Select Policy --</option>
                  {contracts.map((c) => (
                    <option key={c.CONTRACT_NO} value={c.CONTRACT_NO}>
                      {c.CONTRACT_NO} — {c.ANNUITANT_NAME}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Verification Date *</label>
                  <input
                    type="date"
                    required
                    value={survForm.verificationDate}
                    onChange={(e) => setSurvForm({ ...survForm, verificationDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Valid Until *</label>
                  <input
                    type="date"
                    required
                    value={survForm.validUntilDate}
                    onChange={(e) => setSurvForm({ ...survForm, validUntilDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Method</label>
                  <select
                    value={survForm.verificationMethod}
                    onChange={(e) => setSurvForm({ ...survForm, verificationMethod: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  >
                    <option value="LIFE_CERTIFICATE">Life Certificate</option>
                    <option value="BIOMETRIC_KYC">Biometric KYC</option>
                    <option value="VIDEO_KYC">Video Verification</option>
                    <option value="BANK_ATTESTATION">Bank Attestation</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Status *</label>
                  <select
                    value={survForm.verificationStatus}
                    onChange={(e) => setSurvForm({ ...survForm, verificationStatus: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  >
                    <option value="VERIFIED">VERIFIED</option>
                    <option value="PENDING">PENDING</option>
                    <option value="EXPIRED">EXPIRED</option>
                    <option value="FAILED">FAILED</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Certificate Ref</label>
                <input
                  type="text"
                  value={survForm.certificateRef}
                  onChange={(e) => setSurvForm({ ...survForm, certificateRef: e.target.value })}
                  placeholder="e.g. LC-2026-8841"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
                <input
                  type="text"
                  value={survForm.remarks}
                  onChange={(e) => setSurvForm({ ...survForm, remarks: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={actionLoading}
                className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {actionLoading ? 'Recording...' : 'Save Survival Verification'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">Survival Verification Register</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Ref No</th>
                    <th className="px-4 py-3">Policy / Annuitant</th>
                    <th className="px-4 py-3">Verification Date</th>
                    <th className="px-4 py-3">Valid Until</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {survPag.pageItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No survival verifications recorded yet.
                      </td>
                    </tr>
                  ) : (
                    survPag.pageItems.map((s) => (
                      <tr key={s.SURV_ID} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs text-indigo-700">{s.SURV_REF_NO}</td>
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-semibold text-slate-900">{s.CONTRACT_NO}</div>
                          <div className="text-xs text-slate-500">{s.ANNUITANT_NAME}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{s.VERIFICATION_DATE}</td>
                        <td className="px-4 py-3 text-slate-700">{s.VALID_UNTIL_DATE}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{s.VERIFICATION_METHOD}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                              s.VERIFICATION_STATUS === 'VERIFIED'
                                ? 'bg-emerald-50 text-emerald-700'
                                : s.VERIFICATION_STATUS === 'PENDING'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {s.VERIFICATION_STATUS}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination page={survPag.page} totalPages={survPag.totalPages} totalItems={survPag.totalItems} pageSize={survPag.pageSize} onPageChange={survPag.setPage} />
          </div>
        </div>
      )}

      {/* TAB 10: DEATH PROCESSING */}
      {activeTab === 'DEATH' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
              <HeartOff className="w-4 h-4 text-rose-600" />
              Process Annuity Death Claim
            </h2>
            <form onSubmit={handleProcessDeathClaim} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Annuity Policy *</label>
                <select
                  required
                  value={deathForm.contractNo}
                  onChange={(e) => setDeathForm({ ...deathForm, contractNo: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="">-- Select Active Policy --</option>
                  {contracts
                    .filter((c) => c.CONTRACT_STATUS !== 'TERMINATED_DEATH')
                    .map((c) => (
                      <option key={c.CONTRACT_NO} value={c.CONTRACT_NO}>
                        {c.CONTRACT_NO} — {c.ANNUITANT_NAME} ({c.ANNUITY_TYPE})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Date of Death *</label>
                <input
                  type="date"
                  required
                  value={deathForm.dateOfDeath}
                  onChange={(e) => setDeathForm({ ...deathForm, dateOfDeath: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Cause of Death</label>
                <input
                  type="text"
                  value={deathForm.causeOfDeath}
                  onChange={(e) => setDeathForm({ ...deathForm, causeOfDeath: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Payee / Beneficiary Name</label>
                <input
                  type="text"
                  value={deathForm.payeeName}
                  onChange={(e) => setDeathForm({ ...deathForm, payeeName: e.target.value })}
                  placeholder="Defaults to registered nominee"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
                <textarea
                  rows={2}
                  value={deathForm.remarks}
                  onChange={(e) => setDeathForm({ ...deathForm, remarks: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={actionLoading}
                className="w-full py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {actionLoading ? 'Processing...' : 'Evaluate & Settle Death Benefit'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">Death Processing &amp; Benefit Settlements</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Claim No</th>
                    <th className="px-4 py-3">Policy / Annuitant</th>
                    <th className="px-4 py-3">Date of Death</th>
                    <th className="px-4 py-3">Applicable Benefit</th>
                    <th className="px-4 py-3 text-right">Benefit Amount</th>
                    <th className="px-4 py-3">GL Voucher</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deathPag.pageItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No annuity death claims processed.
                      </td>
                    </tr>
                  ) : (
                    deathPag.pageItems.map((d) => (
                      <tr key={d.DEATH_CLAIM_ID} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-rose-700">{d.DEATH_CLAIM_NO}</td>
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-semibold text-slate-900">{d.CONTRACT_NO}</div>
                          <div className="text-xs text-slate-500">{d.ANNUITANT_NAME}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{d.DATE_OF_DEATH}</td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-xs font-semibold text-slate-700">
                            {d.APPLICABLE_BENEFIT_TYPE}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">{fmtAmt(d.APPLICABLE_BENEFIT_AMT)}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500">{d.GL_VOUCHER_NO || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination page={deathPag.page} totalPages={deathPag.totalPages} totalItems={deathPag.totalItems} pageSize={deathPag.pageSize} onPageChange={deathPag.setPage} />
          </div>
        </div>
      )}

      {/* TAB 11: PAYMENT HISTORY & ADVICE AUDIT */}
      {activeTab === 'HISTORY' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Annuity Payment History &amp; Payment Advice Audit</h2>
              <p className="text-xs text-slate-500">All disbursed installments with bank references, GL vouchers, and 10-step engine advice records.</p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={historyContractFilter}
                onChange={(e) => setHistoryContractFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm"
              >
                <option value="">All Policies</option>
                {contracts.map((c) => (
                  <option key={c.CONTRACT_NO} value={c.CONTRACT_NO}>
                    {c.CONTRACT_NO} — {c.ANNUITANT_NAME}
                  </option>
                ))}
              </select>
              <button
                onClick={loadAll}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
              >
                Apply
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Payment Date</th>
                  <th className="px-4 py-3">Policy / Annuitant</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Bank Reference</th>
                  <th className="px-4 py-3">Advice No &amp; GL</th>
                  <th className="px-4 py-3">10-Step Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {histPag.pageItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No annuity payments disbursed yet.
                    </td>
                  </tr>
                ) : (
                  histPag.pageItems.map((h) => (
                    <tr key={h.PAYOUT_ID} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-slate-700">{h.PAYMENT_DATE}</td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-indigo-700">{h.CONTRACT_NO}</div>
                        <div className="text-xs text-slate-500">{h.ANNUITANT_NAME}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-700">{fmtAmt(h.AMOUNT)}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
                          {h.STATUS}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">{h.BANK_REFERENCE || '—'}</td>
                      <td className="px-4 py-3 font-mono text-xs">
                        <div className="text-indigo-700 font-semibold">{h.ADVICE_NO || '—'}</div>
                        <div className="text-[11px] text-slate-400">{h.GL_VOUCHER_NO || ''}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-xs truncate" title={h.AUDIT_SUMMARY || ''}>
                        {h.AUDIT_SUMMARY || 'Direct Disbursement'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination page={histPag.page} totalPages={histPag.totalPages} totalItems={histPag.totalItems} pageSize={histPag.pageSize} onPageChange={histPag.setPage} />
        </div>
      )}

      {/* MODAL: COLLECT PAYMENT */}
      {payProp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">Collect Purchase Payment</h3>
              <button onClick={() => setPayProp(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mb-4 p-3 rounded-lg bg-slate-50 text-xs space-y-1">
              <div>Proposal: <strong>{payProp.ANN_PROP_NO}</strong></div>
              <div>Customer: <strong>{payProp.CUSTOMER_NAME}</strong></div>
              <div>Amount Due: <strong className="text-emerald-700">{fmtAmt(payProp.PURCHASE_PRICE)}</strong></div>
            </div>
            <form onSubmit={handleCollectPayment} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Method *</label>
                <select
                  value={payForm.paymentMethod}
                  onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="BANK_TRANSFER">Bank Transfer / RTGS / NEFT</option>
                  <option value="WIRE">Wire Transfer</option>
                  <option value="CHEQUE">Cheque / Demand Draft</option>
                  <option value="CARD">Payment Gateway Card</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Transaction Reference *</label>
                <input
                  type="text"
                  required
                  value={payForm.transactionRef}
                  onChange={(e) => setPayForm({ ...payForm, transactionRef: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Date</label>
                <input
                  type="date"
                  value={payForm.paymentDate}
                  onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayProp(null)} className="px-4 py-2 rounded-lg border text-sm">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                >
                  {actionLoading ? 'Posting...' : 'Confirm Collection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ISSUE POLICY */}
      {issueProp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">Issue Annuity Policy</h3>
              <button onClick={() => setIssueProp(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 text-xs space-y-1">
              <div>Proposal: <strong>{issueProp.ANN_PROP_NO}</strong></div>
              <div>Customer: <strong>{issueProp.CUSTOMER_NAME}</strong></div>
              <div>Option: <strong>{issueProp.ANNUITY_OPTION}</strong></div>
              <div>Receipt: <strong>{issueProp.RECEIPT_NO}</strong></div>
            </div>
            <form onSubmit={handleIssuePolicy} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Commencement Date *</label>
                <input
                  type="date"
                  required
                  value={commencementDate}
                  onChange={(e) => setCommencementDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIssueProp(null)} className="px-4 py-2 rounded-lg border text-sm">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                >
                  {actionLoading ? 'Issuing...' : 'Issue Policy & Generate Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EXECUTE 10-STEP PAYOUT ENGINE */}
      {enginePayout && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">Execute 10-Step Payout Engine</h3>
              <button onClick={() => setEnginePayout(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mb-4 p-3 rounded-lg bg-indigo-50 text-xs space-y-1">
              <div>Policy: <strong>{enginePayout.CONTRACT_NO}</strong></div>
              <div>Installment #{enginePayout.INSTALLMENT_NO} — Due: <strong>{enginePayout.DUE_DATE}</strong></div>
              <div>Approved Gross Amount: <strong className="text-indigo-700">{fmtAmt(enginePayout.GROSS_PAYOUT_AMT)}</strong></div>
            </div>
            <form onSubmit={handleExecutePayoutEngine} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Gateway / Banking Channel</label>
                <select
                  value={engineForm.gatewayChannel}
                  onChange={(e) => setEngineForm({ ...engineForm, gatewayChannel: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="BANK_EFT_GATEWAY">Bank EFT Gateway</option>
                  <option value="SWIFT_WIRE">SWIFT Wire</option>
                  <option value="ACH_DIRECT_CREDIT">ACH Direct Credit</option>
                  <option value="RTGS_INSTANT">RTGS Instant Settlement</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Bank Reference</label>
                <input
                  type="text"
                  value={engineForm.bankReference}
                  onChange={(e) => setEngineForm({ ...engineForm, bankReference: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Withholding Tax ({ccy})</label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={engineForm.taxDeducted}
                  onChange={(e) => setEngineForm({ ...engineForm, taxDeducted: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEnginePayout(null)} className="px-4 py-2 rounded-lg border text-sm">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
                >
                  {actionLoading ? 'Executing...' : 'Execute 10-Step Payout'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PAYMENT ADVICE & AUDIT RECORD */}
      {adviceAudit && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <h3 className="text-lg font-bold text-slate-900">Payment Advice &amp; Audit Record</h3>
              </div>
              <button onClick={() => setAdviceAudit(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-400 block">Advice No</span>
                <span className="font-mono font-bold text-indigo-700">{adviceAudit.ADVICE_NO}</span>
              </div>
              <div>
                <span className="text-slate-400 block">GL Voucher</span>
                <span className="font-mono font-bold text-slate-800">{adviceAudit.GL_VOUCHER_NO}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Policy / Annuitant</span>
                <span className="font-semibold">{adviceAudit.CONTRACT_NO} ({adviceAudit.ANNUITANT_NAME})</span>
              </div>
              <div>
                <span className="text-slate-400 block">Annuity Option</span>
                <span className="font-semibold">{adviceAudit.ANNUITY_OPTION}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Approved Amount</span>
                <span className="font-bold text-emerald-700">{fmtAmt(adviceAudit.APPROVED_AMOUNT)}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Next Due Date</span>
                <span className="font-semibold">{adviceAudit.NEXT_DUE_DATE || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Survival Verification</span>
                <span className="font-bold text-emerald-700">{adviceAudit.SURVIVAL_VERIF_STATUS}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Bank Gateway &amp; Ref</span>
                <span className="font-mono">{adviceAudit.GATEWAY_CHANNEL} / {adviceAudit.BANK_REFERENCE}</span>
              </div>
            </div>
            <div className="mt-3 p-3 rounded-lg bg-emerald-50 border border-emerald-100 text-xs text-emerald-900">
              <strong>Audit Trail:</strong> {adviceAudit.AUDIT_SUMMARY}
            </div>
            <div className="flex justify-end mt-4">
              <button
                onClick={() => setAdviceAudit(null)}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AnnuityLifecyclePage;
