import React, { useState, useEffect, useMemo } from 'react';
import { getCurrencyCode } from '../utils/currency';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/AuthContext';
import {
  FileText,
  Plus,
  Search,
  RefreshCw,
  Edit3,
  Copy,
  Trash2,
  CheckCircle,
  XCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Save,
  ShieldCheck,
  User,
  Users,
  ShieldAlert,
  Calculator,
  Percent,
  Layers,
  Clock,
  Send,
  FileCheck2,
  DollarSign,
  ChevronRight,
  Check,
  X,
  Info,
  Calendar,
  Activity,
  HeartPulse,
  HeartHandshake,
  ArrowUpRight,
  FileSpreadsheet,
  Receipt,
  Eye,
  Building2
} from 'lucide-react';
import { proposalService } from '../services/proposalService';
import { policyService } from '../services/policyService';
import { productService } from '../services/productService';
import { agencyService } from '../services/agencyService';
import { customerService } from '../services/customerService';
import { reinsuranceService } from '../services/reinsuranceService';
import { RiTreatyMasterRecord } from '../types/reinsurance';
import { CustomerListItem } from '../types/customer';
import {
  ProposalInfoItem,
  ProposalDetail,
  ProposalFormData,
  ProposalStatus,
  PaymentFrequency,
  TariffRateCalculationResult,
  ProposalRider,
  ProposalDiscLoad,
  ProposalBeneficiary,
  ProposalExclusion,
  MopCodeOption
} from '../types/proposal';
import { ProductItem, ProdCoverItem } from '../types/product';
import { ProposalMedicalGridStep } from '../components/ProposalMedicalGridStep';
import { AgencyCommissionStep, PendingProposalCommissionSelection } from '../components/AgencyCommissionStep';
import { EndowmentBenefitIllustrationPanel } from '../components/EndowmentBenefitIllustrationPanel';
import { VulBenefitIllustrationPanel } from '../components/VulBenefitIllustrationPanel';
import { TablePagination, usePagination } from '../components/TablePagination';

