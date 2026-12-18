import React, { useState, useEffect, useMemo } from 'react';
import { getCurrencyCode } from '../utils/currency';
import { useNavigate } from 'react-router-dom';
import {
  Sliders,
  TrendingDown,
  AlertOctagon,
  Award,
  ShieldCheck,
  Wallet,
  ChevronRight,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  X,
  Search,
  DollarSign,
  Calendar,
  FileCheck2,
  RotateCcw,
  ArrowLeft,
  Calculator
} from 'lucide-react';
import { policyService } from '../services/policyService';
import { policyServicingService } from '../services/policyServicingService';
import { PolicyInfoRecord } from '../types/policy';
import {
  PayMode,
  SurrenderValuationResult,
  PolicySurrenderRecord,
  ManualLapsePreviewResult,
  PolicyLapseRecord,
  ReinstatementCalculationResult,
  MaturityPreviewResult,
  PolicyMaturityRecord,
  PaidUpCalculationResult,
  PolicyPaidUpRecord,
  LoanEligibilityResult,
  PolicyLoanRecord
} from '../types/policyServicing';

type ServiceKey = 'surrender' | 'lapse' | 'maturity' | 'paidup' | 'loan';

const STATUS_STYLE: Record<string, string> = {
  IN_FORCE: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  APPROVED: 'bg-blue-50 text-blue-800 border-blue-200',
  PENDING_APPROVAL: 'bg-amber-50 text-amber-800 border-amber-200',
  LAPSED: 'bg-red-50 text-red-800 border-red-200',
  PAID_UP: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  SURRENDERED: 'bg-orange-50 text-orange-800 border-orange-200',
  MATURED: 'bg-purple-50 text-purple-800 border-purple-200',
  CLAIMED: 'bg-gray-100 text-gray-700 border-gray-200'
};

export const IlPolicyServicingPage: React.FC = () => {
  const navigate = useNavigate();

  // Active service (controlled via BOTH tiles AND dropdown)
  const [activeService, setActiveService] = useState<ServiceKey>('surrender');

  // Policy master list & selected policy
  const [policies, setPolicies] = useState<PolicyInfoRecord[]>([]);
  const [selectedPolNo, setSelectedPolNo] = useState<string>('');
  const [policySearch, setPolicySearch] = useState<string>('');

  // Registers (DB persisted records)
  const [surrenders, setSurrenders] = useState<PolicySurrenderRecord[]>([]);
  const [lapses, setLapses] = useState<PolicyLapseRecord[]>([]);
  const [maturities, setMaturities] = useState<PolicyMaturityRecord[]>([]);
  const [paidUps, setPaidUps] = useState<PolicyPaidUpRecord[]>([]);
  const [loans, setLoans] = useState<PolicyLoanRecord[]>([]);

  // Per-service calculated/preview state for selected policy
  const [surrenderVal, setSurrenderVal] = useState<SurrenderValuationResult | null>(null);
  const [surrenderOverride, setSurrenderOverride] = useState<boolean>(false);

  const [lapsePreview, setLapsePreview] = useState<ManualLapsePreviewResult | null>(null);
  const [lapseEffectiveDate, setLapseEffectiveDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [lapseReason, setLapseReason] = useState<string>('Non-payment of renewal premium (Manual Lapse)');
  const [lapseRemarks, setLapseRemarks] = useState<string>('');
  const [reinstatementCalc, setReinstatementCalc] = useState<ReinstatementCalculationResult | null>(null);
  const [reinstPayMode, setReinstPayMode] = useState<PayMode>('BANK_TRANSFER');
  const [reinstRef, setReinstRef] = useState<string>('');

  const [maturityPreview, setMaturityPreview] = useState<MaturityPreviewResult | null>(null);
  const [maturityDateInput, setMaturityDateInput] = useState<string>(new Date().toISOString().slice(0, 10));
  const [maturityVestedBonus, setMaturityVestedBonus] = useState<string>('');
  const [maturityTerminalBonus, setMaturityTerminalBonus] = useState<string>('');
  const [maturityRemarks, setMaturityRemarks] = useState<string>('');

  const [paidUpCalc, setPaidUpCalc] = useState<PaidUpCalculationResult | null>(null);
  const [paidUpOverride, setPaidUpOverride] = useState<boolean>(false);
  const [paidUpEffectiveDate, setPaidUpEffectiveDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [paidUpReason, setPaidUpReason] = useState<string>('Policyholder requested Reduced Paid-Up conversion');
  const [paidUpRemarks, setPaidUpRemarks] = useState<string>('');

  const [loanElig, setLoanElig] = useState<LoanEligibilityResult | null>(null);
  const [loanOverride, setLoanOverride] = useState<boolean>(false);
  const [loanAmount, setLoanAmount] = useState<number>(1000);
  const [loanRemarks, setLoanRemarks] = useState<string>('');
  const [repayModalLoan, setRepayModalLoan] = useState<PolicyLoanRecord | null>(null);
  const [repayPrincipal, setRepayPrincipal] = useState<number>(0);
  const [repayInterest, setRepayInterest] = useState<number>(0);
  const [repayPayMode, setRepayPayMode] = useState<PayMode>('BANK_TRANSFER');
  const [repayRef, setRepayRef] = useState<string>('');

  // Register filter
  const [filterRegisterByPolicy, setFilterRegisterByPolicy] = useState<boolean>(false);

  // Loading & feedback
  const [loading, setLoading] = useState<boolean>(false);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadMasterData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [polRes, surRes, lapRes, matRes, pduRes, lonRes] = await Promise.all([
        policyService.getPolicies(),
        policyServicingService.getSurrenders(),
        policyServicingService.getLapses(),
        policyServicingService.getMaturities(),
        policyServicingService.getPaidUps(),
        policyServicingService.getLoans()
      ]);
      const polList = polRes.policies || [];
      setPolicies(polList);
      setSurrenders(surRes);
      setLapses(lapRes);
      setMaturities(matRes);
      setPaidUps(pduRes);
      setLoans(lonRes);

      if (!selectedPolNo && polList.length > 0) {
        const preferred = polList.find(p => p.POL_STATUS === 'IN_FORCE') || polList[0];
        setSelectedPolNo(preferred.POL_NO);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load policy servicing data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMasterData();
  }, []);

  const selectedPolicy = useMemo(
    () => policies.find(p => p.POL_NO === selectedPolNo) || null,
    [policies, selectedPolNo]
  );

  const filteredPolicies = useMemo(() => {
    if (!policySearch.trim()) return policies;
    const q = policySearch.trim().toLowerCase();
    return policies.filter(
      p =>
        p.POL_NO.toLowerCase().includes(q) ||
        (p.PAS_NAME || '').toLowerCase().includes(q) ||
        (p.PROD_NAME || '').toLowerCase().includes(q) ||
        p.POL_STATUS.toLowerCase().includes(q)
    );
  }, [policies, policySearch]);

  // Load calculation/preview whenever selectedPolNo, activeService, or override flags change
  const refreshServicePreview = async () => {
    if (!selectedPolNo) return;
    setPreviewLoading(true);
    setError(null);
    try {
      if (activeService === 'surrender') {
        const v = await policyServicingService.checkSurrenderEligibility(selectedPolNo, surrenderOverride);
        setSurrenderVal(v);
      } else if (activeService === 'lapse') {
        const lp = await policyServicingService.previewManualLapse(selectedPolNo);
        setLapsePreview(lp);
        if (lp.polStatus === 'LAPSED') {
          try {
            const rc = await policyServicingService.calculateReinstatement(selectedPolNo);
            setReinstatementCalc(rc);
          } catch {
            setReinstatementCalc(null);
          }
        } else {
          setReinstatementCalc(null);
        }
      } else if (activeService === 'maturity') {
        const mp = await policyServicingService.previewManualMaturity(selectedPolNo);
        setMaturityPreview(mp);
        setMaturityDateInput(mp.maturityDate || new Date().toISOString().slice(0, 10));
        setMaturityVestedBonus(String(mp.vestedBonusAmount));
        setMaturityTerminalBonus(String(mp.terminalBonusAmount));
      } else if (activeService === 'paidup') {
        const pu = await policyServicingService.calculatePaidUp(selectedPolNo, paidUpOverride);
        setPaidUpCalc(pu);
      } else if (activeService === 'loan') {
        const le = await policyServicingService.checkLoanEligibility(selectedPolNo, loanOverride);
        setLoanElig(le);
        if (le.netAvailableLoanAmount > 0) {
          setLoanAmount(Math.min(5000, le.netAvailableLoanAmount));
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to compute servicing calculation');
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    refreshServicePreview();
  }, [selectedPolNo, activeService, surrenderOverride, paidUpOverride, loanOverride]);

  // =========================================================================
  // ACTION HANDLERS (ALL PERSIST TO ORACLE VIA BACKEND API)
  // =========================================================================

  // 1. Surrender Actions
  const handleCreateSurrender = async () => {
    if (!selectedPolNo) return;
    setActionLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const rec = await policyServicingService.createSurrenderRequest(selectedPolNo, surrenderOverride);
      setSuccessMsg(`Surrender Request ${rec.SURRENDER_NO} saved to database. Click "Approve & Settle" in the register below to finalize payout & GL.`);
      await loadMasterData();
      await refreshServicePreview();
    } catch (err: any) {
      setError(err.message || 'Failed to create surrender request');
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveSurrender = async (surrenderNo: string) => {
    setActionLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await policyServicingService.approveSurrender(surrenderNo, 'Approved & settled via IL Policy Servicing');
      setSuccessMsg(`Surrender ${surrenderNo} approved and settled! GL Voucher: ${res.voucherNo}. Policy updated to SURRENDERED.`);
      await loadMasterData();
      await refreshServicePreview();
    } catch (err: any) {
      setError(err.message || 'Failed to approve surrender');
    } finally {
      setActionLoading(false);
    }
  };

  // 2. Manual Lapse & Reinstatement Actions
  const handleExecuteManualLapse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolNo) return;
    setActionLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await policyServicingService.processManualLapse({
        polNo: selectedPolNo,
        effectiveDate: lapseEffectiveDate,
        reason: lapseReason,
        remarks: lapseRemarks
      });
      setSuccessMsg(res.message);
      setLapseRemarks('');
      await loadMasterData();
      await refreshServicePreview();
    } catch (err: any) {
      setError(err.message || 'Failed to execute manual lapse');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReinstate = async () => {
    if (!selectedPolNo) return;
    setActionLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await policyServicingService.reinstatePolicy(selectedPolNo, reinstPayMode, reinstRef || undefined);
      setSuccessMsg(`Policy ${selectedPolNo} reinstated to IN_FORCE! Receipt: ${res.receipt.RECEIPT_NO}, GL Voucher: ${res.voucherNo}.`);
      setReinstRef('');
      await loadMasterData();
      await refreshServicePreview();
    } catch (err: any) {
      setError(err.message || 'Failed to reinstate policy');
    } finally {
      setActionLoading(false);
    }
  };

  // 3. Manual Maturity Action
  const handleProcessManualMaturity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolNo) return;
    setActionLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await policyServicingService.processMaturitySettlement(
        selectedPolNo,
        maturityRemarks || 'Manual Maturity Benefit Settlement via Policy Servicing',
        {
          maturityDate: maturityDateInput,
          vestedBonus: maturityVestedBonus !== '' ? Number(maturityVestedBonus) : undefined,
          terminalBonus: maturityTerminalBonus !== '' ? Number(maturityTerminalBonus) : undefined
        }
      );
      setSuccessMsg(`Manual Maturity ${res.maturity.MATURITY_NO} settled! Net Payout: ${getCurrencyCode()} ${Number(res.maturity.NET_MATURITY_PAYABLE).toLocaleString()}, GL Voucher: ${res.voucherNo}.`);
      setMaturityRemarks('');
      await loadMasterData();
      await refreshServicePreview();
    } catch (err: any) {
      setError(err.message || 'Failed to settle maturity');
    } finally {
      setActionLoading(false);
    }
  };

  // 4. Paid-Up Conversion Action
  const handleProcessPaidUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolNo) return;
    setActionLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await policyServicingService.processPaidUpConversion({
        polNo: selectedPolNo,
        effectiveDate: paidUpEffectiveDate,
        reason: paidUpReason,
        remarks: paidUpRemarks,
        overrideMinYears: paidUpOverride
      });
      setSuccessMsg(res.message);
      setPaidUpRemarks('');
      await loadMasterData();
      await refreshServicePreview();
    } catch (err: any) {
      setError(err.message || 'Failed to process Paid-Up conversion');
    } finally {
      setActionLoading(false);
    }
  };

  // 5. Policy Loan Actions
  const handleDisburseLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPolNo) return;
    setActionLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await policyServicingService.disburseLoan(
        selectedPolNo,
        Number(loanAmount),
        loanRemarks || 'Policy Loan Disbursed via Policy Servicing',
        loanOverride
      );
      setSuccessMsg(`Policy Loan ${res.loan.LOAN_NO} disbursed ({getCurrencyCode()} {getCurrencyCode()} ${Number(res.loan.DISBURSED_AMOUNT).toLocaleString()}). GL Voucher: ${res.voucherNo}.`);
      setLoanRemarks('');
      await loadMasterData();
      await refreshServicePreview();
    } catch (err: any) {
      setError(err.message || 'Failed to disburse policy loan');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRepayLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayModalLoan) return;
    setActionLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await policyServicingService.repayLoan(repayModalLoan.LOAN_NO, {
        principalPaid: Number(repayPrincipal),
        interestPaid: Number(repayInterest),
        payMode: repayPayMode,
        transactionRef: repayRef || undefined
      });
      setSuccessMsg(`Repayment recorded on Loan ${repayModalLoan.LOAN_NO}. GL Voucher: ${res.voucherNo}.`);
      setRepayModalLoan(null);
      setRepayRef('');
      await loadMasterData();
      await refreshServicePreview();
    } catch (err: any) {
      setError(err.message || 'Failed to process loan repayment');
    } finally {
      setActionLoading(false);
    }
  };

  // Service Tiles Metadata
  const SERVICE_TILES: Array<{
    key: ServiceKey;
    title: string;
    subtitle: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
    activeRing: string;
    iconBg: string;
  }> = [
    {
      key: 'surrender',
      title: 'Policy Surrender',
      subtitle: 'Cash Value, Request & Settlement',
      count: surrenders.length,
      icon: TrendingDown,
      activeRing: 'border-orange-500 bg-orange-50/70 ring-2 ring-orange-500/20',
      iconBg: 'bg-orange-100 text-orange-700'
    },
    {
      key: 'lapse',
      title: 'Manual Lapse',
      subtitle: 'Manual Lapse & Policy Revival',
      count: lapses.length,
      icon: AlertOctagon,
      activeRing: 'border-red-500 bg-red-50/70 ring-2 ring-red-500/20',
      iconBg: 'bg-red-100 text-red-700'
    },
    {
      key: 'maturity',
      title: 'Manual Maturity',
      subtitle: 'Maturity Valuation & Payout',
      count: maturities.length,
      icon: Award,
      activeRing: 'border-purple-500 bg-purple-50/70 ring-2 ring-purple-500/20',
      iconBg: 'bg-purple-100 text-purple-700'
    },
    {
      key: 'paidup',
      title: 'Paid-Up Conversion',
      subtitle: 'Reduced Paid-Up SA & Reserve',
      count: paidUps.length,
      icon: ShieldCheck,
      activeRing: 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20',
      iconBg: 'bg-indigo-100 text-indigo-700'
    },
    {
      key: 'loan',
      title: 'Policy Loan',
      subtitle: 'Borrowing Limit, Disbursal & Repay',
      count: loans.length,
      icon: Wallet,
      activeRing: 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20',
      iconBg: 'bg-emerald-100 text-emerald-700'
    }
  ];

  // Filtered registers
  const visibleSurrenders = filterRegisterByPolicy && selectedPolNo ? surrenders.filter(r => r.POL_NO === selectedPolNo) : surrenders;
  const visibleLapses = filterRegisterByPolicy && selectedPolNo ? lapses.filter(r => r.POL_NO === selectedPolNo) : lapses;
  const visibleMaturities = filterRegisterByPolicy && selectedPolNo ? maturities.filter(r => r.POL_NO === selectedPolNo) : maturities;
  const visiblePaidUps = filterRegisterByPolicy && selectedPolNo ? paidUps.filter(r => r.POL_NO === selectedPolNo) : paidUps;
  const visibleLoans = filterRegisterByPolicy && selectedPolNo ? loans.filter(r => r.POL_NO === selectedPolNo) : loans;

  // Dynamic Maturity live total preview when bonuses edited
  const liveMaturityGross = useMemo(() => {
    if (!maturityPreview) return 0;
    const vb = maturityVestedBonus !== '' && !isNaN(Number(maturityVestedBonus)) ? Number(maturityVestedBonus) : maturityPreview.vestedBonusAmount;
    const tb = maturityTerminalBonus !== '' && !isNaN(Number(maturityTerminalBonus)) ? Number(maturityTerminalBonus) : maturityPreview.terminalBonusAmount;
    return Math.round((maturityPreview.basicSumAssured + vb + tb) * 100) / 100;
  }, [maturityPreview, maturityVestedBonus, maturityTerminalBonus]);

  const liveMaturityNet = useMemo(() => {
    if (!maturityPreview) return 0;
    return Math.max(0, Math.round((liveMaturityGross - maturityPreview.loanDeduction - maturityPreview.interestDeduction) * 100) / 100);
  }, [maturityPreview, liveMaturityGross]);

  return (
    <div className="space-y-6">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
            <span>Policy Administration</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-blue-600 font-semibold">Policy Servicing (Individual Life)</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2.5">
            <Sliders className="w-7 h-7 text-blue-600" />
            Individual Life Policy Servicing Console
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Unified Policy Lifecycle Transactions &bull; Surrender &bull; Manual Lapse &bull; Manual Maturity &bull; Paid-Up Conversion &bull; Policy Loans
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/policy-administration')}
            className="flex items-center gap-1.5 px-3.5 py-2 border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 rounded-lg text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Policy Management</span>
          </button>
          <button
            type="button"
            onClick={() => {
              loadMasterData();
              refreshServicePreview();
            }}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Global Alerts */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-800 rounded-xl flex items-start justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span className="font-semibold">{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-start justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{successMsg}</span>
          </div>
          <button type="button" onClick={() => setSuccessMsg(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* STEP 1: POLICY CONTEXT SELECTOR + SERVICE DROPDOWN BAR */}
      {/* ================================================================= */}
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          {/* Search filter for Policy dropdown */}
          <div className="lg:col-span-3">
            <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
              Quick Filter Policy
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search Policy No or Name..."
                value={policySearch}
                onChange={e => setPolicySearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
              />
            </div>
          </div>

          {/* Policy Dropdown */}
          <div className="lg:col-span-5">
            <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
              Select Individual Life Policy <span className="text-red-500">*</span>
            </label>
            <select
              value={selectedPolNo}
              onChange={e => {
                setSelectedPolNo(e.target.value);
                setError(null);
                setSuccessMsg(null);
              }}
              className="w-full px-3 py-2 bg-blue-50/40 border border-blue-300 rounded-lg text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- Select Policy --</option>
              {filteredPolicies.map(p => (
                <option key={p.POL_NO} value={p.POL_NO}>
                  {p.POL_NO} — {p.PAS_NAME || 'Assured'} ({p.PROD_NAME || p.POL_PROD_CODE}) [{p.POL_STATUS}]
                </option>
              ))}
            </select>
          </div>

          {/* Service Type Dropdown (Synced with the 5 Service Tiles) */}
          <div className="lg:col-span-4">
            <label className="block text-[11px] font-bold text-gray-600 uppercase tracking-wider mb-1">
              Policy Servicing Transaction
            </label>
            <select
              value={activeService}
              onChange={e => {
                setActiveService(e.target.value as ServiceKey);
                setError(null);
                setSuccessMsg(null);
              }}
              className="w-full px-3 py-2 bg-indigo-50/40 border border-indigo-300 rounded-lg text-xs font-bold text-indigo-950 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="surrender">1. Policy Surrender (Cash Value & Settlement)</option>
              <option value="lapse">2. Manual Lapse Process (& Revival)</option>
              <option value="maturity">3. Manual Maturity Process (& Payout)</option>
              <option value="paidup">4. Paid-Up Conversion (Reduced Paid-Up SA)</option>
              <option value="loan">5. Policy Loan (Disbursal & Repayment)</option>
            </select>
          </div>
        </div>

        {/* Selected Policy Summary Ribbon */}
        {selectedPolicy && (
          <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase text-gray-400 block">Policy & Status</span>
              <span className="font-mono font-bold text-gray-900 block">{selectedPolicy.POL_NO}</span>
              <span
                className={`inline-block mt-0.5 px-2 py-0.5 text-[10px] font-bold rounded-full border ${
                  STATUS_STYLE[selectedPolicy.POL_STATUS] || 'bg-gray-100 text-gray-700 border-gray-200'
                }`}
              >
                {selectedPolicy.POL_STATUS.replace(/_/g, ' ')}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-gray-400 block">Life Assured</span>
              <span className="font-semibold text-gray-900 block">{selectedPolicy.PAS_NAME || '-'}</span>
              <span className="text-[11px] text-gray-500">
                Age {selectedPolicy.PAS_AGE || '-'} &bull; {selectedPolicy.PAS_GENDER || '-'}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-gray-400 block">Product & Term</span>
              <span className="font-semibold text-gray-900 block truncate">{selectedPolicy.PROD_NAME || selectedPolicy.POL_PROD_CODE}</span>
              <span className="text-[11px] text-gray-500">
                Term {selectedPolicy.POL_TERM}y / PPT {selectedPolicy.POL_PREM_PAY_TERM}y
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-gray-400 block">Sum Assured</span>
              <span className="font-mono font-bold text-gray-900 text-sm block">
                {getCurrencyCode()} {Number(selectedPolicy.POL_SUM_ASSURED || 0).toLocaleString()}
              </span>
              <span className="text-[11px] text-gray-500">{selectedPolicy.POL_PAY_FREQ}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-gray-400 block">Inception / Maturity</span>
              <span className="font-mono text-gray-800 block">
                {selectedPolicy.POL_INCEPTION_DATE ? String(selectedPolicy.POL_INCEPTION_DATE).split('T')[0] : '-'}
              </span>
              <span className="font-mono text-purple-700 text-[11px] block">
                Mat: {selectedPolicy.POL_MATURITY_DATE ? String(selectedPolicy.POL_MATURITY_DATE).split('T')[0] : '-'}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-gray-400 block">Total Premium Paid</span>
              <span className="font-mono font-bold text-emerald-700 text-sm block">
                {getCurrencyCode()} {Number(selectedPolicy.POL_TOTAL_PREM_PAID || 0).toLocaleString()}
              </span>
              <span className="text-[11px] text-gray-500 font-mono">
                Next Due: {selectedPolicy.POL_NEXT_DUE_DATE ? String(selectedPolicy.POL_NEXT_DUE_DATE).split('T')[0] : '-'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* STEP 2: 5 INTERACTIVE SERVICE TILES */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {SERVICE_TILES.map(tile => {
          const Icon = tile.icon;
          const isActive = activeService === tile.key;
          return (
            <button
              key={tile.key}
              type="button"
              onClick={() => {
                setActiveService(tile.key);
                setError(null);
                setSuccessMsg(null);
              }}
              className={`p-4 rounded-xl border text-left transition-all flex flex-col justify-between ${
                isActive
                  ? tile.activeRing + ' shadow-sm'
                  : 'bg-white border-gray-200 hover:border-blue-300 hover:bg-gray-50/80'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className={`p-2 rounded-lg ${tile.iconBg}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white border border-gray-200 text-gray-700 font-mono">
                  {tile.count}
                </span>
              </div>
              <div>
                <div className="text-sm font-bold text-gray-900">{tile.title}</div>
                <div className="text-[11px] text-gray-500 mt-0.5 leading-snug">{tile.subtitle}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* STEP 3: ACTIVE SERVICE WORKSPACE PANEL */}
      {/* ================================================================= */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-xs p-6 space-y-6">
        {!selectedPolNo ? (
          <div className="py-10 text-center text-gray-500">
            <Sliders className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p className="font-semibold text-gray-700">Select an Individual Life Policy above to begin servicing</p>
          </div>
        ) : (
          <>
            {/* ----------------------------------------------------------- */}
            {/* SERVICE 1: POLICY SURRENDER */}
            {/* ----------------------------------------------------------- */}
            {activeService === 'surrender' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-orange-50 text-orange-600 rounded-xl">
                      <TrendingDown className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">Policy Surrender Valuation &amp; Settlement</h2>
                      <p className="text-xs text-gray-500">
                        Compute Guaranteed &amp; Special Surrender Values, deduct active loans, persist in T_POLICY_SURRENDER &amp; post GL
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-orange-800 bg-orange-50 px-3 py-1.5 rounded-lg border border-orange-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={surrenderOverride}
                      onChange={e => setSurrenderOverride(e.target.checked)}
                      className="rounded border-orange-300 text-orange-600"
                    />
                    <span>Allow Early Surrender (&lt; 2 Paid Years Override)</span>
                  </label>
                </div>

                {previewLoading ? (
                  <div className="py-8 text-center text-gray-500 text-xs">
                    <RefreshCw className="w-5 h-5 animate-spin text-orange-600 mx-auto mb-2" />
                    Calculating actuarial surrender valuation...
                  </div>
                ) : surrenderVal && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                      <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                        <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                          <span className="text-gray-500 block text-[11px]">Paid Premium Years</span>
                          <span className="font-bold text-gray-900 text-lg">{surrenderVal.paidYears} yrs</span>
                        </div>
                        <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                          <span className="text-gray-500 block text-[11px]">Total Premiums Paid</span>
                          <span className="font-mono font-bold text-gray-900 text-lg">
                            {getCurrencyCode()} {Number(surrenderVal.totalPremiumsPaid || 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                          <span className="text-gray-500 block text-[11px]">Guaranteed SV (GSV)</span>
                          <span className="font-mono font-bold text-blue-700 text-lg">
                            {getCurrencyCode()} {Number(surrenderVal.guaranteedSV || 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                          <span className="text-gray-500 block text-[11px]">Special SV (SSV incl. Bonus)</span>
                          <span className="font-mono font-bold text-indigo-700 text-lg">
                            {getCurrencyCode()} {Number(surrenderVal.specialSV || 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="p-3.5 bg-orange-50/70 rounded-xl border border-orange-200">
                          <span className="text-orange-800 block text-[11px]">Gross Surrender Value</span>
                          <span className="font-mono font-bold text-orange-900 text-lg">
                            {getCurrencyCode()} {Number(surrenderVal.grossSV || 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="p-3.5 bg-red-50/60 rounded-xl border border-red-200">
                          <span className="text-red-700 block text-[11px]">Less: Loan &amp; Interest</span>
                          <span className="font-mono font-bold text-red-700 text-lg">
                            -{getCurrencyCode()} {Number((surrenderVal.outstandingLoanPrincipal || 0) + (surrenderVal.accruedLoanInterest || 0)).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="p-5 bg-gradient-to-br from-orange-50 to-amber-50 rounded-xl border border-orange-200 flex flex-col justify-between space-y-4">
                        <div>
                          <span className="text-xs font-bold uppercase text-orange-900">Net Surrender Payout</span>
                          <div className="text-3xl font-extrabold font-mono text-orange-700 mt-1">
                            {getCurrencyCode()} {Number(surrenderVal.netPayableSV || 0).toLocaleString()}
                          </div>
                          {!surrenderVal.isEligible && (
                            <p className="text-xs text-red-700 mt-2 font-medium bg-white/80 p-2 rounded border border-red-200">
                              {surrenderVal.ineligibilityReason}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={!surrenderVal.isEligible || actionLoading}
                          onClick={handleCreateSurrender}
                          className="w-full py-2.5 px-4 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs"
                        >
                          {actionLoading ? 'Submitting Request...' : 'Create Surrender Request in DB'}
                        </button>
                      </div>
                    </div>

                    {/* Product Bonus Calculation Breakdown */}
                    <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                            Accrued Bonus Calculation (Product Setup)
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            {surrenderVal.bonusCalcMethod === 'DAILY' ? 'Daily Basis' : 'Monthly Basis'}
                            {typeof surrenderVal.bonusElapsedUnits === 'number'
                              ? ` (${surrenderVal.bonusElapsedUnits} ${surrenderVal.bonusCalcMethod === 'DAILY' ? 'days' : 'months'})`
                              : ''}
                          </span>
                        </div>
                        {surrenderVal.hasBonusConfig === false && (
                          <span className="text-[11px] text-amber-700 font-medium">
                            No bonus rates configured for this product
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="p-3 bg-white rounded-lg border border-emerald-100">
                          <span className="text-gray-500 block text-[11px]">Reversionary Bonus</span>
                          <span className="font-mono font-bold text-emerald-800 text-base">
                            {getCurrencyCode()} {Number(surrenderVal.reversionaryBonus || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="p-3 bg-white rounded-lg border border-emerald-100">
                          <span className="text-gray-500 block text-[11px]">Terminal Bonus (Pro-Rata)</span>
                          <span className="font-mono font-bold text-emerald-800 text-base">
                            {getCurrencyCode()} {Number(surrenderVal.terminalBonus || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="p-3 bg-emerald-100/70 rounded-lg border border-emerald-300">
                          <span className="text-emerald-900 font-semibold block text-[11px]">Total Accrued Bonus (Included in Gross SV)</span>
                          <span className="font-mono font-extrabold text-emerald-900 text-base">
                            {getCurrencyCode()} {Number(surrenderVal.totalAccruedBonus || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Surrenders Register */}
                <div className="pt-4 border-t border-gray-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                      Surrenders Register (T_POLICY_SURRENDER &mdash; {visibleSurrenders.length})
                    </h3>
                    <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={filterRegisterByPolicy}
                        onChange={e => setFilterRegisterByPolicy(e.target.checked)}
                        className="rounded border-gray-300"
                      />
                      <span>Filter by selected policy</span>
                    </label>
                  </div>
                  <div className="overflow-x-auto border border-gray-200 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 text-gray-700 uppercase font-semibold border-b border-gray-200">
                        <tr>
                          <th className="py-2.5 px-3">Surrender No</th>
                          <th className="py-2.5 px-3">Policy No</th>
                          <th className="py-2.5 px-3">Assured</th>
                          <th className="py-2.5 px-3">Request Date</th>
                          <th className="py-2.5 px-3 text-right">Accrued Bonus</th>
                          <th className="py-2.5 px-3 text-right">Gross SV</th>
                          <th className="py-2.5 px-3 text-right">Net Payable</th>
                          <th className="py-2.5 px-3">GL Voucher</th>
                          <th className="py-2.5 px-3 text-center">Status / Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {visibleSurrenders.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-8 text-center text-gray-400">No surrender transactions recorded.</td>
                          </tr>
                        ) : (
                          visibleSurrenders.map(s => (
                            <tr key={s.SURRENDER_ID} className="hover:bg-orange-50/20">
                              <td className="py-2.5 px-3 font-mono font-bold text-gray-900">{s.SURRENDER_NO}</td>
                              <td className="py-2.5 px-3 font-mono font-semibold text-blue-700">{s.POL_NO}</td>
                              <td className="py-2.5 px-3 text-gray-800">{s.CUSTOMER_NAME || '-'}</td>
                              <td className="py-2.5 px-3 font-mono text-gray-600">{s.REQUEST_DATE}</td>
                              <td className="py-2.5 px-3 text-right font-mono">
                                <div className="font-semibold text-emerald-700">
                                  {getCurrencyCode()} {Number(s.TOTAL_ACCRUED_BONUS || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                </div>
                                {s.BONUS_CALC_METHOD && (
                                  <div className="text-[10px] text-gray-500">
                                    {s.BONUS_CALC_METHOD}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono">{getCurrencyCode()} {Number(s.GROSS_SURRENDER_VALUE || 0).toLocaleString()}</td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold text-orange-700">{getCurrencyCode()} {Number(s.NET_PAYABLE_AMOUNT || 0).toLocaleString()}</td>
                              <td className="py-2.5 px-3 font-mono text-indigo-700">{s.GL_VOUCHER_NO || '-'}</td>
                              <td className="py-2.5 px-3 text-center">
                                {s.STATUS === 'REQUESTED' ? (
                                  <button
                                    type="button"
                                    disabled={actionLoading}
                                    onClick={() => handleApproveSurrender(s.SURRENDER_NO)}
                                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold"
                                  >
                                    Approve &amp; Settle
                                  </button>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                    {s.STATUS}
                                  </span>
                                )}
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

            {/* ----------------------------------------------------------- */}
            {/* SERVICE 2: MANUAL LAPSE PROCESS (& REINSTATEMENT) */}
            {/* ----------------------------------------------------------- */}
            {activeService === 'lapse' && (
              <div className="space-y-6">
                <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
                  <div className="p-2.5 bg-red-50 text-red-600 rounded-xl">
                    <AlertOctagon className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-gray-900">Manual Lapse Process &amp; Policy Revival</h2>
                    <p className="text-xs text-gray-500">
                      Manually transition an eligible policy to LAPSED with audit reason (stored in T_POLICY_LAPSE) or reinstate a lapsed policy
                    </p>
                  </div>
                </div>

                {previewLoading ? (
                  <div className="py-8 text-center text-gray-500 text-xs">
                    <RefreshCw className="w-5 h-5 animate-spin text-red-600 mx-auto mb-2" />
                    Checking policy lapse details...
                  </div>
                ) : lapsePreview && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Left: Lapse Status Summary */}
                    <div className="p-5 bg-gray-50 rounded-xl border border-gray-200 space-y-3 text-xs">
                      <h3 className="font-bold uppercase tracking-wider text-gray-700 border-b border-gray-200 pb-2">
                        Policy Due &amp; Grace Status
                      </h3>
                      <div className="flex justify-between py-1 border-b border-gray-100">
                        <span className="text-gray-500">Current Policy Status:</span>
                        <span className="font-bold text-gray-900">{lapsePreview.polStatus}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-gray-100">
                        <span className="text-gray-500">Next Scheduled Due Date:</span>
                        <span className="font-mono font-bold text-gray-900">{lapsePreview.nextDueDate || '-'}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-gray-100">
                        <span className="text-gray-500">Grace Period Expiry Date:</span>
                        <span className="font-mono text-gray-800">{lapsePreview.graceExpiryDate || '-'}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-gray-100">
                        <span className="text-gray-500">Days Overdue:</span>
                        <span className={`font-bold ${lapsePreview.overdueDays > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                          {lapsePreview.overdueDays} day(s)
                        </span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-gray-500">Unpaid Installment Premium:</span>
                        <span className="font-mono font-bold text-gray-900">
                          {getCurrencyCode()} {Number(lapsePreview.unpaidInstallment || 0).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* Right: Manual Lapse Execution OR Reinstatement */}
                    {lapsePreview.polStatus === 'LAPSED' && reinstatementCalc ? (
                      <div className="p-5 bg-emerald-50/70 rounded-xl border border-emerald-200 space-y-3 text-xs">
                        <h3 className="font-bold uppercase tracking-wider text-emerald-900 flex items-center gap-2 border-b border-emerald-200 pb-2">
                          <RotateCcw className="w-4 h-4 text-emerald-600" />
                          Policy is LAPSED &mdash; Reinstatement / Revival Available
                        </h3>
                        <div className="grid grid-cols-3 gap-2">
                          <div className="p-2.5 bg-white rounded-lg border border-emerald-100">
                            <span className="text-[10px] text-gray-500 block">Overdue Prem</span>
                            <span className="font-mono font-bold text-gray-900">{getCurrencyCode()} {reinstatementCalc.overduePremiumTotal.toLocaleString()}</span>
                          </div>
                          <div className="p-2.5 bg-white rounded-lg border border-emerald-100">
                            <span className="text-[10px] text-gray-500 block">Penalty Interest</span>
                            <span className="font-mono font-bold text-amber-700">{getCurrencyCode()} {reinstatementCalc.penaltyInterest.toLocaleString()}</span>
                          </div>
                          <div className="p-2.5 bg-white rounded-lg border border-emerald-100">
                            <span className="text-[10px] text-gray-500 block">Total Revival</span>
                            <span className="font-mono font-bold text-emerald-700">{getCurrencyCode()} {reinstatementCalc.totalPayableToReinstate.toLocaleString()}</span>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <select
                            value={reinstPayMode}
                            onChange={e => setReinstPayMode(e.target.value as PayMode)}
                            className="px-3 py-2 bg-white border border-emerald-200 rounded-lg text-xs font-semibold"
                          >
                            <option value="BANK_TRANSFER">BANK TRANSFER</option>
                            <option value="CASH">CASH</option>
                            <option value="CHEQUE">CHEQUE</option>
                            <option value="CARD">CARD</option>
                          </select>
                          <input
                            type="text"
                            placeholder="Revival Reference No."
                            value={reinstRef}
                            onChange={e => setReinstRef(e.target.value)}
                            className="px-3 py-2 bg-white border border-emerald-200 rounded-lg text-xs font-mono"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={handleReinstate}
                          className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs"
                        >
                          {actionLoading ? 'Reinstating...' : 'Collect Revival & Reinstate Policy to IN_FORCE'}
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleExecuteManualLapse} className="p-5 bg-red-50/50 rounded-xl border border-red-200 space-y-3 text-xs">
                        <h3 className="font-bold uppercase tracking-wider text-red-900 border-b border-red-200 pb-2">
                          Execute Manual Lapse
                        </h3>
                        {!lapsePreview.isEligible && (
                          <p className="text-red-700 bg-white p-2 rounded border border-red-200 font-medium">
                            {lapsePreview.ineligibilityReason}
                          </p>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold text-gray-700 uppercase mb-1">Effective Date</label>
                            <input
                              type="date"
                              required
                              value={lapseEffectiveDate}
                              onChange={e => setLapseEffectiveDate(e.target.value)}
                              className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-gray-700 uppercase mb-1">Lapse Reason</label>
                            <select
                              value={lapseReason}
                              onChange={e => setLapseReason(e.target.value)}
                              className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs"
                            >
                              <option value="Non-payment of renewal premium (Manual Lapse)">Non-payment of renewal premium</option>
                              <option value="Dishonored cheque / EFT bounce">Dishonored cheque / EFT bounce</option>
                              <option value="Policyholder discontinuation request">Policyholder discontinuation request</option>
                              <option value="Underwriting / Compliance Manual Lapse">Underwriting / Compliance Manual Lapse</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-gray-700 uppercase mb-1">Audit Remarks</label>
                          <input
                            type="text"
                            placeholder="Enter manual lapse authorization notes..."
                            value={lapseRemarks}
                            onChange={e => setLapseRemarks(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={!lapsePreview.isEligible || actionLoading}
                          className="w-full py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs"
                        >
                          {actionLoading ? 'Processing Manual Lapse...' : 'Execute Manual Lapse & Save to DB'}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {/* Lapse Register */}
                <div className="pt-4 border-t border-gray-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                      Policy Lapse Register (T_POLICY_LAPSE &mdash; {visibleLapses.length})
                    </h3>
                    <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={filterRegisterByPolicy}
                        onChange={e => setFilterRegisterByPolicy(e.target.checked)}
                        className="rounded border-gray-300"
                      />
                      <span>Filter by selected policy</span>
                    </label>
                  </div>
                  <div className="overflow-x-auto border border-gray-200 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 text-gray-700 uppercase font-semibold border-b border-gray-200">
                        <tr>
                          <th className="py-2.5 px-3">Lapse No</th>
                          <th className="py-2.5 px-3">Policy No</th>
                          <th className="py-2.5 px-3">Assured</th>
                          <th className="py-2.5 px-3">Effective Date</th>
                          <th className="py-2.5 px-3">Type</th>
                          <th className="py-2.5 px-3">Reason</th>
                          <th className="py-2.5 px-3 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {visibleLapses.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-gray-400">No manual lapse transactions recorded.</td>
                          </tr>
                        ) : (
                          visibleLapses.map(l => (
                            <tr key={l.LAPSE_ID} className="hover:bg-red-50/20">
                              <td className="py-2.5 px-3 font-mono font-bold text-gray-900">{l.LAPSE_NO}</td>
                              <td className="py-2.5 px-3 font-mono font-semibold text-blue-700">{l.POL_NO}</td>
                              <td className="py-2.5 px-3 text-gray-800">{l.CUSTOMER_NAME || '-'}</td>
                              <td className="py-2.5 px-3 font-mono text-gray-600">{l.EFFECTIVE_DATE}</td>
                              <td className="py-2.5 px-3 font-semibold text-gray-700">{l.LAPSE_TYPE}</td>
                              <td className="py-2.5 px-3 text-gray-700">{l.REASON || '-'}</td>
                              <td className="py-2.5 px-3 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    l.STATUS === 'REINSTATED'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-red-100 text-red-800'
                                  }`}
                                >
                                  {l.STATUS}
                                </span>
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

            {/* ----------------------------------------------------------- */}
            {/* SERVICE 3: MANUAL MATURITY PROCESS */}
            {/* ----------------------------------------------------------- */}
            {activeService === 'maturity' && (
              <div className="space-y-6">
                <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
                  <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-gray-900">Manual Maturity Processing &amp; Benefit Settlement</h2>
                    <p className="text-xs text-gray-500">
                      Calculate Sum Assured (or Paid-Up SA), Vested &amp; Terminal Bonuses, deduct active loans, persist in T_POLICY_MATURITY &amp; post GL
                    </p>
                  </div>
                </div>

                {previewLoading ? (
                  <div className="py-8 text-center text-gray-500 text-xs">
                    <RefreshCw className="w-5 h-5 animate-spin text-purple-600 mx-auto mb-2" />
                    Calculating maturity benefit valuation...
                  </div>
                ) : maturityPreview && (
                  <form onSubmit={handleProcessManualMaturity} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                        <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                          <span className="text-gray-500 block text-[11px]">Base / Paid-Up SA</span>
                          <span className="font-mono font-bold text-gray-900 text-base">
                            {getCurrencyCode()} {Number(maturityPreview.basicSumAssured || 0).toLocaleString()}
                          </span>
                        </div>
                        <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                          <span className="text-gray-500 block text-[11px]">Scheduled Maturity Date</span>
                          <span className="font-mono font-bold text-purple-700 text-base">{maturityPreview.maturityDate}</span>
                        </div>
                        <div className="p-3.5 bg-red-50/60 rounded-xl border border-red-200">
                          <span className="text-red-700 block text-[11px]">Less: Loan &amp; Interest</span>
                          <span className="font-mono font-bold text-red-700 text-base">
                            -{getCurrencyCode()} {Number((maturityPreview.loanDeduction || 0) + (maturityPreview.interestDeduction || 0)).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div>
                          <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Settlement Maturity Date</label>
                          <input
                            type="date"
                            required
                            value={maturityDateInput}
                            onChange={e => setMaturityDateInput(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Vested Bonus ({getCurrencyCode()})</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={maturityVestedBonus}
                            onChange={e => setMaturityVestedBonus(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Terminal Bonus ({getCurrencyCode()})</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={maturityTerminalBonus}
                            onChange={e => setMaturityTerminalBonus(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Manual Maturity Remarks</label>
                        <input
                          type="text"
                          placeholder="Enter maturity discharge voucher / manual processing remarks..."
                          value={maturityRemarks}
                          onChange={e => setMaturityRemarks(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs"
                        />
                      </div>
                    </div>

                    <div className="p-5 bg-gradient-to-br from-purple-50 to-indigo-50 rounded-xl border border-purple-200 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="flex justify-between text-xs text-purple-900">
                          <span>Gross Maturity Benefit:</span>
                          <span className="font-mono font-bold">{getCurrencyCode()} {liveMaturityGross.toLocaleString()}</span>
                        </div>
                        <div className="pt-2 border-t border-purple-200">
                          <span className="text-xs font-bold uppercase text-purple-900">Net Maturity Payable</span>
                          <div className="text-3xl font-extrabold font-mono text-purple-700 mt-1">
                            {getCurrencyCode()} {liveMaturityNet.toLocaleString()}
                          </div>
                        </div>
                        {!maturityPreview.isEligible && (
                          <p className="text-xs text-red-700 bg-white/80 p-2 rounded border border-red-200 font-medium">
                            {maturityPreview.ineligibilityReason}
                          </p>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={!maturityPreview.isEligible || actionLoading}
                        className="w-full py-2.5 px-4 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs"
                      >
                        {actionLoading ? 'Settling Maturity...' : 'Process Manual Maturity & Post GL'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Maturities Register */}
                <div className="pt-4 border-t border-gray-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                      Maturity Settlements Register (T_POLICY_MATURITY &mdash; {visibleMaturities.length})
                    </h3>
                    <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={filterRegisterByPolicy}
                        onChange={e => setFilterRegisterByPolicy(e.target.checked)}
                        className="rounded border-gray-300"
                      />
                      <span>Filter by selected policy</span>
                    </label>
                  </div>
                  <div className="overflow-x-auto border border-gray-200 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 text-gray-700 uppercase font-semibold border-b border-gray-200">
                        <tr>
                          <th className="py-2.5 px-3">Maturity No</th>
                          <th className="py-2.5 px-3">Policy No</th>
                          <th className="py-2.5 px-3">Assured</th>
                          <th className="py-2.5 px-3">Maturity Date</th>
                          <th className="py-2.5 px-3 text-right">Basic SA</th>
                          <th className="py-2.5 px-3 text-right">Gross Maturity</th>
                          <th className="py-2.5 px-3 text-right">Net Payable</th>
                          <th className="py-2.5 px-3">GL Voucher</th>
                          <th className="py-2.5 px-3 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {visibleMaturities.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-8 text-center text-gray-400">No maturity settlements recorded.</td>
                          </tr>
                        ) : (
                          visibleMaturities.map(m => (
                            <tr key={m.MATURITY_ID} className="hover:bg-purple-50/20">
                              <td className="py-2.5 px-3 font-mono font-bold text-gray-900">{m.MATURITY_NO}</td>
                              <td className="py-2.5 px-3 font-mono font-semibold text-blue-700">{m.POL_NO}</td>
                              <td className="py-2.5 px-3 text-gray-800">{m.CUSTOMER_NAME || '-'}</td>
                              <td className="py-2.5 px-3 font-mono text-gray-600">{m.MATURITY_DATE}</td>
                              <td className="py-2.5 px-3 text-right font-mono">{getCurrencyCode()} {Number(m.BASIC_SUM_ASSURED || 0).toLocaleString()}</td>
                              <td className="py-2.5 px-3 text-right font-mono">{getCurrencyCode()} {Number(m.GROSS_MATURITY_AMOUNT || 0).toLocaleString()}</td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold text-purple-700">{getCurrencyCode()} {Number(m.NET_MATURITY_PAYABLE || 0).toLocaleString()}</td>
                              <td className="py-2.5 px-3 font-mono text-indigo-700">{m.GL_VOUCHER_NO || '-'}</td>
                              <td className="py-2.5 px-3 text-center">
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">
                                  {m.STATUS}
                                </span>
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

            {/* ----------------------------------------------------------- */}
            {/* SERVICE 4: PAID-UP CONVERSION */}
            {/* ----------------------------------------------------------- */}
            {activeService === 'paidup' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">Paid-Up Conversion (Reduced Paid-Up Sum Assured)</h2>
                      <p className="text-xs text-gray-500">
                        Convert an active or lapsed policy to Reduced Paid-Up (no future premiums), persist in T_POLICY_PAIDUP &amp; reclassify GL reserves
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-800 bg-indigo-50 px-3 py-1.5 rounded-lg border border-indigo-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={paidUpOverride}
                      onChange={e => setPaidUpOverride(e.target.checked)}
                      className="rounded border-indigo-300 text-indigo-600"
                    />
                    <span>Allow Early Paid-Up (&lt; 2 Paid Years Override)</span>
                  </label>
                </div>

                {previewLoading ? (
                  <div className="py-8 text-center text-gray-500 text-xs">
                    <RefreshCw className="w-5 h-5 animate-spin text-indigo-600 mx-auto mb-2" />
                    Computing Reduced Paid-Up Sum Assured...
                  </div>
                ) : paidUpCalc && (
                  <form onSubmit={handleProcessPaidUp} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 space-y-4">
                      {/* Actuarial Formula Banner */}
                      <div className="p-3.5 bg-indigo-50/60 border border-indigo-200 rounded-xl text-xs flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Calculator className="w-4 h-4 text-indigo-600 shrink-0" />
                          <span className="font-mono text-indigo-950">
                            Reduced Paid-Up SA = {getCurrencyCode()} {paidUpCalc.originalSumAssured.toLocaleString()} &times; ({paidUpCalc.paidPremiumYears} / {paidUpCalc.premPayTerm} yrs) ={' '}
                            <strong>{getCurrencyCode()} {paidUpCalc.reducedPaidUpSA.toLocaleString()}</strong>
                          </span>
                        </div>
                        <span className="font-mono font-bold text-indigo-700">
                          {(paidUpCalc.paidUpRatio * 100).toFixed(1)}%
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                        <div className="p-3 bg-gray-50 rounded-xl border border-gray-200">
                          <span className="text-gray-500 block text-[11px]">Original Sum Assured</span>
                          <span className="font-mono font-bold text-gray-900 text-base">{getCurrencyCode()} {paidUpCalc.originalSumAssured.toLocaleString()}</span>
                        </div>
                        <div className="p-3 bg-gray-50 rounded-xl border border-gray-200">
                          <span className="text-gray-500 block text-[11px]">Accrued Vested Bonus</span>
                          <span className="font-mono font-bold text-emerald-700 text-base">+{getCurrencyCode()} {paidUpCalc.vestedBonus.toLocaleString()}</span>
                        </div>
                        <div className="p-3 bg-red-50/60 rounded-xl border border-red-200">
                          <span className="text-red-700 block text-[11px]">Less: Active Loan</span>
                          <span className="font-mono font-bold text-red-700 text-base">-{getCurrencyCode()} {paidUpCalc.loanDeduction.toLocaleString()}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Effective Date</label>
                          <input
                            type="date"
                            required
                            value={paidUpEffectiveDate}
                            onChange={e => setPaidUpEffectiveDate(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Conversion Reason</label>
                          <input
                            type="text"
                            value={paidUpReason}
                            onChange={e => setPaidUpReason(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Remarks</label>
                        <input
                          type="text"
                          placeholder="Enter Paid-Up endorsement / approval remarks..."
                          value={paidUpRemarks}
                          onChange={e => setPaidUpRemarks(e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs"
                        />
                      </div>
                    </div>

                    <div className="p-5 bg-gradient-to-br from-indigo-50 to-blue-50 rounded-xl border border-indigo-200 flex flex-col justify-between space-y-4">
                      <div>
                        <span className="text-xs font-bold uppercase text-indigo-900">Net Reduced Paid-Up SA</span>
                        <div className="text-3xl font-extrabold font-mono text-indigo-700 mt-1">
                          {getCurrencyCode()} {paidUpCalc.netPaidUpSA.toLocaleString()}
                        </div>
                        <p className="text-[11px] text-indigo-800 mt-1">
                          Future installment premium will be set to <strong>{getCurrencyCode()} 0.00</strong> and coverage continues until maturity.
                        </p>
                        {!paidUpCalc.isEligible && (
                          <p className="text-xs text-red-700 bg-white/80 p-2 rounded border border-red-200 font-medium mt-2">
                            {paidUpCalc.ineligibilityReason}
                          </p>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={!paidUpCalc.isEligible || actionLoading}
                        className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs"
                      >
                        {actionLoading ? 'Converting to Paid-Up...' : 'Convert Policy to PAID_UP & Save'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Paid-Up Register */}
                <div className="pt-4 border-t border-gray-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                      Paid-Up Conversions Register (T_POLICY_PAIDUP &mdash; {visiblePaidUps.length})
                    </h3>
                    <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={filterRegisterByPolicy}
                        onChange={e => setFilterRegisterByPolicy(e.target.checked)}
                        className="rounded border-gray-300"
                      />
                      <span>Filter by selected policy</span>
                    </label>
                  </div>
                  <div className="overflow-x-auto border border-gray-200 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 text-gray-700 uppercase font-semibold border-b border-gray-200">
                        <tr>
                          <th className="py-2.5 px-3">Paid-Up No</th>
                          <th className="py-2.5 px-3">Policy No</th>
                          <th className="py-2.5 px-3">Assured</th>
                          <th className="py-2.5 px-3">Effective Date</th>
                          <th className="py-2.5 px-3 text-right">Original SA</th>
                          <th className="py-2.5 px-3 text-right">Paid / PPT</th>
                          <th className="py-2.5 px-3 text-right">Net Paid-Up SA</th>
                          <th className="py-2.5 px-3">GL Voucher</th>
                          <th className="py-2.5 px-3 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {visiblePaidUps.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-8 text-center text-gray-400">No Paid-Up conversions recorded.</td>
                          </tr>
                        ) : (
                          visiblePaidUps.map(u => (
                            <tr key={u.PAIDUP_ID} className="hover:bg-indigo-50/20">
                              <td className="py-2.5 px-3 font-mono font-bold text-gray-900">{u.PAIDUP_NO}</td>
                              <td className="py-2.5 px-3 font-mono font-semibold text-blue-700">{u.POL_NO}</td>
                              <td className="py-2.5 px-3 text-gray-800">{u.CUSTOMER_NAME || '-'}</td>
                              <td className="py-2.5 px-3 font-mono text-gray-600">{u.EFFECTIVE_DATE}</td>
                              <td className="py-2.5 px-3 text-right font-mono">{getCurrencyCode()} {Number(u.ORIGINAL_SUM_ASSURED || 0).toLocaleString()}</td>
                              <td className="py-2.5 px-3 text-right font-mono text-gray-600">{u.PAID_PREMIUM_YEARS} / {u.PREM_PAY_TERM}y</td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold text-indigo-700">{getCurrencyCode()} {Number(u.NET_PAIDUP_SA || 0).toLocaleString()}</td>
                              <td className="py-2.5 px-3 font-mono text-blue-700">{u.GL_VOUCHER_NO || '-'}</td>
                              <td className="py-2.5 px-3 text-center">
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">
                                  {u.STATUS}
                                </span>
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

            {/* ----------------------------------------------------------- */}
            {/* SERVICE 5: POLICY LOAN */}
            {/* ----------------------------------------------------------- */}
            {activeService === 'loan' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                      <Wallet className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">Policy Loan Eligibility, Disbursement &amp; Repayments</h2>
                      <p className="text-xs text-gray-500">
                        Calculate borrowing capacity (80% of Surrender Value), disburse loan in T_POLICY_LOAN, record repayments &amp; post GL
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={loanOverride}
                      onChange={e => setLoanOverride(e.target.checked)}
                      className="rounded border-emerald-300 text-emerald-600"
                    />
                    <span>Allow Early Loan (&lt; 2 Paid Years Override)</span>
                  </label>
                </div>

                {previewLoading ? (
                  <div className="py-8 text-center text-gray-500 text-xs">
                    <RefreshCw className="w-5 h-5 animate-spin text-emerald-600 mx-auto mb-2" />
                    Checking policy loan eligibility...
                  </div>
                ) : loanElig && (
                  <form onSubmit={handleDisburseLoan} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div className="p-3 bg-gray-50 rounded-xl border border-gray-200">
                          <span className="text-gray-500 block text-[11px]">Surrender Value</span>
                          <span className="font-mono font-bold text-gray-900 text-base">{getCurrencyCode()} {loanElig.currentSurrenderValue.toLocaleString()}</span>
                        </div>
                        <div className="p-3 bg-gray-50 rounded-xl border border-gray-200">
                          <span className="text-gray-500 block text-[11px]">Max Loan ({loanElig.maxLoanPercentage}%)</span>
                          <span className="font-mono font-bold text-blue-700 text-base">{getCurrencyCode()} {loanElig.maxEligibleLoanAmount.toLocaleString()}</span>
                        </div>
                        <div className="p-3 bg-amber-50/70 rounded-xl border border-amber-200">
                          <span className="text-amber-800 block text-[11px]">Existing Loan</span>
                          <span className="font-mono font-bold text-amber-800 text-base">{getCurrencyCode()} {loanElig.existingLoanPrincipal.toLocaleString()}</span>
                        </div>
                        <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                          <span className="text-emerald-800 block text-[11px]">Available Limit</span>
                          <span className="font-mono font-bold text-emerald-700 text-base">{getCurrencyCode()} {loanElig.netAvailableLoanAmount.toLocaleString()}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">
                            Loan Disbursement Amount ({getCurrencyCode()})
                          </label>
                          <input
                            type="number"
                            min="1"
                            max={Math.max(1, loanElig.netAvailableLoanAmount)}
                            step="0.01"
                            required
                            value={loanAmount}
                            onChange={e => setLoanAmount(Number(e.target.value))}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Disbursement Remarks</label>
                          <input
                            type="text"
                            placeholder="Bank account / loan purpose..."
                            value={loanRemarks}
                            onChange={e => setLoanRemarks(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="p-5 bg-gradient-to-br from-emerald-50 to-teal-50 rounded-xl border border-emerald-200 flex flex-col justify-between space-y-4">
                      <div>
                        <span className="text-xs font-bold uppercase text-emerald-900">Net Borrowing Capacity</span>
                        <div className="text-3xl font-extrabold font-mono text-emerald-700 mt-1">
                          {getCurrencyCode()} {loanElig.netAvailableLoanAmount.toLocaleString()}
                        </div>
                        <p className="text-[11px] text-emerald-800 mt-1">Standard Policy Loan Interest Rate: <strong>8.5% p.a.</strong></p>
                        {!loanElig.isEligible && (
                          <p className="text-xs text-red-700 bg-white/80 p-2 rounded border border-red-200 font-medium mt-2">
                            {loanElig.ineligibilityReason}
                          </p>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={!loanElig.isEligible || actionLoading || loanAmount <= 0}
                        className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs"
                      >
                        {actionLoading ? 'Disbursing Loan...' : 'Disburse Policy Loan & Post GL'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Loans Register */}
                <div className="pt-4 border-t border-gray-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                      Policy Loans Register (T_POLICY_LOAN &mdash; {visibleLoans.length})
                    </h3>
                    <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={filterRegisterByPolicy}
                        onChange={e => setFilterRegisterByPolicy(e.target.checked)}
                        className="rounded border-gray-300"
                      />
                      <span>Filter by selected policy</span>
                    </label>
                  </div>
                  <div className="overflow-x-auto border border-gray-200 rounded-xl">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 text-gray-700 uppercase font-semibold border-b border-gray-200">
                        <tr>
                          <th className="py-2.5 px-3">Loan No</th>
                          <th className="py-2.5 px-3">Policy No</th>
                          <th className="py-2.5 px-3">Assured</th>
                          <th className="py-2.5 px-3">Loan Date</th>
                          <th className="py-2.5 px-3 text-right">Disbursed</th>
                          <th className="py-2.5 px-3 text-right">Outstanding</th>
                          <th className="py-2.5 px-3">GL Voucher</th>
                          <th className="py-2.5 px-3 text-center">Status / Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {visibleLoans.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-gray-400">No policy loans disbursed.</td>
                          </tr>
                        ) : (
                          visibleLoans.map(ln => (
                            <tr key={ln.LOAN_ID} className="hover:bg-emerald-50/20">
                              <td className="py-2.5 px-3 font-mono font-bold text-gray-900">{ln.LOAN_NO}</td>
                              <td className="py-2.5 px-3 font-mono font-semibold text-blue-700">{ln.POL_NO}</td>
                              <td className="py-2.5 px-3 text-gray-800">{ln.CUSTOMER_NAME || '-'}</td>
                              <td className="py-2.5 px-3 font-mono text-gray-600">{ln.LOAN_DATE}</td>
                              <td className="py-2.5 px-3 text-right font-mono">{getCurrencyCode()} {Number(ln.DISBURSED_AMOUNT || 0).toLocaleString()}</td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-700">{getCurrencyCode()} {Number(ln.OUTSTANDING_PRINCIPAL || 0).toLocaleString()}</td>
                              <td className="py-2.5 px-3 font-mono text-indigo-700">{ln.GL_VOUCHER_NO || '-'}</td>
                              <td className="py-2.5 px-3 text-center">
                                {ln.STATUS === 'ACTIVE' ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRepayModalLoan(ln);
                                      setRepayPrincipal(Number(ln.OUTSTANDING_PRINCIPAL || 0));
                                      setRepayInterest(Number(ln.ACCRUED_INTEREST || 0));
                                    }}
                                    className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-bold"
                                  >
                                    Repay
                                  </button>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                    {ln.STATUS}
                                  </span>
                                )}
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
          </>
        )}
      </div>

      {/* Loan Repayment Modal */}
      {repayModalLoan && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRepayLoan}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-gray-200"
          >
            <div className="bg-gradient-to-r from-emerald-800 to-teal-800 px-5 py-4 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold font-mono">Loan Repayment &mdash; {repayModalLoan.LOAN_NO}</h3>
                <p className="text-[11px] text-emerald-100">Policy: {repayModalLoan.POL_NO}</p>
              </div>
              <button type="button" onClick={() => setRepayModalLoan(null)} className="text-white/80 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Principal Paid ({getCurrencyCode()})</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={repayPrincipal}
                  onChange={e => setRepayPrincipal(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Interest Paid ({getCurrencyCode()})</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={repayInterest}
                  onChange={e => setRepayInterest(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Pay Mode</label>
                  <select
                    value={repayPayMode}
                    onChange={e => setRepayPayMode(e.target.value as PayMode)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg font-semibold"
                  >
                    <option value="BANK_TRANSFER">BANK TRANSFER</option>
                    <option value="CASH">CASH</option>
                    <option value="CHEQUE">CHEQUE</option>
                    <option value="CARD">CARD</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 uppercase mb-1">Reference No</label>
                  <input
                    type="text"
                    placeholder="Ref #"
                    value={repayRef}
                    onChange={e => setRepayRef(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono"
                  />
                </div>
              </div>
            </div>
            <div className="px-5 py-3 bg-gray-50 border-t border-gray-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRepayModalLoan(null)}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold"
              >
                {actionLoading ? 'Posting...' : 'Confirm Repayment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default IlPolicyServicingPage;