const STATUS_BADGES: Record<ProposalStatus, { bg: string; text: string; border: string }> = {
  DRAFT: { bg: 'bg-gray-100', text: 'text-gray-700', border: 'border-gray-200' },
  SUBMITTED: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  UNDERWRITING: { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
  APPROVED: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  REJECTED: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200' },
  REWORK: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  CONVERTED: { bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200' }
};

const STEPS = [
  { id: 1, title: 'Plan & Product', subtitle: 'Terms & SA', icon: Layers },
  { id: 2, title: 'Life Assured', subtitle: 'Personal & Health', icon: User },
  { id: 3, title: 'Rider Covers', subtitle: 'Optional Benefits', icon: ShieldCheck },
  { id: 4, title: 'Discounts & Loadings', subtitle: 'Underwriting Adjustments', icon: Percent },
  { id: 5, title: 'Medical Grid', subtitle: 'Exam & Docs', icon: HeartPulse },
  { id: 6, title: 'Beneficiaries', subtitle: 'Nominees & Shares', icon: Users },
  { id: 7, title: 'Exclusions', subtitle: 'Policy Clauses', icon: ShieldAlert },
  { id: 8, title: 'Premium Summary', subtitle: 'Actuarial Calculation', icon: Calculator },
  { id: 9, title: 'Agency & Commission', subtitle: 'Agent / Broker & Hierarchy', icon: Building2 },
  { id: 10, title: 'Workflow & UW', subtitle: 'Approvals & Audit', icon: FileCheck2 }
];

const emptyFormData: ProposalFormData = {
  info: {
    PROP_PROD_CODE: '',
    PROP_PLAN_TYPE: 'TERM',
    PROP_TERM: 20,
    PROP_PREM_PAY_TERM: 20,
    PROP_SUM_ASSURED: 1000000,
    PROP_PAY_FREQ: 'ANNUAL',
    PROP_MOP: 'Y',
    RI_TREATY_ID: null,
    RI_TREATY_CODE: null
  },
  assured: {
    CUST_CODE: '',
    PAS_NAME: '',
    PAS_DOB: '1995-01-01',
    PAS_AGE: 30,
    PAS_GENDER: 'M',
    PAS_OCCUPATION: 'Software Engineer',
    PAS_ANN_INCOME: 750000,
    PAS_ID_TYPE: 'NATIONAL_ID',
    PAS_ID_NO: '',
    PAS_MOBILE: '',
    PAS_EMAIL: '',
    PAS_ADDRESS: '',
    PAS_SMOKER_YN: 'N',
    PAS_HIV_YN: 'N',
    PAS_HEIGHT_CM: 175,
    PAS_WEIGHT_KG: 70,
    PAS_BMI: 22.9,
    PAS_MEDICAL_HISTORY: 'No significant past medical conditions.',
    PAS_PAYROLL_CODE: ''
  },
  riders: [],
  discLoads: [],
  beneficiaries: [],
  exclusions: [
    {
      PEX_CODE: 'EX_SUICIDE',
      PEX_DESC: 'Suicide Exclusion Clause: No benefit payable in case of suicide within first 12 months from policy inception.',
      PEX_REASON: 'Standard Statutory Clause'
    },
    {
      PEX_CODE: 'EX_HAZARD',
      PEX_DESC: 'Hazardous Activities: Death arising from extreme sports or private aviation excluded unless endorsed.',
      PEX_REASON: 'Underwriting Standard'
    }
  ],
  premiumSummary: {
    PPS_MTH_CODE: '',
    PPS_BASE_RATE: 0,
    PPS_BASIC_SUM_ASSURED: 0,
    PPS_BASIC_PREMIUM: 0,
    PPS_TOTAL_RIDER_PREMIUM: 0,
    PPS_TOTAL_LOADING: 0,
    PPS_TOTAL_DISCOUNT: 0,
    PPS_NET_ANNUAL_PREM: 0,
    PPS_MODAL_FACTOR: 1.0,
    PPS_INSTALLMENT_PREM: 0,
    PPS_TAX_AMOUNT: 0,
    PPS_TOTAL_PAYABLE: 0
  }
};

export const ProposalPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const fromWorkbasket = searchParams.get('from') === 'workbasket';
  const { user } = useAuth();
  const userGroup = (user?.userGroup || 'ADMIN').toUpperCase();
  const isDEUser = userGroup === 'DEUSER' || userGroup === 'ADMIN';
  const isUWUser = userGroup === 'UWUSER' || userGroup === 'UWMGR' || userGroup === 'ADMIN';
  const isUWMgr = userGroup === 'UWMGR' || userGroup === 'POLICY_ADMIN' || userGroup === 'ADMIN';

  // Customer Master Lookup for Step 2 (Life Assured auto-fill via SP_GET_CUSTOMER_FOR_PROPOSAL)
  const [customerOptions, setCustomerOptions] = useState<CustomerListItem[]>([]);
  const [riTreaties, setRiTreaties] = useState<RiTreatyMasterRecord[]>([]);
  const [isProcessingRi, setIsProcessingRi] = useState<boolean>(false);
  const [customerCodeLookup, setCustomerCodeLookup] = useState<string>('');
  const [fetchingCustomer, setFetchingCustomer] = useState<boolean>(false);
  const [customerLookupMsg, setCustomerLookupMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    customerService.getCustomers().then((res) => {
      if (res.success) setCustomerOptions(res.customers || []);
    }).catch(() => { });
    reinsuranceService.listTreaties().then((list) => {
      setRiTreaties((list || []).filter((t) => t.TREATY_STATUS === 'ACTIVE'));
    }).catch(() => { });
  }, []);

  const handleProposalRiApproval = async (decision: 'APPROVE' | 'REJECT') => {
    if (!editingPropNo) return;
    const remarks = window.prompt(
      `Enter Reinsurance (RI) ${decision === 'APPROVE' ? 'Approval' : 'Rejection'} remarks for Proposal ${editingPropNo}:`,
      decision === 'APPROVE' ? 'RI Treaty allocation approved' : 'RI Treaty allocation rejected'
    );
    if (remarks === null) return;
    setIsProcessingRi(true);
    setFeedback(null);
    try {
      const res = await proposalService.processRiApproval(editingPropNo, decision, remarks);
      setProposalDetail(res.proposal);
      await loadProposals();
      setFeedback({ type: 'success', message: res.message });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'RI approval failed' });
    } finally {
      setIsProcessingRi(false);
    }
  };

  const handleFetchCustomerForProposal = async (codeOverride?: string) => {
    const code = (codeOverride ?? customerCodeLookup).trim().toUpperCase();
    if (!code) {
      setCustomerLookupMsg({ type: 'error', text: 'Please enter or select a Customer Code.' });
      return;
    }
    setFetchingCustomer(true);
    setCustomerLookupMsg(null);
    try {
      const res = await customerService.getCustomerForProposal(code);
      if (!res.success || !res.assured) {
        setCustomerLookupMsg({ type: 'error', text: res.message || `Customer '${code}' not found.` });
        return;
      }
      const a = res.assured;
      setCustomerCodeLookup(a.customerCode);
      setFormData((prev) => ({
        ...prev,
        assured: {
          ...prev.assured,
          CUST_CODE: a.customerCode,
          PAS_NAME: a.fullName || prev.assured.PAS_NAME,
          PAS_DOB: a.dob || prev.assured.PAS_DOB,
          PAS_AGE: a.age ?? prev.assured.PAS_AGE,
          PAS_GENDER: a.gender || prev.assured.PAS_GENDER,
          PAS_OCCUPATION: a.occupation || prev.assured.PAS_OCCUPATION,
          PAS_ANN_INCOME: a.annualIncome || prev.assured.PAS_ANN_INCOME,
          PAS_ID_TYPE: a.idType || prev.assured.PAS_ID_TYPE,
          PAS_ID_NO: a.idNo || prev.assured.PAS_ID_NO,
          PAS_MOBILE: a.mobile || prev.assured.PAS_MOBILE,
          PAS_EMAIL: a.email || prev.assured.PAS_EMAIL,
          PAS_ADDRESS: a.address || prev.assured.PAS_ADDRESS
        }
      }));
      setCustomerLookupMsg({
        type: 'success',
        text: `Loaded '${a.fullName}' (${a.customerCode}) — Age ${a.age}, KYC: ${a.kycStatus}.`
      });
    } finally {
      setFetchingCustomer(false);
    }
  };

  // Role permissions per workflow rules:
  // DEUSER: Proposal data entry & submit for verification
  // UWUSER: Underwriting assessment & proposal approval
  // UWMGR: First premium collection, policy conversion & policy approval
  const canSubmit = isDEUser || userGroup === 'UWUSER';
  const canApproveProposal = isUWUser;
  const canConvertPolicy = isUWMgr;

  // Page mode: 'list' | 'stepper'
  const [pageMode, setPageMode] = useState<'list' | 'stepper'>('list');
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [editingPropNo, setEditingPropNo] = useState<string | null>(null);

  // Data states
  const [proposals, setProposals] = useState<ProposalInfoItem[]>([]);
  const proposalPagination = usePagination(proposals, 10);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [productRiders, setProductRiders] = useState<ProdCoverItem[]>([]);
  const [loadingProductRiders, setLoadingProductRiders] = useState<boolean>(false);
  const [mopOptions, setMopOptions] = useState<MopCodeOption[]>([]);
  const [proposalDetail, setProposalDetail] = useState<ProposalDetail | null>(null);

  // Immutability: Proposals can ONLY be edited when in DRAFT or REWORK status
  const isReadOnly = Boolean(
    editingPropNo &&
    proposalDetail &&
    proposalDetail.info.PROP_STATUS !== 'DRAFT' &&
    proposalDetail.info.PROP_STATUS !== 'REWORK'
  );

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isDetailLoading, setIsDetailLoading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [pendingComm, setPendingComm] = useState<PendingProposalCommissionSelection | null>(null);
  const [isCalculating, setIsCalculating] = useState<boolean>(false);
  const [tariffRatePer, setTariffRatePer] = useState<number>(1000);
  const [isConverting, setIsConverting] = useState<boolean>(false);
  const [convertedPolicyNo, setConvertedPolicyNo] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Form State
  const [formData, setFormData] = useState<ProposalFormData>(emptyFormData);
  const [uwComments, setUwComments] = useState<string>('');

  // Status feedback
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  // Load master lookups: Products, Covers and MOP Codes
  useEffect(() => {
    const loadMasters = async () => {
      try {
        const [prodRes, mopRes] = await Promise.all([
          productService.getProducts(),
          proposalService.getMopCodes().catch(() => ({ success: true, count: 0, options: [] }))
        ]);
        if (prodRes.success && prodRes.products) {
          setProducts(prodRes.products);
          if (!formData.info.PROP_PROD_CODE && prodRes.products.length > 0) {
            setFormData(prev => ({
              ...prev,
              info: { ...prev.info, PROP_PROD_CODE: prodRes.products![0].PROD_CODE }
            }));
          }
        }
        if (mopRes.success && mopRes.options) {
          setMopOptions(mopRes.options);
        }
      } catch (err) {
        console.error('Error loading product/cover/MOP masters:', err);
      }
    };
    loadMasters();
  }, []);

  // Load Proposals Register
  const loadProposals = async () => {
    setIsLoading(true);
    try {
      const data = await proposalService.getProposals(
        statusFilter === 'ALL' ? undefined : statusFilter,
        searchTerm
      );
      if (data.success && data.proposals) {
        setProposals(data.proposals);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to load proposals' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (pageMode === 'list') {
      loadProposals();
    }
  }, [statusFilter, searchTerm, pageMode]);

  // Auto-open a specific proposal when redirected from Workbasket or deep-link (?propNo=...&step=9)
  useEffect(() => {
    const propNoParam = searchParams.get('propNo');
    if (propNoParam && propNoParam !== editingPropNo) {
      const stepParam = Number(searchParams.get('step'));
      const targetStep = !isNaN(stepParam) && stepParam >= 1 && stepParam <= 9 ? stepParam : 9;
      handleOpenEdit(propNoParam, targetStep);
    }
  }, [searchParams]);

  // Statistics
  const metrics = useMemo(() => {
    const total = proposals.length;
    const submitted = proposals.filter(p => p.PROP_STATUS === 'SUBMITTED').length;
    const underwriting = proposals.filter(p => p.PROP_STATUS === 'UNDERWRITING').length;
    const approved = proposals.filter(p => p.PROP_STATUS === 'APPROVED').length;
    return { total, submitted, underwriting, approved };
  }, [proposals]);

  // Calculate Rider Sum Assured as (Policy SA * MTBL_COVER.COVER_SA_PERC / 100)
  const calcRiderSaFromPolicy = (policySa: number, coverSaPerc?: number | null): number => {
    const sa = Number(policySa) || 0;
    const pct =
      coverSaPerc !== null && coverSaPerc !== undefined && Number(coverSaPerc) > 0
        ? Number(coverSaPerc)
        : 100;
    return Math.round(((sa * pct) / 100) * 100) / 100;
  };

  // Calculate Rider Premium using Rate & RatePer from M_LIFE_TARIFF_HEAD / M_LIFE_TARIFF_DETAIL
  const calcRiderPremium = (sa: number, rate: number, ratePer: number): number => {
    const r = Number(rate) || 0;
    const rp = Number(ratePer) || 1000;
    if (rp === 1) return Math.round((r / rp) * 100) / 100;
    return Math.round(((Number(sa) / rp) * r) * 100) / 100;
  };

  // Fetch exact live Rate & RatePer for attached riders from M_LIFE_TARIFF_HEAD / M_LIFE_TARIFF_DETAIL
  const refreshRiderTariffRates = async (
    prodCode: string,
    ridersList: ProposalRider[],
    age: number,
    term: number,
    gender: 'M' | 'F' | 'O',
    sumAssured: number,
    payFreq: PaymentFrequency
  ) => {
    if (!prodCode || !ridersList || ridersList.length === 0) return;
    try {
      const res = await proposalService.calculateTariff({
        prodCode,
        age,
        term,
        gender,
        sumAssured,
        payFreq,
        riders: ridersList.map(r => ({ riderCode: r.PRD_RIDER_CODE, sumAssured: r.PRD_SUM_ASSURED })),
        discLoads: []
      });
      if (res.success && res.calculation?.riders) {
        const riderMap = new Map(res.calculation.riders.map(r => [r.riderCode.toUpperCase(), r]));
        setFormData(prev => ({
          ...prev,
          riders: prev.riders.map(r => {
            const calc = riderMap.get(r.PRD_RIDER_CODE.toUpperCase());
            return calc
              ? {
                ...r,
                PRD_RATE: calc.rate,
                PRD_RATE_PER: calc.ratePer ?? r.PRD_RATE_PER ?? 1000,
                PRD_PREMIUM: calc.premium
              }
              : r;
          })
        }));
      }
    } catch {
      // Keep tariff head default rate/ratePer if age/term band not yet entered
    }
  };

  // Fetch configured riders for a product from Product Configuration (MTBL_PROD_COVER)
  // and optionally auto-default riders marked Default or Mandatory
  const loadProductRiders = async (prodCode: string, applyDefaults: boolean, baseSumAssured?: number) => {
    if (!prodCode) {
      setProductRiders([]);
      if (applyDefaults) setFormData(prev => ({ ...prev, riders: [] }));
      return;
    }
    setLoadingProductRiders(true);
    try {
      const res = await productService.getProductByCode(prodCode);
      const allProdCovers: ProdCoverItem[] = res.success && res.product?.covers ? res.product.covers : [];
      // Exclude Basic/Main Death cover ('D' or 'B'); keep only Rider / Additional covers
      const configuredRiders = allProdCovers.filter(c => {
        const t = String(c.COVER_TYPE || '').toUpperCase();
        return t !== 'D' && t !== 'B';
      });
      setProductRiders(configuredRiders);

      if (applyDefaults) {
        const saRef = Number(baseSumAssured ?? formData.info.PROP_SUM_ASSURED) || 0;

        const defaulted: ProposalRider[] = configuredRiders
          .filter(c => c.MPC_DEFAULT_YN === 'Y' || c.MPC_MANDATORY_YN === 'Y')
          .map(c => {
            const riderSa = calcRiderSaFromPolicy(saRef, c.COVER_SA_PERC);
            const rate = Number(c.TARIFF_DEFAULT_RATE ?? 0);
            const ratePer = Number(c.TARIFF_RATE_PER ?? 1000);
            const prem = calcRiderPremium(riderSa, rate, ratePer);
            return {
              PRD_RIDER_CODE: c.MPC_COVER_CODE,
              PRD_RIDER_NAME: c.COVER_DESC || c.MPC_COVER_CODE,
              PRD_SUM_ASSURED: riderSa,
              PRD_RATE: rate,
              PRD_RATE_PER: ratePer,
              PRD_PREMIUM: prem
            };
          });

        setFormData(prev => ({ ...prev, riders: defaulted }));
        if (defaulted.length > 0) {
          refreshRiderTariffRates(
            prodCode,
            defaulted,
            formData.assured.PAS_AGE,
            formData.info.PROP_TERM,
            formData.assured.PAS_GENDER,
            saRef,
            formData.info.PROP_PAY_FREQ
          );
        }
      } else {
        // Hydrate PRD_RATE_PER from tariff head on existing saved proposals
        const cfgMap = new Map(configuredRiders.map(c => [c.MPC_COVER_CODE.toUpperCase(), c]));
        setFormData(prev => ({
          ...prev,
          riders: prev.riders.map(r => {
            const cfg = cfgMap.get(r.PRD_RIDER_CODE.toUpperCase());
            return {
              ...r,
              PRD_RATE_PER: r.PRD_RATE_PER ?? (cfg?.TARIFF_RATE_PER ? Number(cfg.TARIFF_RATE_PER) : 1000)
            };
          })
        }));
      }
    } catch (err) {
      console.error('Failed to load configured riders for product:', prodCode, err);
      setProductRiders([]);
    } finally {
      setLoadingProductRiders(false);
    }
  };

  // Auto-sync live rider rates from M_LIFE_TARIFF_HEAD / M_LIFE_TARIFF_DETAIL when entering Step 3
  useEffect(() => {
    if (pageMode === 'stepper' && currentStep === 3 && formData.info.PROP_PROD_CODE && formData.riders.length > 0) {
      refreshRiderTariffRates(
        formData.info.PROP_PROD_CODE,
        formData.riders,
        formData.assured.PAS_AGE,
        formData.info.PROP_TERM,
        formData.assured.PAS_GENDER,
        formData.info.PROP_SUM_ASSURED,
        formData.info.PROP_PAY_FREQ
      );
    }
  }, [currentStep, pageMode, formData.info.PROP_PROD_CODE, formData.assured.PAS_AGE, formData.assured.PAS_GENDER, formData.info.PROP_TERM]);

  // Handle open create
  const handleOpenCreate = () => {
    const defaultProd = products.length > 0 ? products[0].PROD_CODE : 'TRM01';
    setFormData({
      ...emptyFormData,
      info: { ...emptyFormData.info, PROP_PROD_CODE: defaultProd }
    });
    setEditingPropNo(null);
    setProposalDetail(null);
    setCurrentStep(1);
    setFeedback(null);
    setPageMode('stepper');
    loadProductRiders(defaultProd, true, emptyFormData.info.PROP_SUM_ASSURED);
  };

  // Copy Proposal Modal State
  const [copySourcePropNo, setCopySourcePropNo] = useState<string | null>(null);
  const [copyMode, setCopyMode] = useState<'SAME_CUSTOMER' | 'ANOTHER_CUSTOMER'>('SAME_CUSTOMER');
  const [copyTargetCustCode, setCopyTargetCustCode] = useState<string>('');
  const [copyIncludeBeneficiaries, setCopyIncludeBeneficiaries] = useState<boolean>(true);
  const [isCopying, setIsCopying] = useState<boolean>(false);

  const handleOpenCopyDialog = (propNo: string) => {
    setCopySourcePropNo(propNo);
    setCopyMode('SAME_CUSTOMER');
    setCopyTargetCustCode('');
    setCopyIncludeBeneficiaries(true);
  };

  const handleConfirmCopyProposal = async () => {
    if (!copySourcePropNo) return;
    setIsCopying(true);
    setFeedback(null);
    try {
      const res = await proposalService.copyProposal(copySourcePropNo, {
        copyMode,
        targetCustomerCode: copyMode === 'ANOTHER_CUSTOMER' ? copyTargetCustCode || undefined : undefined,
        copyBeneficiaries: copyIncludeBeneficiaries
      });
      const newPropNo = res.proposal.info.PROP_NO;
      setCopySourcePropNo(null);
      await loadProposals();
      // Open the newly copied DRAFT proposal immediately (Step 1 for same customer, Step 2 Life Assured for another customer)
      await handleOpenEdit(newPropNo, copyMode === 'ANOTHER_CUSTOMER' ? 2 : 1);
      setFeedback({
        type: 'success',
        message: `Proposal copied from ${copySourcePropNo} into new Draft Proposal ${newPropNo}.`
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to copy proposal' });
    } finally {
      setIsCopying(false);
    }
  };

  // Handle open edit
  const handleOpenEdit = async (propNo: string, startStep: number = 1) => {
    setIsDetailLoading(true);
    setFeedback(null);
    try {
      const res = await proposalService.getProposalById(propNo);
      if (res.success && res.proposal) {
        const p = res.proposal;
        setProposalDetail(p);
        setFormData({
          info: {
            PROP_PROD_CODE: p.info.PROP_PROD_CODE,
            PROP_PLAN_TYPE: p.info.PROP_PLAN_TYPE,
            PROP_TERM: p.info.PROP_TERM,
            PROP_PREM_PAY_TERM: p.info.PROP_PREM_PAY_TERM,
            PROP_SUM_ASSURED: p.info.PROP_SUM_ASSURED,
            PROP_PAY_FREQ: p.info.PROP_PAY_FREQ,
            PROP_MOP: p.info.PROP_MOP || 'Y',
            RI_TREATY_ID: p.info.RI_TREATY_ID ?? null,
            RI_TREATY_CODE: p.info.RI_TREATY_CODE || null
          },
          assured: {
            ...p.assured,
            PAS_DOB: p.assured.PAS_DOB ? p.assured.PAS_DOB.split('T')[0] : '1995-01-01'
          },
          riders: p.riders || [],
          discLoads: p.discLoads || [],
          beneficiaries: p.beneficiaries || [],
          exclusions: p.exclusions || [],
          premiumSummary: p.premiumSummary || emptyFormData.premiumSummary
        });
        setEditingPropNo(propNo);
        setCurrentStep(startStep);
        setPageMode('stepper');
        loadProductRiders(p.info.PROP_PROD_CODE, false);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to load proposal details' });
    } finally {
      setIsDetailLoading(false);
    }
  };

  // BMI Auto Calculator
  const handleHeightWeightChange = (heightCm?: number, weightKg?: number) => {
    const h = heightCm !== undefined ? heightCm : formData.assured.PAS_HEIGHT_CM;
    const w = weightKg !== undefined ? weightKg : formData.assured.PAS_WEIGHT_KG;
    let computedBmi: number | null = null;
    if (h && w && h > 0) {
      const hM = h / 100;
      computedBmi = Math.round((w / (hM * hM)) * 10) / 10;
    }
    setFormData(prev => ({
      ...prev,
      assured: {
        ...prev.assured,
        PAS_HEIGHT_CM: h ?? null,
        PAS_WEIGHT_KG: w ?? null,
        PAS_BMI: computedBmi
      }
    }));
  };

  // Auto Age Calculator from DOB
  const handleDobChange = (dob: string) => {
    let age = formData.assured.PAS_AGE;
    if (dob) {
      const birthDate = new Date(dob);
      const today = new Date();
      let calculatedAge = today.getFullYear() - birthDate.getFullYear();
      const m = today.getMonth() - birthDate.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
        calculatedAge--;
      }
      age = Math.max(0, calculatedAge);
    }
    setFormData(prev => ({
      ...prev,
      assured: { ...prev.assured, PAS_DOB: dob, PAS_AGE: age }
    }));
  };

  // Add / Remove Rider (strictly from configured riders for the selected product)
  const handleAddRider = (coverCode: string) => {
    const configured = productRiders.find(c => c.MPC_COVER_CODE === coverCode);
    if (!configured) {
      setFeedback({ type: 'error', message: `Rider '${coverCode}' is not configured for product ${formData.info.PROP_PROD_CODE}.` });
      return;
    }

    if (formData.riders.some(r => r.PRD_RIDER_CODE === coverCode)) {
      setFeedback({ type: 'info', message: `Rider ${configured.COVER_DESC || coverCode} is already attached.` });
      return;
    }

    const defaultSa = calcRiderSaFromPolicy(formData.info.PROP_SUM_ASSURED, configured.COVER_SA_PERC);
    const rate = Number(configured.TARIFF_DEFAULT_RATE ?? 0);
    const ratePer = Number(configured.TARIFF_RATE_PER ?? 1000);
    const premium = calcRiderPremium(defaultSa, rate, ratePer);

    const newRider: ProposalRider = {
      PRD_RIDER_CODE: configured.MPC_COVER_CODE,
      PRD_RIDER_NAME: configured.COVER_DESC || configured.MPC_COVER_CODE,
      PRD_SUM_ASSURED: defaultSa,
      PRD_RATE: rate,
      PRD_RATE_PER: ratePer,
      PRD_PREMIUM: premium
    };

    const nextRiders = [...formData.riders, newRider];
    setFormData(prev => ({ ...prev, riders: nextRiders }));
    refreshRiderTariffRates(
      formData.info.PROP_PROD_CODE,
      nextRiders,
      formData.assured.PAS_AGE,
      formData.info.PROP_TERM,
      formData.assured.PAS_GENDER,
      formData.info.PROP_SUM_ASSURED,
      formData.info.PROP_PAY_FREQ
    );
  };

  const handleRemoveRider = (index: number) => {
    const target = formData.riders[index];
    const cfg = productRiders.find(c => c.MPC_COVER_CODE === target?.PRD_RIDER_CODE);
    if (cfg?.MPC_MANDATORY_YN === 'Y') {
      setFeedback({
        type: 'info',
        message: `Rider '${target.PRD_RIDER_NAME}' is mandatory for product ${formData.info.PROP_PROD_CODE} and cannot be removed.`
      });
      return;
    }
    setFormData(prev => ({
      ...prev,
      riders: prev.riders.filter((_, i) => i !== index)
    }));
  };

  const handleUpdateRiderSa = (index: number, sa: number) => {
    const updated = [...formData.riders];
    const r = updated[index];
    const rate = Number(r.PRD_RATE ?? 0);
    const ratePer = Number(r.PRD_RATE_PER ?? 1000);
    const prem = calcRiderPremium(sa, rate, ratePer);
    updated[index] = { ...r, PRD_SUM_ASSURED: sa, PRD_PREMIUM: prem };
    setFormData(prev => ({ ...prev, riders: updated }));
  };

  // Add / Remove Discount or Loading
  const handleAddDiscLoad = (type: 'DISCOUNT' | 'LOADING') => {
    const newLine: ProposalDiscLoad = {
      PDL_TYPE: type,
      PDL_REASON: type === 'LOADING' ? 'OCCUPATIONAL' : 'HIGH_SA',
      PDL_CALC_TYPE: 'PERCENTAGE',
      PDL_RATE_VALUE: type === 'LOADING' ? 10 : 5,
      PDL_AMOUNT: 0,
      PDL_REMARKS: ''
    };
    setFormData(prev => ({ ...prev, discLoads: [...prev.discLoads, newLine] }));
  };

  const handleRemoveDiscLoad = (index: number) => {
    setFormData(prev => ({
      ...prev,
      discLoads: prev.discLoads.filter((_, i) => i !== index)
    }));
  };

  // Add / Remove Beneficiary
  const handleAddBeneficiary = () => {
    const newBen: ProposalBeneficiary = {
      PBEN_NAME: '',
      PBEN_RELATION: 'CHILD',
      PBEN_DOB: '',
      PBEN_SHARE_PCT: 0,
      PBEN_ID_TYPE: 'NATIONAL_ID',
      PBEN_ID_NO: '',
      PBEN_CONTACT: ''
    };
    setFormData(prev => ({ ...prev, beneficiaries: [...prev.beneficiaries, newBen] }));
  };

  const handleRemoveBeneficiary = (index: number) => {
    setFormData(prev => ({
      ...prev,
      beneficiaries: prev.beneficiaries.filter((_, i) => i !== index)
    }));
  };

  // Add / Remove Exclusion
  const handleAddExclusion = () => {
    const newEx: ProposalExclusion = {
      PEX_CODE: 'EX_CUSTOM',
      PEX_DESC: '',
      PEX_REASON: 'Underwriting Requirement'
    };
    setFormData(prev => ({ ...prev, exclusions: [...prev.exclusions, newEx] }));
  };

  const handleRemoveExclusion = (index: number) => {
    setFormData(prev => ({
      ...prev,
      exclusions: prev.exclusions.filter((_, i) => i !== index)
    }));
  };

  // Calculate Premium using Oracle Database PKG_PROPOSAL_TARIFF strictly for the Proposal's selected Covers
  const handleCalculateWithTariff = async () => {
    setIsCalculating(true);
    setFeedback(null);
    try {
      const res = await proposalService.calculateTariff({
        prodCode: formData.info.PROP_PROD_CODE,
        age: formData.assured.PAS_AGE,
        term: formData.info.PROP_TERM,
        gender: formData.assured.PAS_GENDER,
        sumAssured: formData.info.PROP_SUM_ASSURED,
        payFreq: formData.info.PROP_PAY_FREQ,
        riders: formData.riders.map(r => ({ riderCode: r.PRD_RIDER_CODE, sumAssured: r.PRD_SUM_ASSURED })),
        discLoads: formData.discLoads.map(d => ({
          type: d.PDL_TYPE,
          calcType: d.PDL_CALC_TYPE,
          rateValue: d.PDL_RATE_VALUE,
          reason: d.PDL_REASON
        }))
      });

      if (res.success && res.calculation) {
        const c = res.calculation;
        setTariffRatePer(Number(c.ratePer || 1000));
        const riderMap = new Map((c.riders || []).map(r => [r.riderCode.toUpperCase(), r]));
        setFormData(prev => ({
          ...prev,
          riders: prev.riders.map(r => {
            const calc = riderMap.get(r.PRD_RIDER_CODE.toUpperCase());
            return calc
              ? { ...r, PRD_RATE: calc.rate, PRD_RATE_PER: calc.ratePer ?? r.PRD_RATE_PER ?? 1000, PRD_PREMIUM: calc.premium }
              : r;
          }),
          premiumSummary: {
            PPS_MTH_CODE: c.mthCode,
            PPS_BASE_RATE: c.tariffRate,
            PPS_BASIC_SUM_ASSURED: prev.info.PROP_SUM_ASSURED,
            PPS_BASIC_PREMIUM: c.basicPremium,
            PPS_TOTAL_RIDER_PREMIUM: c.totalRiderPremium,
            PPS_TOTAL_LOADING: c.totalLoading,
            PPS_TOTAL_DISCOUNT: c.totalDiscount,
            PPS_NET_ANNUAL_PREM: c.netAnnualPremium,
            PPS_MODAL_FACTOR: c.modalFactor,
            PPS_INSTALLMENT_PREM: c.installmentPremium,
            PPS_TAX_AMOUNT: c.taxAmount,
            PPS_TOTAL_PAYABLE: c.totalPayable
          }
        }));
        setFeedback({
          type: 'success',
          message:
            Number(c.ratePer) === 1
              ? `Premium calculated successfully for Cover [${c.mthCode}]! Fixed Premium: ${Number(c.tariffRate).toLocaleString()} (Rate Basis: Per 1 Unit).`
              : `Premium calculated successfully for Cover [${c.mthCode}]! Base rate: ${c.tariffRate} per {getCurrencyCode()} {c.ratePer} SA.`
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to calculate tariff' });
    } finally {
      setIsCalculating(false);
    }
  };

  // Save Proposal (Draft or Updates)
  const handleSaveProposal = async () => {
    setFeedback(null);
    // Basic validation
    if (!formData.info.PROP_PROD_CODE) {
      setFeedback({ type: 'error', message: 'Please select a Product Plan in Step 1.' });
      setCurrentStep(1);
      return;
    }
    if (!formData.assured.PAS_NAME.trim()) {
      setFeedback({ type: 'error', message: 'Life Assured name is required in Step 2.' });
      setCurrentStep(2);
      return;
    }

    setIsSaving(true);
    try {
      // Clean payload: filter out incomplete beneficiaries and empty riders
      const cleanedPayload: ProposalFormData = {
        ...formData,
        beneficiaries: (formData.beneficiaries || []).filter(b => b.PBEN_NAME && b.PBEN_NAME.trim().length > 0),
        riders: (formData.riders || []).filter(r => r.PRD_RIDER_CODE && r.PRD_RIDER_CODE.trim().length > 0)
      };

      if (!editingPropNo) {
        const res = await proposalService.createProposal(cleanedPayload);
        const createdNo = res.proposal.info.PROP_NO;
        if (pendingComm && pendingComm.agencyId) {
          try {
            await agencyService.saveProposalCommission(createdNo, {
              agencyId: pendingComm.agencyId,
              prodCode: cleanedPayload.info.PROP_PROD_CODE,
              basePremium: pendingComm.basePremium || Number(res.proposal.premiumSummary?.PPS_NET_ANNUAL_PREM || 0),
              premType: pendingComm.premType,
              remarks: pendingComm.remarks,
              customRates: pendingComm.customRates
            });
          } catch (commErr) {
            console.warn('Commission save after create:', commErr);
          }
        }
        setFeedback({
          type: 'success',
          message: `Draft Proposal '${createdNo}' saved successfully!`
        });
        setEditingPropNo(createdNo);
        setProposalDetail(res.proposal);
      } else {
        const res = await proposalService.updateProposal(editingPropNo, cleanedPayload);
        if (pendingComm && pendingComm.agencyId) {
          try {
            await agencyService.saveProposalCommission(editingPropNo, {
              agencyId: pendingComm.agencyId,
              prodCode: cleanedPayload.info.PROP_PROD_CODE,
              basePremium: pendingComm.basePremium || Number(res.proposal.premiumSummary?.PPS_NET_ANNUAL_PREM || 0),
              premType: pendingComm.premType,
              remarks: pendingComm.remarks,
              customRates: pendingComm.customRates
            });
          } catch (commErr) {
            console.warn('Commission save after update:', commErr);
          }
        }
        setFeedback({
          type: 'success',
          message: `Proposal '${editingPropNo}' saved successfully!`
        });
        setProposalDetail(res.proposal);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to save proposal' });
    } finally {
      setIsSaving(false);
    }
  };

  // Process Workflow Action (Submit, Underwrite: Approve, Reject, Rework)
  const handleWorkflowAction = async (action: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'REWORK') => {
    if (!editingPropNo) {
      setFeedback({ type: 'error', message: 'Please save the proposal before submitting to workflow.' });
      return;
    }

    try {
      const res = await proposalService.processWorkflow(
        editingPropNo,
        action,
        uwComments,
        proposalDetail?.info.PROP_ASSIGNED_ROLE || 'MAKER'
      );
      setProposalDetail(res.proposal);
      setUwComments('');
      setFeedback({
        type: 'success',
        message: `Workflow action '${action}' completed successfully! Current status: ${res.proposal.info.PROP_STATUS}`
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || `Failed to process ${action}` });
    }
  };

  // Convert approved proposal to policy contract
  const handleConvertToPolicy = async () => {
    if (!editingPropNo) return;
    setIsConverting(true);
    setFeedback(null);
    try {
      const res = await policyService.convertProposal(editingPropNo);
      setConvertedPolicyNo(res.policy.info.POL_NO);
      setFeedback({
        type: 'success',
        message: `🎉 Policy Contract ${res.policy.info.POL_NO} generated successfully from Proposal ${editingPropNo}!`
      });
      // Refresh proposal detail
      const refreshed = await proposalService.getProposalById(editingPropNo);
      setProposalDetail(refreshed.proposal);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to convert proposal to policy' });
    } finally {
      setIsConverting(false);
    }
  };

  // Delete Proposal
  const handleDeleteProposal = async (propNo: string) => {
    if (!window.confirm(`Are you sure you want to delete proposal '${propNo}' and all associated records?`)) {
      return;
    }
    try {
      const res = await proposalService.deleteProposal(propNo);
      setFeedback({ type: 'success', message: res.message || 'Proposal deleted successfully' });
      if (pageMode === 'stepper') {
        setPageMode('list');
      } else {
        loadProposals();
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete proposal' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white p-5 rounded-xl shadow-sm border border-gray-100">
        <div>
          <div className="flex items-center space-x-2 text-sm text-gray-500 mb-1">
            <span>Individual Life</span>
            <ChevronRight className="w-4 h-4" />
            <span className="text-blue-600 font-medium">Proposal Entry & Underwriting</span>
            {pageMode === 'stepper' && (
              <>
                <ChevronRight className="w-4 h-4" />
                <span className="text-gray-700 font-semibold">
                  {editingPropNo ? `Proposal: ${editingPropNo}` : 'New Proposal'}
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <FileText className="w-7 h-7 text-blue-600" />
            Proposal Entry & Underwriting Engine
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            End-to-end proposal creation, assured medical scoring, dynamic actuarial rating, and multi-tier approval.
          </p>
        </div>

        {pageMode === 'list' ? (
          <div className="flex items-center gap-3">
            <button
              onClick={loadProposals}
              className="p-2.5 text-gray-600 hover:text-blue-600 hover:bg-blue-50 border border-gray-200 rounded-lg transition-colors"
              title="Refresh List"
            >
              <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
            </button>
            <button
              onClick={handleOpenCreate}
              className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium shadow-sm transition-all"
            >
              <Plus className="w-5 h-5" />
              <span>Create New Proposal</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            {fromWorkbasket && (
              <button
                type="button"
                onClick={() => navigate('/workbasket')}
                className="flex items-center gap-2 px-4 py-2.5 bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 rounded-lg font-semibold transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Workbasket</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSearchParams({});
                setEditingPropNo(null);
                setPageMode('list');
                setFeedback(null);
              }}
              className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-lg font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Register</span>
            </button>
            {editingPropNo && (
              <button
                type="button"
                onClick={() => handleOpenCopyDialog(editingPropNo)}
                className="flex items-center gap-1.5 px-3.5 py-2.5 bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 rounded-lg font-semibold text-xs transition-colors"
                title="Copy Proposal (Same or Another Customer)"
              >
                <Copy className="w-4 h-4" />
                <span>Copy Proposal</span>
              </button>
            )}
            {editingPropNo && (
              <button
                type="button"
                onClick={() => handleDeleteProposal(editingPropNo)}
                className="p-2.5 text-red-600 hover:bg-red-50 border border-red-200 rounded-lg transition-colors"
                title="Delete Proposal"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Global Status Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl flex items-start justify-between border ${feedback.type === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : feedback.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-blue-50 border-blue-200 text-blue-800'
            }`}
        >
          <div className="flex items-center gap-3">
            {feedback.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            ) : feedback.type === 'error' ? (
              <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0" />
            ) : (
              <Info className="w-5 h-5 text-blue-600 flex-shrink-0" />
            )}
            <span className="text-sm font-medium">{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-gray-400 hover:text-gray-600 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 1: PROPOSALS REGISTER / LIST DASHBOARD */}
      {/* ========================================================================= */}
      {pageMode === 'list' && (
        <>
          {/* Metrics summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Total Proposals</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{metrics.total}</p>
                <span className="text-xs text-blue-600 font-medium">All registered applications</span>
              </div>
              <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                <FileText className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Submitted</p>
                <p className="text-2xl font-bold text-blue-600 mt-1">{metrics.submitted}</p>
                <span className="text-xs text-gray-500 font-medium">Pending supervisor check</span>
              </div>
              <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                <Clock className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Underwriting</p>
                <p className="text-2xl font-bold text-purple-600 mt-1">{metrics.underwriting}</p>
                <span className="text-xs text-gray-500 font-medium">Medical & financial review</span>
              </div>
              <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
                <HeartPulse className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Approved</p>
                <p className="text-2xl font-bold text-emerald-600 mt-1">{metrics.approved}</p>
                <span className="text-xs text-emerald-600 font-medium">Ready for policy conversion</span>
              </div>
              <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                <CheckCircle className="w-6 h-6" />
              </div>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {['ALL', 'DRAFT', 'SUBMITTED', 'UNDERWRITING', 'APPROVED', 'REWORK', 'REJECTED'].map(st => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${statusFilter === st
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                  >
                    {st === 'ALL' ? 'All Statuses' : st}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder="Search proposal no, UID, assured..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm('')}
                    className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Proposals Table */}
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-gray-600">
                <thead className="bg-gray-50/75 border-b border-gray-100 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  <tr>
                    <th className="py-3.5 px-4">Proposal Reference</th>
                    <th className="py-3.5 px-4">Life Assured</th>
                    <th className="py-3.5 px-4">Product Plan</th>
                    <th className="py-3.5 px-4 text-right">Sum Assured</th>
                    <th className="py-3.5 px-4 text-right">Payable Premium</th>
                    <th className="py-3.5 px-4 text-center">Status & Level</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {isLoading ? (
                    <tr>
                      <td colSpan={7} className="text-center py-12 text-gray-500">
                        <RefreshCw className="w-6 h-6 animate-spin text-blue-600 mx-auto mb-2" />
                        <span>Loading proposals...</span>
                      </td>
                    </tr>
                  ) : proposals.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-12 text-gray-500">
                        <FileText className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                        <p className="font-medium text-gray-700">No proposals found</p>
                        <p className="text-xs text-gray-400 mt-1">Click 'Create New Proposal' to begin entry</p>
                      </td>
                    </tr>
                  ) : (
                    proposalPagination.pageItems.map(p => {
                      const st = STATUS_BADGES[p.PROP_STATUS] || STATUS_BADGES.DRAFT;
                      return (
                        <tr
                          key={p.PROP_ID}
                          className="hover:bg-blue-50/30 transition-colors group cursor-pointer"
                          onClick={() => handleOpenEdit(p.PROP_NO)}
                        >
                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className="font-semibold text-gray-900 font-mono group-hover:text-blue-600 transition-colors">
                              {p.PROP_NO}
                            </div>
                            <div className="text-[11px] font-mono text-gray-400">
                              UID: {p.PROP_UID ? `${p.PROP_UID.substring(0, 8)}...` : '-'}
                            </div>
                            <div className="text-xs text-gray-400 mt-0.5">{p.PROP_DATE}</div>
                          </td>

                          <td className="py-4 px-4">
                            <div className="font-medium text-gray-900">{p.PAS_NAME || 'Not specified'}</div>
                            <div className="text-xs text-gray-500">
                              Age: {p.PAS_AGE || '-'} | Gender: {p.PAS_GENDER || '-'}
                            </div>
                          </td>

                          <td className="py-4 px-4">
                            <div className="font-medium text-gray-900">{p.PROD_NAME || p.PROP_PROD_CODE}</div>
                            <div className="text-xs text-gray-500">
                              Term: {p.PROP_TERM} yrs | PPT: {p.PROP_PREM_PAY_TERM} yrs
                            </div>
                          </td>

                          <td className="py-4 px-4 text-right font-medium text-gray-900 whitespace-nowrap">
                            {getCurrencyCode()} {Number(p.PROP_SUM_ASSURED || 0).toLocaleString()}
                          </td>

                          <td className="py-4 px-4 text-right font-semibold text-emerald-600 whitespace-nowrap">
                            {getCurrencyCode()} {Number(p.TOTAL_PAYABLE || 0).toLocaleString()}
                            <div className="text-[11px] font-normal text-gray-400">
                              {p.PROP_PAY_FREQ} {p.PROP_MOP ? `• MOP: ${p.PROP_MOP}` : ''}
                            </div>
                          </td>

                          <td className="py-4 px-4 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${st.bg} ${st.text} ${st.border}`}
                            >
                              {p.PROP_STATUS}
                            </span>
                            <div className="text-[11px] text-gray-500 mt-0.5">
                              Level {p.PROP_CURRENT_LEVEL} ({p.PROP_ASSIGNED_ROLE})
                            </div>
                            <div className="mt-1">
                              {p.FPR_STATUS === 'COLLECTED' ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                  ✓ FPR: {p.FPR_RECEIPT_NO || 'COLLECTED'}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                  ⏳ Awaiting FPR
                                </span>
                              )}
                            </div>
                          </td>

                          <td
                            className="py-4 px-4 text-right whitespace-nowrap"
                            onClick={e => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-end gap-2">
                              {p.PROP_STATUS === 'DRAFT' || p.PROP_STATUS === 'REWORK' ? (
                                <button
                                  onClick={() => handleOpenEdit(p.PROP_NO, 1)}
                                  className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                  title="Edit Proposal"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleOpenEdit(p.PROP_NO, 1)}
                                  className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                                  title="View Proposal (Read-Only)"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                onClick={() => handleOpenCopyDialog(p.PROP_NO)}
                                className="p-2 text-teal-700 hover:bg-teal-50 rounded-lg transition-colors"
                                title="Copy Proposal (Same or Another Customer)"
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleOpenEdit(p.PROP_NO, 9)}
                                className="p-2 text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                                title="Underwriting Assessment & Workflow"
                              >
                                <ShieldCheck className="w-4 h-4" />
                              </button>
                              {p.FPR_STATUS !== 'COLLECTED' && p.PROP_STATUS !== 'DRAFT' && p.PROP_STATUS !== 'REJECTED' && (
                                <button
                                  onClick={() => navigate('/premium-collection')}
                                  className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                                  title="Collect First Premium Receipt (FPR)"
                                >
                                  <Receipt className="w-4 h-4" />
                                </button>
                              )}
                              {p.PROP_STATUS === 'CONVERTED' && (
                                <button
                                  onClick={() => navigate('/policy-administration')}
                                  className="p-2 text-teal-600 hover:bg-teal-50 rounded-lg transition-colors"
                                  title="View Policy in Policy Administration"
                                >
                                  <FileSpreadsheet className="w-4 h-4" />
                                </button>
                              )}
                              {(p.PROP_STATUS === 'DRAFT' || p.PROP_STATUS === 'REWORK') && (
                                <button
                                  onClick={() => handleDeleteProposal(p.PROP_NO)}
                                  className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                  title="Delete Draft Proposal"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={proposalPagination.page}
              totalPages={proposalPagination.totalPages}
              totalItems={proposalPagination.totalItems}
              onPageChange={proposalPagination.setPage}
              itemLabel="proposals"
            />
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* VIEW 2: STEPPER WIZARD FOR WHOLE PROPOSAL ENTRY & UNDERWRITING */}
      {/* ========================================================================= */}
      {pageMode === 'stepper' && (
        <div className="space-y-6">
          {/* Immutability / Read-Only Banner */}
          {isReadOnly && proposalDetail && (
            <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${proposalDetail.info.PROP_STATUS === 'CONVERTED'
              ? 'bg-teal-50 border-teal-200 text-teal-900'
              : proposalDetail.info.PROP_STATUS === 'APPROVED'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : proposalDetail.info.PROP_STATUS === 'REJECTED'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}>
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 mt-0.5 shrink-0" />
                <div>
                  <h4 className="text-sm font-bold flex items-center gap-2">
                    Proposal {proposalDetail.info.PROP_NO} — Read-Only Mode [{proposalDetail.info.PROP_STATUS}]
                  </h4>
                  <p className="text-xs mt-0.5 opacity-90">
                    {proposalDetail.info.PROP_STATUS === 'CONVERTED'
                      ? 'This proposal has been converted to an official Policy Contract. Proposal records are permanently immutable.'
                      : proposalDetail.info.PROP_STATUS === 'APPROVED'
                        ? 'This proposal has been authorized and approved by Underwriting. Record modifications are restricted.'
                        : proposalDetail.info.PROP_STATUS === 'REJECTED'
                          ? 'This proposal was declined/rejected and is closed.'
                          : 'This proposal has been submitted for underwriting review and cannot be modified.'}
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 text-xs font-bold rounded-full bg-white/80 border border-current self-start sm:self-auto">
                LOCKED (READ ONLY)
              </span>
            </div>
          )}

          {/* Stepper Navigation Bar */}
          <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm overflow-x-auto">
            <div className="flex items-center justify-between min-w-[760px] gap-2">
              {STEPS.map(s => {
                const IconComponent = s.icon;
                const isActive = currentStep === s.id;
                const isPassed = currentStep > s.id;

                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setCurrentStep(s.id)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-all ${isActive
                      ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-600/30'
                      : isPassed
                        ? 'bg-blue-50/80 text-blue-800 hover:bg-blue-100/60'
                        : 'text-gray-500 hover:bg-gray-100'
                      }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs flex-shrink-0 ${isActive
                        ? 'bg-white text-blue-600'
                        : isPassed
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-200 text-gray-700'
                        }`}
                    >
                      {isPassed ? <Check className="w-4 h-4" /> : s.id}
                    </div>
                    <div>
                      <div className="text-xs font-bold leading-tight">{s.title}</div>
                      <div
                        className={`text-[10px] ${isActive ? 'text-blue-100' : 'text-gray-400'
                          }`}
                      >
                        {s.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stepper Content Panels */}
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 space-y-6">
            <fieldset disabled={isReadOnly && currentStep < 9} className="contents disabled:opacity-85">
              {/* ------------------------------------------------------------- */}
              {/* STEP 1: Plan & Product Information */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
                    <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                      <Layers className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">Step 1: Product Plan & Terms</h2>
                      <p className="text-xs text-gray-500">Select base core life insurance product and payment configuration</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Insurance Product <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={formData.info.PROP_PROD_CODE}
                        onChange={e => {
                          const newProdCode = e.target.value;
                          setFormData(prev => ({
                            ...prev,
                            info: { ...prev.info, PROP_PROD_CODE: newProdCode }
                          }));
                          loadProductRiders(newProdCode, true, formData.info.PROP_SUM_ASSURED);
                        }}
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {products.map(p => (
                          <option key={p.PROD_CODE} value={p.PROD_CODE}>
                            {p.PROD_NAME} ({p.PROD_CODE})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Plan Type
                      </label>
                      <select
                        value={formData.info.PROP_PLAN_TYPE}
                        onChange={e => setFormData(prev => ({
                          ...prev,
                          info: { ...prev.info, PROP_PLAN_TYPE: e.target.value }
                        }))}
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="TERM">Term Life Insurance</option>
                        <option value="ENDOWMENT">Endowment Assurance</option>
                        <option value="WHOLE_LIFE">Whole Life Assurance</option>
                        <option value="UNIT_LINKED">Unit-Linked Life Plan</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Payment Frequency
                      </label>
                      <select
                        value={formData.info.PROP_PAY_FREQ}
                        onChange={e => setFormData(prev => ({
                          ...prev,
                          info: { ...prev.info, PROP_PAY_FREQ: e.target.value as PaymentFrequency }
                        }))}
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="ANNUAL">Annual (1.00x)</option>
                        <option value="SEMI_ANNUAL">Semi-Annual (0.52x)</option>
                        <option value="QUARTERLY">Quarterly (0.265x)</option>
                        <option value="MONTHLY">Monthly (0.088x)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                        <span>Mode of Payment (MOP) <span className="text-red-500">*</span></span>
                        <span className="text-[10px] text-blue-600 font-mono">STBL_CODE (MOP)</span>
                      </label>
                      <select
                        value={formData.info.PROP_MOP || 'Y'}
                        onChange={e => {
                          const newMop = e.target.value;
                          const freqMap: Record<string, PaymentFrequency> = {
                            'Y': 'ANNUAL',
                            'H': 'SEMI_ANNUAL',
                            'Q': 'QUARTERLY',
                            'M': 'MONTHLY',
                            'S': 'SINGLE'
                          };
                          setFormData(prev => ({
                            ...prev,
                            info: {
                              ...prev.info,
                              PROP_MOP: newMop,
                              PROP_PAY_FREQ: freqMap[newMop] || prev.info.PROP_PAY_FREQ
                            }
                          }));
                        }}
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                      >
                        {mopOptions.length > 0 ? (
                          mopOptions.map(opt => (
                            <option key={opt.codeSubCode} value={opt.codeSubCode}>
                              {opt.codeSubCode} &mdash; {opt.codeSubCodeDesc}
                            </option>
                          ))
                        ) : (
                          <>
                            <option value="Y">Y &mdash; Yearly</option>
                            <option value="H">H &mdash; Half yearly</option>
                            <option value="Q">Q &mdash; Quarterly</option>
                            <option value="M">M &mdash; Monthly</option>
                            <option value="S">S &mdash; Single</option>
                          </>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Policy Term (Years) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="5"
                        max="60"
                        value={formData.info.PROP_TERM}
                        onChange={e => setFormData(prev => ({
                          ...prev,
                          info: { ...prev.info, PROP_TERM: parseInt(e.target.value) || 20 }
                        }))}
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Premium Payment Term (PPT Years) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={formData.info.PROP_TERM}
                        value={formData.info.PROP_PREM_PAY_TERM}
                        onChange={e => setFormData(prev => ({
                          ...prev,
                          info: { ...prev.info, PROP_PREM_PAY_TERM: parseInt(e.target.value) || 20 }
                        }))}
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Sum Assured ({getCurrencyCode()}) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="10000"
                        step="any"
                        value={formData.info.PROP_SUM_ASSURED}
                        onChange={e => {
                          const newSa = parseFloat(e.target.value) || 0;
                          setFormData(prev => ({
                            ...prev,
                            info: { ...prev.info, PROP_SUM_ASSURED: newSa },
                            riders: prev.riders.map(r => {
                              const cfg = productRiders.find(c => c.MPC_COVER_CODE === r.PRD_RIDER_CODE);
                              const riderSa = calcRiderSaFromPolicy(newSa, cfg?.COVER_SA_PERC);
                              const rate = Number(r.PRD_RATE ?? cfg?.TARIFF_DEFAULT_RATE ?? 0);
                              const ratePer = Number(r.PRD_RATE_PER ?? cfg?.TARIFF_RATE_PER ?? 1000);
                              const prem = calcRiderPremium(riderSa, rate, ratePer);
                              return { ...r, PRD_SUM_ASSURED: riderSa, PRD_RATE: rate, PRD_RATE_PER: ratePer, PRD_PREMIUM: prem };
                            })
                          }));
                        }}
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STEP 2: Life Assured Details & Medical Questionnaire */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 2 && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
                    <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                      <User className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-gray-900">Step 2: Life Assured Information & Health</h2>
                      <p className="text-xs text-gray-500">Demographic details, KYC identification, and medical disclosures</p>
                    </div>
                  </div>

                  {/* Customer Master Lookup Bar (SP_GET_CUSTOMER_FOR_PROPOSAL) */}
                  <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200/80 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-indigo-900 uppercase tracking-wider">
                          Fetch Assured Details from Customer Master
                        </h3>
                        <p className="text-[11px] text-indigo-700">
                          Select a registered customer or enter Customer Code to auto-populate Name, DOB, Age, Gender, KYC ID, Contact &amp; Address.
                        </p>
                      </div>
                      {formData.assured.CUST_CODE && (
                        <span className="px-2.5 py-1 rounded-full bg-indigo-600 text-white text-[11px] font-mono font-bold self-start sm:self-center">
                          Linked: {formData.assured.CUST_CODE}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                      <div className="md:col-span-5">
                        <select
                          value={customerCodeLookup}
                          onChange={(e) => {
                            const code = e.target.value;
                            setCustomerCodeLookup(code);
                            if (code) handleFetchCustomerForProposal(code);
                          }}
                          className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-lg text-xs font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          <option value="">-- Select Registered Customer --</option>
                          {customerOptions.map((c) => (
                            <option key={c.customerId} value={c.customerId}>
                              {c.customerId} — {c.customerName} {c.phone ? `(${c.phone})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-4">
                        <input
                          type="text"
                          placeholder="Or enter Customer Code (e.g. CUST10001)"
                          value={customerCodeLookup}
                          onChange={(e) => setCustomerCodeLookup(e.target.value.toUpperCase())}
                          className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-lg text-xs font-mono uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <button
                          type="button"
                          disabled={fetchingCustomer}
                          onClick={() => handleFetchCustomerForProposal()}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                        >
                          {fetchingCustomer ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                          {fetchingCustomer ? 'Fetching...' : 'Fetch Customer'}
                        </button>
                      </div>
                    </div>
                    {customerLookupMsg && (
                      <div
                        className={`text-xs px-3 py-2 rounded-lg font-medium ${customerLookupMsg.type === 'success'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                      >
                        {customerLookupMsg.text}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Full Legal Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Johnathan Alexander Doe"
                        value={formData.assured.PAS_NAME}
                        onChange={e => setFormData(prev => ({
                          ...prev,
                          assured: { ...prev.assured, PAS_NAME: e.target.value }
                        }))}
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Date of Birth <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        value={formData.assured.PAS_DOB}
                        onChange={e => handleDobChange(e.target.value)}
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Age (Nearest Birthday)
                      </label>
                      <input
                        type="number"
                        readOnly
                        value={formData.assured.PAS_AGE}
                        className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-semibold text-gray-700"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Gender <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={formData.assured.PAS_GENDER}
                        onChange={e => setFormData(prev => ({
                          ...prev,
                          assured: { ...prev.assured, PAS_GENDER: e.target.value as any }
                        }))}
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="M">Male</option>
                        <option value="F">Female</option>
                        <option value="O">Other</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Occupation
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Accountant, Doctor, Merchant"
                        value={formData.assured.PAS_OCCUPATION || ''}
                        onChange={e => setFormData(prev => ({
                          ...prev,
                          assured: { ...prev.assured, PAS_OCCUPATION: e.target.value }
                        }))}
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Annual Income ({getCurrencyCode()})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={formData.assured.PAS_ANN_INCOME || 0}
                        onChange={e => setFormData(prev => ({
                          ...prev,
                          assured: { ...prev.assured, PAS_ANN_INCOME: parseFloat(e.target.value) || 0 }
                        }))}
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        ID Type & Number
                      </label>
                      <div className="flex gap-2">
                        <select
                          value={formData.assured.PAS_ID_TYPE || 'NATIONAL_ID'}
                          onChange={e => setFormData(prev => ({
                            ...prev,
                            assured: { ...prev.assured, PAS_ID_TYPE: e.target.value }
                          }))}
                          className="w-1/2 px-2 py-2.5 border border-gray-200 rounded-lg text-xs"
                        >
                          <option value="NATIONAL_ID">National ID</option>
                          <option value="PASSPORT">Passport</option>
                          <option value="DRIVING_LIC">Driving License</option>
                        </select>
                        <input
                          type="text"
                          placeholder="ID No."
                          value={formData.assured.PAS_ID_NO || ''}
                          onChange={e => setFormData(prev => ({
                            ...prev,
                            assured: { ...prev.assured, PAS_ID_NO: e.target.value }
                          }))}
                          className="w-1/2 px-3 py-2.5 border border-gray-200 rounded-lg text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Mobile & Email
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder="Mobile"
                          value={formData.assured.PAS_MOBILE || ''}
                          onChange={e => setFormData(prev => ({
                            ...prev,
                            assured: { ...prev.assured, PAS_MOBILE: e.target.value }
                          }))}
                          className="w-1/2 px-3 py-2.5 border border-gray-200 rounded-lg text-sm"
                        />
                        <input
                          type="email"
                          placeholder="Email"
                          value={formData.assured.PAS_EMAIL || ''}
                          onChange={e => setFormData(prev => ({
                            ...prev,
                            assured: { ...prev.assured, PAS_EMAIL: e.target.value }
                          }))}
                          className="w-1/2 px-3 py-2.5 border border-gray-200 rounded-lg text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1.5">
                        Residential Address
                      </label>
                      <input
                        type="text"
                        placeholder="Street, City, Postal Code"
                        value={formData.assured.PAS_ADDRESS || ''}
                        onChange={e => setFormData(prev => ({
                          ...prev,
                          assured: { ...prev.assured, PAS_ADDRESS: e.target.value }
                        }))}
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm"
                      />
                    </div>

                    <div className="md:col-span-3 p-4 bg-blue-50/60 border border-blue-200 rounded-xl flex flex-col sm:flex-row sm:items-center gap-4">
                      <div className="flex-1">
                        <label className="block text-xs font-bold text-blue-900 uppercase tracking-wider mb-1">
                          Payroll Code (For Employer Bulk Premium Collection)
                        </label>
                        <p className="text-[11px] text-blue-700">
                          Assign an employer/corporate payroll code if this employee&apos;s Individual Life premiums will be collected via bulk payroll deduction.
                        </p>
                      </div>
                      <div className="w-full sm:w-72">
                        <input
                          type="text"
                          maxLength={50}
                          placeholder="e.g. PAY-CORP-001"
                          value={formData.assured.PAS_PAYROLL_CODE || ''}
                          onChange={e => setFormData(prev => ({
                            ...prev,
                            assured: { ...prev.assured, PAS_PAYROLL_CODE: e.target.value.toUpperCase() }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-blue-300 rounded-lg text-sm font-mono font-semibold text-gray-900 uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Health & Medical Section */}
                  <div className="p-4 bg-gray-50/75 rounded-xl border border-gray-200 space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center gap-2">
                      <Activity className="w-4 h-4 text-purple-600" />
                      Medical Questionnaire & BMI Scoring
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Height (cm)</label>
                        <input
                          type="number"
                          min="50"
                          max="250"
                          value={formData.assured.PAS_HEIGHT_CM || ''}
                          onChange={e => handleHeightWeightChange(parseFloat(e.target.value) || undefined, undefined)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Weight (kg)</label>
                        <input
                          type="number"
                          min="20"
                          max="300"
                          value={formData.assured.PAS_WEIGHT_KG || ''}
                          onChange={e => handleHeightWeightChange(undefined, parseFloat(e.target.value) || undefined)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Computed BMI</label>
                        <div className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm font-bold">
                          <span>{formData.assured.PAS_BMI || '-'}</span>
                          {formData.assured.PAS_BMI && (
                            <span
                              className={`text-xs px-2 py-0.5 rounded font-normal ${formData.assured.PAS_BMI >= 18.5 && formData.assured.PAS_BMI <= 24.9
                                ? 'bg-emerald-100 text-emerald-800'
                                : formData.assured.PAS_BMI <= 29.9
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-red-100 text-red-800'
                                }`}
                            >
                              {formData.assured.PAS_BMI < 18.5
                                ? 'Underweight'
                                : formData.assured.PAS_BMI <= 24.9
                                  ? 'Normal'
                                  : formData.assured.PAS_BMI <= 29.9
                                    ? 'Overweight'
                                    : 'Obese'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-4 pt-4">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-gray-700">
                          <input
                            type="checkbox"
                            checked={formData.assured.PAS_SMOKER_YN === 'Y'}
                            onChange={e => setFormData(prev => ({
                              ...prev,
                              assured: { ...prev.assured, PAS_SMOKER_YN: e.target.checked ? 'Y' : 'N' }
                            }))}
                            className="w-4 h-4 text-blue-600 rounded"
                          />
                          <span>Tobacco / Smoker</span>
                        </label>

                        <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-gray-700">
                          <input
                            type="checkbox"
                            checked={formData.assured.PAS_HIV_YN === 'Y'}
                            onChange={e => setFormData(prev => ({
                              ...prev,
                              assured: { ...prev.assured, PAS_HIV_YN: e.target.checked ? 'Y' : 'N' }
                            }))}
                            className="w-4 h-4 text-blue-600 rounded"
                          />
                          <span>HIV Tested Positive</span>
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">
                        Medical Disclosures & Surgical History
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Detail any history of hypertension, diabetes, cardiac issues, cancer, hospitalizations..."
                        value={formData.assured.PAS_MEDICAL_HISTORY || ''}
                        onChange={e => setFormData(prev => ({
                          ...prev,
                          assured: { ...prev.assured, PAS_MEDICAL_HISTORY: e.target.value }
                        }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STEP 3: Rider Covers */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 3 && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-lg font-bold text-gray-900">Step 3: Optional Rider Covers</h2>
                        <p className="text-xs text-gray-500">Attach supplementary riders (Accidental, Critical Illness, Disability, Waiver)</p>
                      </div>
                    </div>

                    {/* Rider quick add dropdown — strictly filtered to Product Configuration */}
                    <div className="flex items-center gap-2">
                      <select
                        id="select_rider"
                        disabled={loadingProductRiders}
                        className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs"
                        defaultValue=""
                        onChange={e => {
                          if (e.target.value) {
                            handleAddRider(e.target.value);
                            e.target.value = '';
                          }
                        }}
                      >
                        <option value="" disabled>
                          {loadingProductRiders
                            ? 'Loading product riders...'
                            : productRiders.length === 0
                              ? `No riders configured for ${formData.info.PROP_PROD_CODE}`
                              : '+ Attach Configured Rider...'}
                        </option>
                        {productRiders.map(c => (
                          <option key={c.MPC_COVER_CODE} value={c.MPC_COVER_CODE}>
                            {c.COVER_DESC || c.MPC_COVER_CODE} ({c.MPC_COVER_CODE}) — {c.COVER_SA_PERC || 100}% SA
                            {c.MPC_MANDATORY_YN === 'Y' ? ' [Mandatory]' : c.MPC_DEFAULT_YN === 'Y' ? ' [Default]' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {formData.riders.length === 0 ? (
                    <div className="text-center py-10 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                      <ShieldCheck className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                      <p className="text-sm font-medium text-gray-600">No supplemental riders attached</p>
                      <p className="text-xs text-gray-400 mt-1">Use the dropdown above to add Accidental Death, Critical Illness, etc.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {formData.riders.map((r, idx) => {
                        const cfg = productRiders.find(c => c.MPC_COVER_CODE === r.PRD_RIDER_CODE);
                        const isMandatory = cfg?.MPC_MANDATORY_YN === 'Y';
                        return (
                          <div
                            key={idx}
                            className="p-4 bg-white rounded-xl border border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs"
                          >
                            <div className="flex items-center gap-3">
                              <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center">
                                {idx + 1}
                              </span>
                              <div>
                                <div className="font-semibold text-gray-900 flex items-center gap-2">
                                  <span>{r.PRD_RIDER_NAME}</span>
                                  {isMandatory && (
                                    <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[10px] font-bold uppercase">
                                      Mandatory
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs font-mono text-gray-400">
                                  {r.PRD_RIDER_CODE} &bull; {cfg?.COVER_SA_PERC || 100}% of Policy SA
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-4">
                              <div>
                                <span className="block text-[11px] font-semibold text-gray-500 uppercase">Rider SA ({getCurrencyCode()})</span>
                                <input
                                  type="number"
                                  step="any"
                                  value={r.PRD_SUM_ASSURED}
                                  onChange={e => handleUpdateRiderSa(idx, parseFloat(e.target.value) || 0)}
                                  className="w-32 px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm text-right"
                                />
                              </div>

                              <div>
                                <span className="block text-[11px] font-semibold text-gray-500 uppercase">Rate</span>
                                <span className="text-xs font-mono font-semibold text-gray-800">{Number(r.PRD_RATE ?? 0)}</span>
                              </div>

                              <div>
                                <span className="block text-[11px] font-semibold text-gray-500 uppercase">Rate Per</span>
                                <span className="text-xs font-mono text-gray-700">{Number(r.PRD_RATE_PER ?? cfg?.TARIFF_RATE_PER ?? 1000).toLocaleString()}</span>
                              </div>

                              <div>
                                <span className="block text-[11px] font-semibold text-gray-500 uppercase">Rider Premium</span>
                                <span className="text-sm font-bold text-emerald-600">{getCurrencyCode()} {r.PRD_PREMIUM}</span>
                              </div>

                              <button
                                type="button"
                                disabled={isMandatory}
                                onClick={() => handleRemoveRider(idx)}
                                className={`p-2 rounded-lg ${isMandatory ? 'text-gray-300 cursor-not-allowed' : 'text-red-500 hover:bg-red-50'}`}
                                title={isMandatory ? 'Mandatory rider for this product' : 'Remove Rider'}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STEP 4: Discounts & Loadings */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 4 && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                        <Percent className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-lg font-bold text-gray-900">Step 4: Underwriting Discounts & Loadings</h2>
                        <p className="text-xs text-gray-500">Adjust standard rates for occupational hazards, medical impairments, or high sum assured</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAddDiscLoad('LOADING')}
                        className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-semibold border border-red-200"
                      >
                        + Add Loading
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddDiscLoad('DISCOUNT')}
                        className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-xs font-semibold border border-emerald-200"
                      >
                        + Add Discount
                      </button>
                    </div>
                  </div>

                  {formData.discLoads.length === 0 ? (
                    <div className="text-center py-10 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                      <Percent className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                      <p className="text-sm font-medium text-gray-600">Standard rates apply (No loadings or discounts)</p>
                      <p className="text-xs text-gray-400 mt-1">Click '+ Add Loading' or '+ Add Discount' to customize underwriting adjustments.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {formData.discLoads.map((d, idx) => (
                        <div
                          key={idx}
                          className={`p-4 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${d.PDL_TYPE === 'LOADING' ? 'bg-red-50/30 border-red-200' : 'bg-emerald-50/30 border-emerald-200'
                            }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`px-2 py-1 rounded text-xs font-bold ${d.PDL_TYPE === 'LOADING' ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                                }`}
                            >
                              {d.PDL_TYPE}
                            </span>
                            <select
                              value={d.PDL_REASON}
                              onChange={e => {
                                const updated = [...formData.discLoads];
                                updated[idx].PDL_REASON = e.target.value;
                                setFormData(prev => ({ ...prev, discLoads: updated }));
                              }}
                              className="px-2.5 py-1.5 border border-gray-200 bg-white rounded-lg text-xs font-semibold"
                            >
                              <option value="OCCUPATIONAL">Occupational Hazard</option>
                              <option value="MEDICAL">Medical Impairment</option>
                              <option value="SMOKER">Smoker Loading</option>
                              <option value="HIGH_SA">High Sum Assured Discount</option>
                              <option value="PROMOTIONAL">Promotional Campaign</option>
                            </select>
                          </div>

                          <div className="flex items-center gap-4">
                            <select
                              value={d.PDL_CALC_TYPE}
                              onChange={e => {
                                const updated = [...formData.discLoads];
                                updated[idx].PDL_CALC_TYPE = e.target.value as any;
                                setFormData(prev => ({ ...prev, discLoads: updated }));
                              }}
                              className="px-2.5 py-1.5 border border-gray-200 bg-white rounded-lg text-xs"
                            >
                              <option value="PERCENTAGE">Percentage (%)</option>
                              <option value="PER_MILLE">Per Mille ($ per 1,000 SA)</option>
                              <option value="FLAT">Flat Amount ({getCurrencyCode()})</option>
                            </select>

                            <div>
                              <span className="block text-[11px] font-semibold text-gray-500 uppercase">Rate Value</span>
                              <input
                                type="number"
                                step="any"
                                value={d.PDL_RATE_VALUE}
                                onChange={e => {
                                  const updated = [...formData.discLoads];
                                  updated[idx].PDL_RATE_VALUE = parseFloat(e.target.value) || 0;
                                  setFormData(prev => ({ ...prev, discLoads: updated }));
                                }}
                                className="w-24 px-2 py-1 border border-gray-200 rounded-lg text-sm text-right"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRemoveDiscLoad(idx)}
                              className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STEP 5: Medical Grid & Examination Document Upload */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 5 && (
                <ProposalMedicalGridStep
                  propNo={editingPropNo || proposalDetail?.info.PROP_NO || null}
                  age={Number(formData.assured.PAS_AGE || 30)}
                  sumAssured={Number(formData.info.PROP_SUM_ASSURED || 0)}
                  smokerYn={formData.assured.PAS_SMOKER_YN || 'N'}
                  isReadOnly={isReadOnly}
                  onSaveDraftFirst={handleSaveProposal}
                />
              )}

              {/* ------------------------------------------------------------- */}
              {/* STEP 6: Beneficiaries & Nominees */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 6 && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                        <Users className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-lg font-bold text-gray-900">Step 6: Beneficiaries & Nominees</h2>
                        <p className="text-xs text-gray-500">Nominate primary beneficiaries, allocation shares (must sum to 100%), and minor guardians</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddBeneficiary}
                      className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-semibold border border-blue-200"
                    >
                      + Add Beneficiary
                    </button>
                  </div>

                  {formData.beneficiaries.length === 0 ? (
                    <div className="p-8 text-center bg-gray-50 border border-dashed border-gray-300 rounded-xl space-y-3">
                      <Users className="w-8 h-8 text-gray-400 mx-auto" />
                      <div>
                        <p className="text-sm font-semibold text-gray-700">No beneficiaries added yet</p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          You can designate policy beneficiaries now or continue and add them before submitting for underwriting.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddBeneficiary}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
                      >
                        + Add Beneficiary
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {formData.beneficiaries.map((b, idx) => (
                        <div key={idx} className="p-4 bg-gray-50/75 rounded-xl border border-gray-200 space-y-3">
                          <div className="flex items-center justify-between border-b border-gray-200/60 pb-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                              Beneficiary #{idx + 1}
                            </span>
                            {formData.beneficiaries.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveBeneficiary(idx)}
                                className="text-red-500 hover:text-red-700 text-xs flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> Remove
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <div>
                              <label className="block text-xs font-semibold text-gray-600 mb-1">Nominee Name *</label>
                              <input
                                type="text"
                                required
                                placeholder="Full name"
                                value={b.PBEN_NAME}
                                onChange={e => {
                                  const updated = [...formData.beneficiaries];
                                  updated[idx].PBEN_NAME = e.target.value;
                                  setFormData(prev => ({ ...prev, beneficiaries: updated }));
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-gray-600 mb-1">Relationship</label>
                              <select
                                value={b.PBEN_RELATION}
                                onChange={e => {
                                  const updated = [...formData.beneficiaries];
                                  updated[idx].PBEN_RELATION = e.target.value;
                                  setFormData(prev => ({ ...prev, beneficiaries: updated }));
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                              >
                                <option value="SPOUSE">Spouse</option>
                                <option value="CHILD">Child</option>
                                <option value="PARENT">Parent</option>
                                <option value="SIBLING">Sibling</option>
                                <option value="TRUSTEE">Trustee</option>
                                <option value="OTHER">Other</option>
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-gray-600 mb-1">Allocation Share (%) *</label>
                              <input
                                type="number"
                                min="1"
                                max="100"
                                value={b.PBEN_SHARE_PCT}
                                onChange={e => {
                                  const updated = [...formData.beneficiaries];
                                  updated[idx].PBEN_SHARE_PCT = parseFloat(e.target.value) || 0;
                                  setFormData(prev => ({ ...prev, beneficiaries: updated }));
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-right font-semibold"
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-gray-600 mb-1">Date of Birth</label>
                              <input
                                type="date"
                                value={b.PBEN_DOB ? b.PBEN_DOB.split('T')[0] : ''}
                                onChange={e => {
                                  const updated = [...formData.beneficiaries];
                                  updated[idx].PBEN_DOB = e.target.value;
                                  setFormData(prev => ({ ...prev, beneficiaries: updated }));
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STEP 7: Policy Exclusions */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 7 && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                        <ShieldAlert className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-lg font-bold text-gray-900">Step 7: Policy Exclusions & Specific Endorsements</h2>
                        <p className="text-xs text-gray-500">Statutory and underwriting risk exclusions applied to this policy</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleAddExclusion}
                      className="px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-lg text-xs font-semibold border border-purple-200"
                    >
                      + Add Custom Exclusion
                    </button>
                  </div>

                  <div className="space-y-3">
                    {formData.exclusions.map((ex, idx) => (
                      <div key={idx} className="p-4 bg-gray-50/75 rounded-xl border border-gray-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded">
                              {ex.PEX_CODE}
                            </span>
                            <span className="text-xs text-gray-500">{ex.PEX_REASON}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveExclusion(idx)}
                            className="text-red-500 hover:text-red-700 p-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={ex.PEX_DESC}
                          onChange={e => {
                            const updated = [...formData.exclusions];
                            updated[idx].PEX_DESC = e.target.value;
                            setFormData(prev => ({ ...prev, exclusions: updated }));
                          }}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* STEP 8: Premium Calculation & Actuarial Rating Engine */}
              {/* ------------------------------------------------------------- */}
              {currentStep === 8 && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                        <Calculator className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-lg font-bold text-gray-900">Step 8: Premium Summary & Actuarial Rating Engine</h2>
                        <p className="text-xs text-gray-500">Calculate actuarial mortality rates dynamically via the Rating Engine</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isCalculating}
                      onClick={handleCalculateWithTariff}
                      className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-lg text-xs font-bold shadow-sm transition-all disabled:opacity-50"
                    >
                      <RefreshCw className={`w-4 h-4 ${isCalculating ? 'animate-spin' : ''}`} />
                      <span>Recalculate Premium</span>
                    </button>
                  </div>

                  {/* Tariff Engine Badge */}
                  <div className="p-4 bg-indigo-50/70 border border-indigo-100 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-indigo-600 text-white rounded-lg">
                        <Calculator className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-indigo-900">
                          Actuarial Rating Engine: ({formData.premiumSummary.PPS_MTH_CODE || 'MORT_TERM_01'})
                        </div>
                        <div className="text-xs text-indigo-700 mt-0.5">
                          {tariffRatePer === 1 ? (
                            <>
                              Fetched Fixed Premium Rate: <strong>{getCurrencyCode()} {Number(formData.premiumSummary.PPS_BASE_RATE || 0).toLocaleString()}</strong> (Per 1 Unit &mdash; Rate / RatePer = {Number(formData.premiumSummary.PPS_BASE_RATE || 0).toLocaleString()} / 1)
                            </>
                          ) : (
                            <>
                              Fetched Mortality Rate: <strong>{getCurrencyCode()} {formData.premiumSummary.PPS_BASE_RATE || 0}</strong> per {getCurrencyCode()} {tariffRatePer.toLocaleString()} Sum Assured
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-2.5 py-1 rounded-full border border-emerald-200">
                      Active
                    </span>
                  </div>

                  {/* Financial Ledger Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Left: Component Breakdown */}
                    <div className="p-5 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600 border-b border-gray-200 pb-2">
                        Annualized Component Breakdown
                      </h3>

                      <div className="flex justify-between items-center text-sm py-1 border-b border-gray-100">
                        <span className="text-gray-600">Basic Life Cover Premium</span>
                        <span className="font-semibold text-gray-900">{getCurrencyCode()} {formData.premiumSummary.PPS_BASIC_PREMIUM.toLocaleString()}</span>
                      </div>

                      <div className="flex justify-between items-center text-sm py-1 border-b border-gray-100">
                        <span className="text-gray-600">Supplemental Riders Premium (+)</span>
                        <span className="font-semibold text-gray-900">{getCurrencyCode()} {formData.premiumSummary.PPS_TOTAL_RIDER_PREMIUM.toLocaleString()}</span>
                      </div>

                      <div className="flex justify-between items-center text-sm py-1 border-b border-gray-100">
                        <span className="text-gray-600">Underwriting Loadings (+)</span>
                        <span className="font-semibold text-red-600">+{getCurrencyCode()} {formData.premiumSummary.PPS_TOTAL_LOADING.toLocaleString()}</span>
                      </div>

                      <div className="flex justify-between items-center text-sm py-1 border-b border-gray-100">
                        <span className="text-gray-600">Underwriting Discounts (-)</span>
                        <span className="font-semibold text-emerald-600">-{getCurrencyCode()} {formData.premiumSummary.PPS_TOTAL_DISCOUNT.toLocaleString()}</span>
                      </div>

                      <div className="flex justify-between items-center text-sm pt-2 font-bold text-gray-900">
                        <span>Net Annualized Premium</span>
                        <span>{getCurrencyCode()} {formData.premiumSummary.PPS_NET_ANNUAL_PREM.toLocaleString()}</span>
                      </div>
                    </div>

                    {/* Right: Modal Frequency & Total Payable */}
                    <div className="p-5 bg-gradient-to-br from-blue-50 to-indigo-50/50 rounded-xl border border-blue-200 flex flex-col justify-between">
                      <div className="space-y-3">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-blue-900 border-b border-blue-200/50 pb-2">
                          Installment Payment Schedule
                        </h3>

                        <div className="flex justify-between items-center text-sm">
                          <span className="text-blue-800">Frequency Chosen:</span>
                          <span className="font-bold text-blue-900">{formData.info.PROP_PAY_FREQ}</span>
                        </div>

                        <div className="flex justify-between items-center text-sm">
                          <span className="text-blue-800">Modal Factor Applied:</span>
                          <span className="font-mono text-blue-900">{formData.premiumSummary.PPS_MODAL_FACTOR}x</span>
                        </div>

                        <div className="flex justify-between items-center text-sm">
                          <span className="text-blue-800">Installment Premium:</span>
                          <span className="font-bold text-blue-900">{getCurrencyCode()} {formData.premiumSummary.PPS_INSTALLMENT_PREM.toLocaleString()}</span>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-blue-200 mt-4">
                        <div className="flex justify-between items-baseline">
                          <span className="text-sm font-bold text-blue-900">Total Payable per Period:</span>
                          <span className="text-3xl font-extrabold text-blue-700">
                            {getCurrencyCode()} {formData.premiumSummary.PPS_TOTAL_PAYABLE.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Reinsurance (RI) Treaty Allocation Setup */}
                  <div className="p-5 bg-indigo-50/60 rounded-xl border border-indigo-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-indigo-200/70 pb-2.5">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-indigo-600" />
                          Reinsurance (RI) Treaty Allocation Setup
                        </h3>
                        <p className="text-[11px] text-indigo-700 mt-0.5">
                          Select an RI Treaty if this proposal requires reinsurance cession. RI Approval will be mandatory before First Premium Receipt (FPR) collection, and RI will allocate automatically upon Policy Approval.
                        </p>
                      </div>
                      {formData.info.RI_TREATY_CODE && (
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase border ${proposalDetail?.info.RI_APPROVAL_STATUS === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : proposalDetail?.info.RI_APPROVAL_STATUS === 'REJECTED'
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : 'bg-amber-100 text-amber-800 border-amber-300'
                            }`}
                        >
                          RI Status: {proposalDetail?.info.RI_APPROVAL_STATUS || 'PENDING'}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                      <div>
                        <label className="block text-xs font-bold text-indigo-950 mb-1">
                          RI Treaty Setup (Optional)
                        </label>
                        <select
                          value={formData.info.RI_TREATY_CODE || ''}
                          onChange={(e) => {
                            const code = e.target.value;
                            const matched = riTreaties.find((t) => t.TREATY_CODE === code);
                            setFormData((prev) => ({
                              ...prev,
                              info: {
                                ...prev.info,
                                RI_TREATY_CODE: code || null,
                                RI_TREATY_ID: matched ? matched.TREATY_ID : null
                              }
                            }));
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-indigo-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <option value="">-- No RI Treaty (Full Company Retention) --</option>
                          {riTreaties
                            .filter((t) => t.LOB_TYPE === 'IL' || t.LOB_TYPE === 'ALL')
                            .map((t) => (
                              <option key={t.TREATY_ID} value={t.TREATY_CODE}>
                                {t.TREATY_CODE} — {t.TREATY_NAME} ({t.TREATY_YEAR})
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </fieldset>

            {/* RI Approval Action Bar (kept outside read-only fieldset so RI Officers can approve SUBMITTED/APPROVED proposals before FPR) */}
            {currentStep === 8 && editingPropNo && proposalDetail?.info.RI_TREATY_CODE && (
              <div className="mt-4 p-4 bg-white rounded-xl border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-indigo-950 uppercase tracking-wider">
                    Mandatory Pre-FPR Reinsurance Approval ({proposalDetail.info.RI_TREATY_CODE})
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {proposalDetail.info.RI_APPROVAL_STATUS === 'APPROVED'
                      ? `Approved by ${proposalDetail.info.RI_APPROVED_BY || 'RI Officer'} — First Premium Receipt (FPR) collection is unlocked.`
                      : 'First Premium Receipt (FPR) collection is blocked until Reinsurance approves this treaty allocation.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {proposalDetail.info.RI_APPROVAL_STATUS !== 'APPROVED' ? (
                    <>
                      <button
                        type="button"
                        disabled={isProcessingRi}
                        onClick={() => handleProposalRiApproval('APPROVE')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs disabled:opacity-50"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>{isProcessingRi ? 'Approving...' : 'Approve RI Allocation'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isProcessingRi}
                        onClick={() => handleProposalRiApproval('REJECT')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject RI</span>
                      </button>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                      <CheckCircle className="w-3.5 h-3.5" />
                      RI Approved
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* STEP 9: Agency / Broker & Hierarchy Commission */}
            {/* ------------------------------------------------------------- */}
            {currentStep === 9 && (
              <AgencyCommissionStep
                mode="proposal"
                refNo={editingPropNo}
                prodCode={formData.info.PROP_PROD_CODE}
                defaultBasePremium={Number(
                  formData.premiumSummary?.PPS_NET_ANNUAL_PREM ||
                  formData.premiumSummary?.PPS_TOTAL_PAYABLE ||
                  0
                )}
                readOnly={isReadOnly}
                onPendingChange={setPendingComm}
                onSaved={msg => setFeedback({ type: 'success', message: msg })}
              />
            )}

            {/* ------------------------------------------------------------- */}
            {/* STEP 10: Underwriting Assessment & Workflow Integration */}
            {/* ------------------------------------------------------------- */}
            {currentStep === 10 && (
              <div className="space-y-6">
                <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
                  <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                    <FileCheck2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-gray-900">Step 10: Underwriting & Multi-Tier Workflow</h2>
                    <p className="text-xs text-gray-500">
                      Sequential approval gates (Maker &rarr; Supervisor Review &rarr; Junior Underwriter &rarr; Board Committee)
                    </p>
                  </div>
                </div>

                {/* Workflow Status Banner */}
                <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Current Workflow State</div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-lg font-bold text-gray-900 font-mono">
                        {editingPropNo || 'New Draft Proposal'}
                      </span>
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-bold border ${proposalDetail ? STATUS_BADGES[proposalDetail.info.PROP_STATUS].bg : 'bg-gray-100'
                          } ${proposalDetail ? STATUS_BADGES[proposalDetail.info.PROP_STATUS].text : 'text-gray-700'}`}
                      >
                        {proposalDetail ? proposalDetail.info.PROP_STATUS : 'DRAFT'}
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Assigned Approval Gate</div>
                    <div className="text-sm font-bold text-purple-700 mt-1">
                      Level {proposalDetail?.info.PROP_CURRENT_LEVEL || 1} — {proposalDetail?.info.PROP_ASSIGNED_ROLE || 'MAKER'}
                    </div>
                  </div>
                </div>

                {/* Endowment / Unit Linked Benefit Illustration at Proposal Submission Stage */}
                {(() => {
                  const selProd = products.find(
                    p => String(p.PROD_CODE || '').toUpperCase() === String(formData.info.PROP_PROD_CODE || '').toUpperCase()
                  );
                  const pType = String(selProd?.PROD_TYPE || formData.info.PROP_PLAN_TYPE || '').trim().toUpperCase();
                  const isEndow = pType === 'E' || pType === 'ENDOWMENT';
                  const isUnitLinked =
                    pType === 'U' ||
                    pType === 'ULIP' ||
                    pType === 'UNIT_LINKED' ||
                    pType === 'VUL' ||
                    (selProd as any)?.PROD_FUND_LINKED_YN === 'Y';
                  if (!isEndow && !isUnitLinked) return null;

                  if (isUnitLinked) {
                    return (
                      <VulBenefitIllustrationPanel
                        prospectName={formData.assured.PAS_NAME || 'Life Assured'}
                        prodCode={formData.info.PROP_PROD_CODE}
                        age={Number(formData.assured.PAS_AGE || 30)}
                        gender={formData.assured.PAS_GENDER || 'M'}
                        term={Number(formData.info.PROP_TERM || 15)}
                        defaultPpt={Number(formData.info.PROP_PREM_PAY_TERM || formData.info.PROP_TERM || 15)}
                        defaultSmoker={formData.assured.PAS_SMOKER_YN === 'Y'}
                        sumAssured={Number(formData.info.PROP_SUM_ASSURED || 0)}
                        initialPremium={
                          Number(
                            formData.premiumSummary?.PPS_NET_ANNUAL_PREM ||
                            formData.premiumSummary?.PPS_TOTAL_PAYABLE ||
                            0
                          ) || undefined
                        }
                      />
                    );
                  }

                  return (
                    <EndowmentBenefitIllustrationPanel
                      title="Endowment Policy Benefit Illustration (Proposal Submission)"
                      subtitle="Review and download the official year-by-year Endowment Benefit Illustration (Yearly Premium, Death Benefit, Surrender Value = Paid × 0.65, Maturity Value) before submitting the proposal."
                      prospectName={formData.assured.PAS_NAME || 'Life Assured'}
                      prodCode={formData.info.PROP_PROD_CODE}
                      age={Number(formData.assured.PAS_AGE || 30)}
                      gender={formData.assured.PAS_GENDER || 'M'}
                      term={Number(formData.info.PROP_TERM || 10)}
                      sumAssured={Number(formData.info.PROP_SUM_ASSURED || 0)}
                      annualPremium={Number(
                        formData.premiumSummary?.PPS_NET_ANNUAL_PREM ||
                        formData.premiumSummary?.PPS_TOTAL_PAYABLE ||
                        0
                      )}
                    />
                  );
                })()}

                {/* RI Approval Gate in Step 10 */}
                {editingPropNo && proposalDetail?.info.RI_TREATY_CODE && (
                  <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${proposalDetail.info.RI_APPROVAL_STATUS === 'APPROVED'
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-amber-50/80 border-amber-200'
                    }`}>
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                        <span>Reinsurance Treaty Gate: {proposalDetail.info.RI_TREATY_CODE}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${proposalDetail.info.RI_APPROVAL_STATUS === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : proposalDetail.info.RI_APPROVAL_STATUS === 'REJECTED'
                            ? 'bg-rose-100 text-rose-800 border-rose-300'
                            : 'bg-amber-100 text-amber-800 border-amber-300'
                          }`}>
                          {proposalDetail.info.RI_APPROVAL_STATUS || 'PENDING'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 mt-0.5">
                        {proposalDetail.info.RI_APPROVAL_STATUS === 'APPROVED'
                          ? `Approved by ${proposalDetail.info.RI_APPROVED_BY || 'RI Officer'}. FPR collection is enabled and RI will auto-allocate upon Policy Approval.`
                          : 'RI Approval is mandatory before First Premium Receipt (FPR) can be collected for this proposal.'}
                      </p>
                    </div>
                    {proposalDetail.info.RI_APPROVAL_STATUS !== 'APPROVED' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isProcessingRi}
                          onClick={() => handleProposalRiApproval('APPROVE')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs disabled:opacity-50"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>{isProcessingRi ? 'Approving...' : 'Approve RI Allocation'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isProcessingRi}
                          onClick={() => handleProposalRiApproval('REJECT')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject RI</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Underwriting Decisions Panel */}
                <div className="p-5 bg-white rounded-xl border border-purple-200 shadow-xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-purple-900 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-purple-600" />
                      Underwriter Assessment & Workflow Console
                    </h3>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-500">Current Operator:</span>
                      <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${canConvertPolicy
                        ? 'bg-purple-50 text-purple-700 border-purple-200'
                        : canApproveProposal
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}>
                        {user?.userName || user?.userId || 'Unknown'} [{userGroup}]
                      </span>
                    </div>
                  </div>

                  {/* Role Guidance Notice */}
                  {userGroup === 'ADMIN' ? (
                    <div className="p-3 bg-purple-50 border border-purple-100 rounded-lg flex items-start gap-2.5 text-xs text-purple-800">
                      <ShieldCheck className="w-4 h-4 text-purple-600 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-semibold">System Administrator Superuser (ADMIN):</span>
                        <p className="mt-0.5 text-purple-700">
                          You have full unrestricted administrative authority across all database workflow levels: <strong>Submit for Verification</strong>, <strong>Approve Proposal</strong>, and <strong>Convert to Policy</strong>.
                        </p>
                      </div>
                    </div>
                  ) : userGroup === 'POLICY_ADMIN' ? (
                    <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-lg flex items-start gap-2.5 text-xs text-emerald-800">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-semibold">Policy Administration Authority (POLICY_ADMIN):</span>
                        <p className="mt-0.5 text-emerald-700">
                          You have supervisory privileges to review proposals, <strong>Approve & Authorize</strong>, and execute <strong>Convert to Policy</strong>.
                        </p>
                      </div>
                    </div>
                  ) : userGroup === 'UWMGR' ? (
                    <div className="p-3 bg-teal-50 border border-teal-100 rounded-lg flex items-start gap-2.5 text-xs text-teal-800">
                      <ShieldCheck className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-semibold">Underwriting Manager Authority (UWMGR):</span>
                        <p className="mt-0.5 text-teal-700">
                          You have authority to collect First Premium (FPR), <strong>Convert Approved Proposal to Policy</strong>, and authorize policy contracts to place them IN FORCE.
                        </p>
                      </div>
                    </div>
                  ) : userGroup === 'UWUSER' ? (
                    <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-lg flex items-start gap-2.5 text-xs text-emerald-800">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-semibold">Underwriting Officer Authority (UWUSER):</span>
                        <p className="mt-0.5 text-emerald-700">
                          You have authority to review medical/financial risk clearances, <strong>Approve Proposal</strong> for First Premium collection, request <strong>Rework</strong>, or <strong>Decline Risk</strong>.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg flex items-start gap-2.5 text-xs text-blue-800">
                      <Info className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-semibold">Data Entry Officer Authority ({userGroup}):</span>
                        <p className="mt-0.5 text-blue-700">
                          You have authority to record proposal data, calculate tariff premiums, and <strong>Submit for Verification</strong>. Proposal underwriting approval is handled by <strong>UWUSER</strong>.
                        </p>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Underwriting Remarks / Verification Notes:
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Enter verification remarks, medical scoring clearance, or rework instructions..."
                      value={uwComments}
                      onChange={e => setUwComments(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    {/* Action 1: Submit - available to DEUSER and UWUSER */}
                    {(!proposalDetail || proposalDetail.info.PROP_STATUS === 'DRAFT' || proposalDetail.info.PROP_STATUS === 'REWORK') && canSubmit && (
                      <button
                        type="button"
                        onClick={() => handleWorkflowAction('SUBMIT')}
                        className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-xs transition-colors shadow-xs"
                      >
                        <Send className="w-4 h-4" />
                        <span>Submit for Verification</span>
                      </button>
                    )}

                    {/* Approver Action Buttons: Visible / active for UWUSER, UWMGR, POLICY_ADMIN, and ADMIN */}
                    {canApproveProposal && (proposalDetail?.info.PROP_STATUS === 'SUBMITTED' || proposalDetail?.info.PROP_STATUS === 'UNDERWRITING') && (
                      <>
                        {/* Action 2: Approve */}
                        <button
                          type="button"
                          onClick={() => handleWorkflowAction('APPROVE')}
                          className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-xs transition-colors shadow-xs"
                        >
                          <CheckCircle className="w-4 h-4" />
                          <span>Approve Proposal</span>
                        </button>

                        {/* Action 3: Send Back / Rework */}
                        <button
                          type="button"
                          onClick={() => handleWorkflowAction('REWORK')}
                          className="flex items-center gap-2 px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold text-xs transition-colors shadow-xs"
                        >
                          <RefreshCw className="w-4 h-4" />
                          <span>Send Back for Rework</span>
                        </button>

                        {/* Action 4: Reject */}
                        <button
                          type="button"
                          onClick={() => handleWorkflowAction('REJECT')}
                          className="flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold text-xs transition-colors shadow-xs"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Decline / Reject Risk</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Conversion to Policy Contract Panel */}
                {proposalDetail?.info.PROP_STATUS === 'APPROVED' && (
                  <div className="p-6 bg-linear-to-r from-emerald-500/10 via-teal-500/10 to-blue-500/10 border-2 border-emerald-500/30 rounded-xl space-y-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <CheckCircle className="w-5 h-5 text-emerald-600" />
                          <h3 className="text-base font-bold text-gray-900">
                            Proposal Approved & Cleared for Policy Inception
                          </h3>
                        </div>
                        <p className="text-xs text-gray-600 mt-1">
                          Underwriting verification is complete. The proposal terms, sum assured ({getCurrencyCode()} {formData.info.PROP_SUM_ASSURED.toLocaleString()}), and calculated modal premium have been authorized.
                        </p>
                      </div>
                      <span className="px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-full">
                        READY FOR CONVERSION
                      </span>
                    </div>

                    {/* First Premium Receipt (FPR) Gate Check */}
                    {proposalDetail?.info.FPR_STATUS !== 'COLLECTED' ? (
                      <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                        <div className="flex items-center gap-2 font-bold text-amber-900 text-xs">
                          <AlertTriangle className="w-4 h-4 text-amber-600" />
                          <span>First Premium Receipt (FPR) Required Before Policy Conversion</span>
                        </div>
                        <p className="text-xs text-amber-800">
                          Regulatory underwriting policy requires that the First Premium Receipt (FPR) must be collected from the policyholder and verified before a Policy Contract can be officially incepted and approved.
                        </p>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => navigate('/premium-collection')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-xs shadow-xs transition-colors"
                          >
                            <Receipt className="w-4 h-4" />
                            <span>Collect First Premium in Policy Servicing</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="pt-2 flex items-center justify-between border-t border-emerald-200">
                        <div className="text-xs text-gray-500">
                          <div className="text-emerald-700 font-bold mb-1 flex items-center gap-1">
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>First Premium Collected ({proposalDetail?.info.FPR_RECEIPT_NO || 'PAID'})</span>
                          </div>
                          {canConvertPolicy ? (
                            <span>Executing conversion will generate a formal Policy Number and copy all life assured, riders, beneficiaries, and premium summaries into the Policy register.</span>
                          ) : (
                            <span className="text-amber-700 font-medium">Please login as Underwriting Manager (`uwmgr`) or Policy Admin (`policy_admin`) to execute policy conversion.</span>
                          )}
                        </div>

                        {canConvertPolicy && (
                          <button
                            type="button"
                            disabled={isConverting}
                            onClick={handleConvertToPolicy}
                            className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg font-bold text-sm shadow-md transition-all hover:scale-[1.02]"
                          >
                            {isConverting ? (
                              <>
                                <RefreshCw className="w-4 h-4 animate-spin" />
                                <span>Converting to Policy...</span>
                              </>
                            ) : (
                              <>
                                <FileSpreadsheet className="w-4 h-4" />
                                <span>Convert to Policy</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Already Converted Notice & Link */}
                {proposalDetail?.info.PROP_STATUS === 'CONVERTED' && (
                  <div className="p-6 bg-teal-50 border border-teal-200 rounded-xl space-y-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle className="w-5 h-5 text-teal-600" />
                        <h3 className="text-base font-bold text-teal-900">
                          Proposal Converted to Policy Contract
                        </h3>
                      </div>
                      <span className="px-3 py-1 bg-teal-100 text-teal-800 text-xs font-bold rounded-full">
                        CONVERTED
                      </span>
                    </div>
                    <p className="text-xs text-teal-800">
                      This proposal has been converted into an official Life Insurance Policy. You can approve the policy and generate the formal Policy Schedule document in Policy Administration.
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => navigate('/policy-administration')}
                        className="flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-semibold text-xs transition-colors shadow-xs"
                      >
                        <span>Open Policy Administration & Schedule Generator</span>
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Audit Trail Log */}
                {proposalDetail?.workflowLogs && proposalDetail.workflowLogs.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">
                      Workflow Transaction History & Audit Trail
                    </h3>
                    <div className="bg-gray-50 rounded-xl border border-gray-200 overflow-hidden">
                      <table className="w-full text-left text-xs text-gray-600">
                        <thead className="bg-gray-100 text-gray-700 uppercase font-semibold">
                          <tr>
                            <th className="py-2.5 px-3">Timestamp</th>
                            <th className="py-2.5 px-3">Actor</th>
                            <th className="py-2.5 px-3">Stage / Level</th>
                            <th className="py-2.5 px-3">Action</th>
                            <th className="py-2.5 px-3">Comments</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {proposalDetail.workflowLogs.map((log, idx) => (
                            <tr key={idx}>
                              <td className="py-2.5 px-3 whitespace-nowrap text-gray-500">{log.ACTION_DATE}</td>
                              <td className="py-2.5 px-3 font-semibold text-gray-900">{log.ACTION_BY}</td>
                              <td className="py-2.5 px-3 font-mono">Level {log.WFL_LEVEL_NO}</td>
                              <td className="py-2.5 px-3">
                                <span className="font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                                  {log.ACTION_TYPE}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-gray-600">{log.COMMENTS || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Stepper Wizard Footer Controls */}
          <div className="bg-white p-5 rounded-xl border border-gray-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <button
              type="button"
              disabled={currentStep === 1}
              onClick={() => setCurrentStep(prev => Math.max(1, prev - 1))}
              className={`flex items-center gap-2 px-4 py-2.5 border rounded-lg font-medium text-sm transition-colors ${currentStep === 1 ? 'opacity-30 cursor-not-allowed border-gray-200 text-gray-400' : 'hover:bg-gray-50 border-gray-300 text-gray-700'
                }`}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Previous Step</span>
            </button>

            <div className="flex items-center gap-3">
              {!isReadOnly && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSaveProposal}
                  className="flex items-center gap-2 px-5 py-2.5 bg-white border border-blue-600 text-blue-600 hover:bg-blue-50 rounded-lg font-semibold text-sm transition-colors disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'Saving...' : 'Save Draft'}</span>
                </button>
              )}

              {currentStep < 10 ? (
                <button
                  type="button"
                  onClick={() => setCurrentStep(prev => Math.min(10, prev + 1))}
                  className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-sm shadow-sm transition-colors"
                >
                  <span>Next Step</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : proposalDetail?.info.PROP_STATUS === 'CONVERTED' ? (
                <button
                  type="button"
                  onClick={() => navigate('/policy-administration')}
                  className="flex items-center gap-2 px-6 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-semibold text-sm shadow-sm transition-colors"
                >
                  <ArrowUpRight className="w-4 h-4" />
                  <span>View in Policy Administration</span>
                </button>
              ) : proposalDetail?.info.PROP_STATUS === 'APPROVED' && canConvertPolicy ? (
                proposalDetail?.info.FPR_STATUS === 'COLLECTED' ? (
                  <button
                    type="button"
                    disabled={isConverting}
                    onClick={handleConvertToPolicy}
                    className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg font-semibold text-sm shadow-sm transition-colors"
                  >
                    {isConverting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Converting...</span>
                      </>
                    ) : (
                      <>
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>Convert to Policy Contract</span>
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate('/premium-collection')}
                    className="flex items-center gap-2 px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold text-sm shadow-sm transition-colors"
                  >
                    <Receipt className="w-4 h-4" />
                    <span>Collect First Premium (FPR)</span>
                  </button>
                )
              ) : canApproveProposal && (proposalDetail?.info.PROP_STATUS === 'UNDERWRITING' || proposalDetail?.info.PROP_STATUS === 'SUBMITTED') ? (
                <button
                  type="button"
                  onClick={() => handleWorkflowAction('APPROVE')}
                  className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold text-sm shadow-sm transition-colors"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Approve Proposal</span>
                </button>
              ) : canSubmit && (!proposalDetail || proposalDetail.info.PROP_STATUS === 'DRAFT' || proposalDetail.info.PROP_STATUS === 'REWORK') ? (
                <button
                  type="button"
                  onClick={() => handleWorkflowAction('SUBMIT')}
                  className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold text-sm shadow-sm transition-colors"
                >
                  <Send className="w-4 h-4" />
                  <span>Submit for Verification</span>
                </button>
              ) : !isReadOnly ? (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSaveProposal}
                  className="flex items-center gap-2 px-6 py-2.5 bg-slate-700 hover:bg-slate-800 text-white rounded-lg font-semibold text-sm shadow-sm transition-colors"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Save Changes</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5 px-4 py-2 bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold border border-slate-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Record Immutability Enforced</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* COPY PROPOSAL MODAL (Same Customer or Another Customer) */}
      {copySourcePropNo && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-gray-200">
            <div className="bg-gradient-to-r from-teal-800 to-slate-900 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Copy className="w-5 h-5 text-emerald-300" />
                <div>
                  <h3 className="text-sm font-bold">Copy Proposal: {copySourcePropNo}</h3>
                  <p className="text-[11px] text-teal-100">
                    Create a new Draft proposal with the same plan, sum assured, term, riders &amp; charges.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCopySourcePropNo(null)}
                className="p-1 text-teal-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Mode Selector */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setCopyMode('SAME_CUSTOMER');
                    setCopyIncludeBeneficiaries(true);
                  }}
                  className={`p-3.5 rounded-xl border-2 text-left transition-colors ${copyMode === 'SAME_CUSTOMER'
                    ? 'border-teal-600 bg-teal-50 text-teal-950'
                    : 'border-gray-200 hover:border-gray-300 text-gray-700'
                    }`}
                >
                  <div className="font-bold flex items-center gap-1.5 text-sm">
                    <User className="w-4 h-4 text-teal-600" />
                    Same Customer
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1">
                    Keep the existing Life Assured &amp; contact details.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCopyMode('ANOTHER_CUSTOMER');
                    setCopyIncludeBeneficiaries(false);
                  }}
                  className={`p-3.5 rounded-xl border-2 text-left transition-colors ${copyMode === 'ANOTHER_CUSTOMER'
                    ? 'border-teal-600 bg-teal-50 text-teal-950'
                    : 'border-gray-200 hover:border-gray-300 text-gray-700'
                    }`}
                >
                  <div className="font-bold flex items-center gap-1.5 text-sm">
                    <Users className="w-4 h-4 text-teal-600" />
                    Another Customer
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1">
                    Select another customer or enter new Life Assured details.
                  </p>
                </button>
              </div>

              {/* Target Customer Selector (for Another Customer mode) */}
              {copyMode === 'ANOTHER_CUSTOMER' && (
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Select Target Customer (Optional — auto-fills Step 2 Life Assured)
                  </label>
                  <select
                    value={copyTargetCustCode}
                    onChange={(e) => setCopyTargetCustCode(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs font-medium text-slate-800"
                  >
                    <option value="">-- Leave Blank (Enter Customer Manually in Step 2) --</option>
                    {customerOptions.map((c) => (
                      <option key={c.customerId} value={c.customerId}>
                        {c.customerId} — {c.customerName || `${c.firstName || ''} ${c.lastName || ''}`.trim()} {c.phone ? `(${c.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Beneficiaries toggle */}
              <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={copyIncludeBeneficiaries}
                  onChange={(e) => setCopyIncludeBeneficiaries(e.target.checked)}
                  className="rounded border-gray-300 text-teal-600"
                />
                <span>Also copy Beneficiaries / Nominees from {copySourcePropNo}</span>
              </label>
            </div>

            <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCopySourcePropNo(null)}
                disabled={isCopying}
                className="px-4 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCopyProposal}
                disabled={isCopying}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-xs disabled:opacity-50"
              >
                {isCopying ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{isCopying ? 'Copying Proposal...' : 'Create Proposal Copy'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProposalPage;
