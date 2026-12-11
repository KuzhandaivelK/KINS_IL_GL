// frontend/src/pages/CustomersPage.tsx

import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { customerService } from '../services/customerService';
import { TablePagination, usePagination } from '../components/TablePagination';
import {
  CustomerListItem,
  CreateCustomerInput,
  UpdateCustomerInput,
  KycStatus,
  KycRiskRating,
  KycOcrScanResponse
} from '../types/customer';
import { getCurrencyCode } from '../utils/currency';
import {
  UserPlus,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
  RefreshCw,
  ArrowLeft,
  ScanLine,
  Upload,
  FileText,
  ShieldCheck,
  User,
  MapPin,
  Briefcase,
  Sparkles,
  Save,
  Eye,
  EyeOff
} from 'lucide-react';

type PageMode = 'LIST' | 'CREATE' | 'EDIT';

interface CustomerFormState {
  customerId: string;
  customerName: string;
  salutation: string;
  firstName: string;
  middleName: string;
  lastName: string;
  dob: string;
  gender: string;
  maritalStatus: string;
  religion: string;
  nationality: string;
  fatherSpouseName: string;
  customerType: string;
  phone: string;
  altPhone: string;
  email: string;
  address: string;
  sameAsPermanent: 'Y' | 'N';
  permAddress: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  occupation: string;
  employerName: string;
  annualIncome: string;
  sourceOfFunds: string;
  bankName: string;
  bankAccount: string;
  ifscSwift: string;
  kycIdType: string;
  kycIdNumber: string;
  kycIdIssueDate: string;
  kycIdExpiryDate: string;
  kycTaxId: string;
  kycStatus: KycStatus;
  kycPepFlag: 'Y' | 'N';
  kycRiskRating: KycRiskRating;
  kycDocFilename: string;
  kycDocPath: string;
  kycOcrRawText: string;
  kycRemarks: string;
  status: 'Y' | 'N';
}

const EMPTY_FORM: CustomerFormState = {
  customerId: '',
  customerName: '',
  salutation: 'MR',
  firstName: '',
  middleName: '',
  lastName: '',
  dob: '',
  gender: '',
  maritalStatus: '',
  religion: '',
  nationality: '',
  fatherSpouseName: '',
  customerType: 'INDIVIDUAL',
  phone: '',
  altPhone: '',
  email: '',
  address: '',
  sameAsPermanent: 'Y',
  permAddress: '',
  city: '',
  state: '',
  postalCode: '',
  country: '',
  occupation: '',
  employerName: '',
  annualIncome: '',
  sourceOfFunds: '',
  bankName: '',
  bankAccount: '',
  ifscSwift: '',
  kycIdType: 'AADHAAR',
  kycIdNumber: '',
  kycIdIssueDate: '',
  kycIdExpiryDate: '',
  kycTaxId: '',
  kycStatus: 'PENDING',
  kycPepFlag: 'N',
  kycRiskRating: 'LOW',
  kycDocFilename: '',
  kycDocPath: '',
  kycOcrRawText: '',
  kycRemarks: '',
  status: 'Y'
};

function generateCustomerId(): string {
  const rand = Math.floor(10000 + Math.random() * 90000);
  return `CUST${rand}`;
}

export const CustomersPage: React.FC = () => {
  const ccy = getCurrencyCode();
  const [mode, setMode] = useState<PageMode>('LIST');
  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [kycFilter, setKycFilter] = useState<string>('ALL');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [formData, setFormData] = useState<CustomerFormState>(EMPTY_FORM);
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // OCR Scanner state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [ocrResult, setOcrResult] = useState<KycOcrScanResponse | null>(null);
  const [autoFilledSet, setAutoFilledSet] = useState<Set<string>>(new Set());
  const [showRawOcr, setShowRawOcr] = useState(false);

  // Delete inline confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const pagination = usePagination(customers, 10);

  const fetchCustomers = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await customerService.getCustomers(searchTerm, kycFilter);
      if (res.success) {
        setCustomers(res.customers);
      } else {
        setErrorMsg(res.message || 'Failed to retrieve customers');
      }
    } catch {
      setErrorMsg('Network error while fetching customers');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, [searchTerm, kycFilter]);

  const resetOcrState = () => {
    setSelectedFile(null);
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    setFilePreviewUrl(null);
    setOcrResult(null);
    setAutoFilledSet(new Set());
    setShowRawOcr(false);
  };

  const openCreatePage = () => {
    setFormData({ ...EMPTY_FORM, customerId: generateCustomerId() });
    setEditingCustomerId(null);
    resetOcrState();
    setErrorMsg(null);
    setSuccessMsg(null);
    setMode('CREATE');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditPage = (cust: CustomerListItem) => {
    setEditingCustomerId(cust.customerId);
    setFormData({
      customerId: cust.customerId,
      customerName: cust.customerName || '',
      salutation: cust.salutation || 'MR',
      firstName: cust.firstName || '',
      middleName: cust.middleName || '',
      lastName: cust.lastName || '',
      dob: cust.dob || '',
      gender: cust.gender || '',
      maritalStatus: cust.maritalStatus || '',
      religion: cust.religion || '',
      nationality: cust.nationality || '',
      fatherSpouseName: cust.fatherSpouseName || '',
      customerType: cust.customerType || 'INDIVIDUAL',
      phone: cust.phone || '',
      altPhone: cust.altPhone || '',
      email: cust.email || '',
      address: cust.address || '',
      sameAsPermanent: cust.sameAsPermanent || 'Y',
      permAddress: cust.permAddress || '',
      city: cust.city || '',
      state: cust.state || '',
      postalCode: cust.postalCode || '',
      country: cust.country || '',
      occupation: cust.occupation || '',
      employerName: cust.employerName || '',
      annualIncome: cust.annualIncome !== null && cust.annualIncome !== undefined ? String(cust.annualIncome) : '',
      sourceOfFunds: cust.sourceOfFunds || '',
      bankName: cust.bankName || '',
      bankAccount: cust.bankAccount || '',
      ifscSwift: cust.ifscSwift || '',
      kycIdType: cust.kycIdType || 'AADHAAR',
      kycIdNumber: cust.kycIdNumber || '',
      kycIdIssueDate: cust.kycIdIssueDate || '',
      kycIdExpiryDate: cust.kycIdExpiryDate || '',
      kycTaxId: cust.kycTaxId || '',
      kycStatus: cust.kycStatus || 'PENDING',
      kycPepFlag: cust.kycPepFlag || 'N',
      kycRiskRating: cust.kycRiskRating || 'LOW',
      kycDocFilename: cust.kycDocFilename || '',
      kycDocPath: cust.kycDocPath || '',
      kycOcrRawText: cust.kycOcrRawText || '',
      kycRemarks: cust.kycRemarks || '',
      status: cust.status || 'Y'
    });
    resetOcrState();
    setErrorMsg(null);
    setSuccessMsg(null);
    setMode('EDIT');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const backToList = () => {
    resetOcrState();
    setErrorMsg(null);
    setMode('LIST');
  };

  const updateField = <K extends keyof CustomerFormState>(key: K, value: CustomerFormState[K]) => {
    setFormData((prev) => {
      const next = { ...prev, [key]: value };
      // Automatically keep Display Name synced if First/Middle/Last edited
      if (key === 'firstName' || key === 'middleName' || key === 'lastName') {
        const combined = [next.firstName, next.middleName, next.lastName].map((s) => s.trim()).filter(Boolean).join(' ');
        if (combined) next.customerName = combined;
      }
      return next;
    });
  };

  const handleFileSelected = (file: File | null) => {
    if (!file) return;
    setSelectedFile(file);
    setOcrResult(null);
    setErrorMsg(null);
    if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    if (file.type.startsWith('image/')) {
      setFilePreviewUrl(URL.createObjectURL(file));
    } else {
      setFilePreviewUrl(null);
    }
  };

  const handleScanDocument = async () => {
    if (!selectedFile) {
      setErrorMsg('Please select an image or PDF identity document first.');
      return;
    }
    setIsScanning(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await customerService.scanKycDocument(selectedFile);
      if (!res.success || !res.data) {
        setErrorMsg(res.message || 'OCR scanning failed. Please try a clearer image or PDF.');
        return;
      }
      const data = res.data;
      setOcrResult(data);
      const ex = data.extracted;
      const filled = new Set<string>();

      setFormData((prev) => {
        const next = { ...prev };
        const apply = <K extends keyof CustomerFormState>(key: K, val?: string) => {
          if (val && val.trim()) {
            next[key] = val.trim() as CustomerFormState[K];
            filled.add(String(key));
          }
        };

        apply('kycIdType', ex.kycIdType);
        apply('kycIdNumber', ex.kycIdNumber);
        apply('kycTaxId', ex.kycTaxId);
        apply('kycIdIssueDate', ex.kycIdIssueDate);
        apply('kycIdExpiryDate', ex.kycIdExpiryDate);
        apply('customerName', ex.customerName);
        apply('firstName', ex.firstName);
        apply('middleName', ex.middleName);
        apply('lastName', ex.lastName);
        apply('dob', ex.dob);
        apply('gender', ex.gender);
        apply('fatherSpouseName', ex.fatherSpouseName);
        apply('nationality', ex.nationality);
        apply('address', ex.address);
        apply('city', ex.city);
        apply('state', ex.state);
        apply('postalCode', ex.postalCode);
        apply('country', ex.country);
        apply('phone', ex.phone);
        apply('email', ex.email);

        next.kycDocFilename = data.savedDocument.fileName;
        next.kycDocPath = data.savedDocument.storedPath;
        next.kycOcrRawText = data.rawText;
        return next;
      });

      setAutoFilledSet(filled);
      setSuccessMsg(
        `${res.message || 'Document scanned successfully!'} Review the highlighted auto-filled fields below and click Save Customer.`
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.customerId.trim()) {
      setErrorMsg('Customer ID is required.');
      return;
    }
    if (!formData.firstName.trim()) {
      setErrorMsg('First Name is required.');
      return;
    }
    if (!formData.dob.trim()) {
      setErrorMsg('Date of Birth is required.');
      return;
    }
    if (!formData.phone.trim()) {
      setErrorMsg('Mobile Number is required.');
      return;
    }
    if (!formData.customerName.trim()) {
      setErrorMsg('Full Display Name is required.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const commonPayload = {
        customerName: formData.customerName.trim(),
        salutation: formData.salutation || null,
        firstName: formData.firstName.trim() || null,
        middleName: formData.middleName.trim() || null,
        lastName: formData.lastName.trim() || null,
        dob: formData.dob || null,
        gender: formData.gender || null,
        maritalStatus: formData.maritalStatus || null,
        religion: formData.religion.trim() || null,
        nationality: formData.nationality.trim() || null,
        fatherSpouseName: formData.fatherSpouseName.trim() || null,
        customerType: formData.customerType || 'INDIVIDUAL',
        phone: formData.phone.trim() || null,
        altPhone: formData.altPhone.trim() || null,
        email: formData.email.trim() || null,
        address: formData.address.trim() || null,
        sameAsPermanent: formData.sameAsPermanent,
        permAddress: formData.sameAsPermanent === 'Y' ? formData.address.trim() || null : formData.permAddress.trim() || null,
        city: formData.city.trim() || null,
        state: formData.state.trim() || null,
        postalCode: formData.postalCode.trim() || null,
        country: formData.country.trim() || null,
        occupation: formData.occupation.trim() || null,
        employerName: formData.employerName.trim() || null,
        annualIncome: formData.annualIncome ? Number(formData.annualIncome) : null,
        sourceOfFunds: formData.sourceOfFunds.trim() || null,
        bankName: formData.bankName.trim() || null,
        bankAccount: formData.bankAccount.trim() || null,
        ifscSwift: formData.ifscSwift.trim() || null,
        kycIdType: formData.kycIdType || null,
        kycIdNumber: formData.kycIdNumber.trim() || null,
        kycIdIssueDate: formData.kycIdIssueDate || null,
        kycIdExpiryDate: formData.kycIdExpiryDate || null,
        kycTaxId: formData.kycTaxId.trim() || null,
        kycStatus: formData.kycStatus,
        kycPepFlag: formData.kycPepFlag,
        kycRiskRating: formData.kycRiskRating,
        kycDocFilename: formData.kycDocFilename || null,
        kycDocPath: formData.kycDocPath || null,
        kycOcrRawText: formData.kycOcrRawText || null,
        kycRemarks: formData.kycRemarks.trim() || null,
        status: formData.status
      };

      if (mode === 'CREATE') {
        const payload: CreateCustomerInput = {
          customerId: formData.customerId.trim().toUpperCase(),
          ...commonPayload
        };
        const res = await customerService.createCustomer(payload);
        if (res.success) {
          setSuccessMsg(res.message || `Customer '${payload.customerId}' created successfully.`);
          setMode('LIST');
          resetOcrState();
          await fetchCustomers();
        } else {
          setErrorMsg(res.message || 'Failed to create customer');
        }
      } else if (mode === 'EDIT' && editingCustomerId) {
        const payload: UpdateCustomerInput = commonPayload;
        const res = await customerService.updateCustomer(editingCustomerId, payload);
        if (res.success) {
          setSuccessMsg(res.message || `Customer '${editingCustomerId}' updated successfully.`);
          setMode('LIST');
          resetOcrState();
          await fetchCustomers();
        } else {
          setErrorMsg(res.message || 'Failed to update customer');
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (customerId: string) => {
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await customerService.deleteCustomer(customerId);
      if (res.success) {
        setSuccessMsg(`Customer '${customerId}' deleted successfully.`);
        setConfirmDeleteId(null);
        await fetchCustomers();
      } else {
        setErrorMsg(res.message || 'Failed to delete customer');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const fieldRing = (key: string) =>
    autoFilledSet.has(key)
      ? 'border-indigo-400 bg-indigo-50/40 ring-1 ring-indigo-300'
      : 'border-slate-200 bg-white';

  const autoBadge = (key: string) =>
    autoFilledSet.has(key) ? (
      <span className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[10px] font-semibold">
        <Sparkles className="w-2.5 h-2.5" /> OCR
      </span>
    ) : null;

  const activeCount = customers.filter((c) => c.status === 'Y').length;
  const kycVerifiedCount = customers.filter((c) => c.kycStatus === 'VERIFIED').length;
  const kycPendingCount = customers.filter((c) => c.kycStatus !== 'VERIFIED').length;

  // =========================================================================
  // FULL-PAGE CREATE / EDIT VIEW (NO POPUP MODAL)
  // =========================================================================
  if (mode === 'CREATE' || mode === 'EDIT') {
    return (
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs font-medium text-slate-500">
          <Link to="/dashboard" className="hover:text-navy transition-colors">Dashboard</Link>
          <span className="text-slate-300">/</span>
          <span>Administration</span>
          <span className="text-slate-300">/</span>
          <button type="button" onClick={backToList} className="hover:text-navy transition-colors">
            Customers
          </button>
          <span className="text-slate-300">/</span>
          <span className="text-navy font-semibold">
            {mode === 'CREATE' ? 'New Customer & KYC Onboarding' : `Edit Customer (${editingCustomerId})`}
          </span>
        </nav>

        {/* Top Page Header */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={backToList}
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-navy transition-colors"
              title="Back to Customer Directory"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-navy tracking-tight">
                {mode === 'CREATE' ? 'New Customer & KYC Registration' : `Customer Profile & KYC — ${editingCustomerId}`}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload a National ID, Aadhaar Card, Passport, or PAN (Image or PDF) to scan via OCR and auto-fill customer &amp; KYC details.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={backToList}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Directory
          </button>
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* SMART OCR SCANNER PANEL */}
        <div className="bg-gradient-to-r from-indigo-50 via-white to-sky-50 rounded-2xl border border-indigo-200/80 p-6 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-600 text-white shadow-sm">
                <ScanLine className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  Smart KYC Document OCR Scanner
                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold uppercase">
                    Image &amp; PDF Auto-Fill
                  </span>
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Supports Aadhaar Card, National ID, Emirates ID, Passport, PAN Card, and Driving License in JPG, PNG, WEBP, or PDF format (max 10 MB).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf,.pdf,.jpg,.jpeg,.png,.webp,.bmp,.tiff"
                className="hidden"
                onChange={(e) => handleFileSelected(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-xs font-semibold shadow-xs"
              >
                <Upload className="w-4 h-4" />
                {selectedFile ? 'Change Document' : 'Upload ID / Aadhaar (Image or PDF)'}
              </button>
              <button
                type="button"
                disabled={!selectedFile || isScanning}
                onClick={handleScanDocument}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50"
              >
                {isScanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {isScanning ? 'Scanning Document...' : 'Scan & Auto-Fill Form'}
              </button>
            </div>
          </div>

          {/* Selected File Preview & OCR Result Summary */}
          {(selectedFile || formData.kycDocFilename) && (
            <div className="mt-4 pt-4 border-t border-indigo-100 flex flex-col md:flex-row items-start md:items-center gap-4">
              {filePreviewUrl ? (
                <img
                  src={filePreviewUrl}
                  alt="Uploaded KYC Preview"
                  className="w-28 h-20 object-cover rounded-lg border border-indigo-200 bg-white shadow-xs"
                />
              ) : (
                <div className="w-20 h-16 rounded-lg border border-indigo-200 bg-white flex flex-col items-center justify-center text-indigo-600">
                  <FileText className="w-6 h-6" />
                  <span className="text-[10px] font-bold mt-0.5">DOC</span>
                </div>
              )}

              <div className="flex-1 text-xs space-y-1">
                <div className="font-semibold text-slate-800">
                  Attached File: <span className="text-indigo-700">{selectedFile?.name || formData.kycDocFilename}</span>
                  {selectedFile && (
                    <span className="ml-2 text-slate-400">({(selectedFile.size / 1024).toFixed(1)} KB)</span>
                  )}
                </div>
                {ocrResult ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                      Detected: {ocrResult.extracted.detectedDocType}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">
                      Confidence: {ocrResult.confidence}%
                    </span>
                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-semibold">
                      Auto-Filled: {autoFilledSet.size} field(s)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRawOcr((v) => !v)}
                      className="inline-flex items-center gap-1 text-indigo-700 hover:underline font-semibold ml-1"
                    >
                      {showRawOcr ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {showRawOcr ? 'Hide Raw OCR Text' : 'Inspect Raw OCR Text'}
                    </button>
                  </div>
                ) : (
                  <p className="text-slate-500">
                    Click <strong>Scan &amp; Auto-Fill Form</strong> to extract Name, DOB, Gender, ID Number, Address, and Postal Code automatically.
                  </p>
                )}
              </div>
            </div>
          )}

          {showRawOcr && (ocrResult?.rawText || formData.kycOcrRawText) && (
            <pre className="mt-3 p-3 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono max-h-44 overflow-auto whitespace-pre-wrap">
              {ocrResult?.rawText || formData.kycOcrRawText}
            </pre>
          )}
        </div>

        {/* COMPREHENSIVE 4-SECTION CUSTOMER & KYC FORM */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* SECTION 1: IDENTITY & PERSONAL DETAILS */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
            <h3 className="text-sm font-bold text-navy uppercase tracking-wider mb-4 flex items-center gap-2 pb-3 border-b border-slate-100">
              <User className="w-4 h-4 text-indigo-600" />
              1. Identity &amp; Personal Information
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Customer ID *</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    required
                    disabled={mode === 'EDIT'}
                    maxLength={20}
                    value={formData.customerId}
                    onChange={(e) => updateField('customerId', e.target.value.toUpperCase())}
                    placeholder="e.g. CUST10001"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono disabled:bg-slate-100"
                  />
                  {mode === 'CREATE' && (
                    <button
                      type="button"
                      onClick={() => updateField('customerId', generateCustomerId())}
                      className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      title="Auto-generate ID"
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Customer Category</label>
                <select
                  value={formData.customerType}
                  onChange={(e) => updateField('customerType', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="INDIVIDUAL">Individual</option>
                  <option value="CORPORATE">Corporate / SME</option>
                  <option value="HNI">High Net Worth (HNI)</option>
                  <option value="VIP">VIP / Priority</option>
                  <option value="GROUP_MEMBER">Group Scheme Member</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Salutation</label>
                <select
                  value={formData.salutation}
                  onChange={(e) => updateField('salutation', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="MR">Mr.</option>
                  <option value="MRS">Mrs.</option>
                  <option value="MS">Ms.</option>
                  <option value="DR">Dr.</option>
                  <option value="PROF">Prof.</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Account Status</label>
                <select
                  value={formData.status}
                  onChange={(e) => updateField('status', e.target.value as 'Y' | 'N')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="Y">Active</option>
                  <option value="N">Disabled / Inactive</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  First Name <span className="text-red-500">*</span> {autoBadge('firstName')}
                </label>
                <input
                  type="text"
                  required
                  value={formData.firstName}
                  onChange={(e) => updateField('firstName', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('firstName')}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Middle Name {autoBadge('middleName')}
                </label>
                <input
                  type="text"
                  value={formData.middleName}
                  onChange={(e) => updateField('middleName', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('middleName')}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Last Name {autoBadge('lastName')}
                </label>
                <input
                  type="text"
                  value={formData.lastName}
                  onChange={(e) => updateField('lastName', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('lastName')}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Full Display Name * {autoBadge('customerName')}
                </label>
                <input
                  type="text"
                  required
                  value={formData.customerName}
                  onChange={(e) => updateField('customerName', e.target.value)}
                  placeholder="Full legal name"
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('customerName')}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Date of Birth <span className="text-red-500">*</span> {autoBadge('dob')}
                </label>
                <input
                  type="date"
                  required
                  value={formData.dob}
                  onChange={(e) => updateField('dob', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('dob')}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Gender {autoBadge('gender')}
                </label>
                <select
                  value={formData.gender}
                  onChange={(e) => updateField('gender', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('gender')}`}
                >
                  <option value="">-- Select --</option>
                  <option value="M">Male</option>
                  <option value="F">Female</option>
                  <option value="O">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Marital Status</label>
                <select
                  value={formData.maritalStatus}
                  onChange={(e) => updateField('maritalStatus', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="">-- Select --</option>
                  <option value="S">Single</option>
                  <option value="M">Married</option>
                  <option value="D">Divorced</option>
                  <option value="W">Widowed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nationality {autoBadge('nationality')}
                </label>
                <input
                  type="text"
                  value={formData.nationality}
                  onChange={(e) => updateField('nationality', e.target.value)}
                  placeholder="e.g. Indian"
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('nationality')}`}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Father / Spouse Name {autoBadge('fatherSpouseName')}
                </label>
                <input
                  type="text"
                  value={formData.fatherSpouseName}
                  onChange={(e) => updateField('fatherSpouseName', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('fatherSpouseName')}`}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Religion (Optional)</label>
                <input
                  type="text"
                  value={formData.religion}
                  onChange={(e) => updateField('religion', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: CONTACT & ADDRESS */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
            <h3 className="text-sm font-bold text-navy uppercase tracking-wider mb-4 flex items-center gap-2 pb-3 border-b border-slate-100">
              <MapPin className="w-4 h-4 text-emerald-600" />
              2. Contact &amp; Address Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Mobile / Primary Phone <span className="text-red-500">*</span> {autoBadge('phone')}
                </label>
                <input
                  type="text"
                  required
                  value={formData.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="+91 9876543210"
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('phone')}`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Alternate Phone</label>
                <input
                  type="text"
                  value={formData.altPhone}
                  onChange={(e) => updateField('altPhone', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Email Address {autoBadge('email')}
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="customer@example.com"
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('email')}`}
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Correspondence Address {autoBadge('address')}
                </label>
                <textarea
                  rows={2}
                  value={formData.address}
                  onChange={(e) => updateField('address', e.target.value)}
                  placeholder="House/Flat No, Street, Locality"
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('address')}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  City / District {autoBadge('city')}
                </label>
                <input
                  type="text"
                  value={formData.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('city')}`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  State / Province {autoBadge('state')}
                </label>
                <input
                  type="text"
                  value={formData.state}
                  onChange={(e) => updateField('state', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('state')}`}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Postal / PIN {autoBadge('postalCode')}
                  </label>
                  <input
                    type="text"
                    value={formData.postalCode}
                    onChange={(e) => updateField('postalCode', e.target.value)}
                    className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('postalCode')}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Country {autoBadge('country')}
                  </label>
                  <input
                    type="text"
                    value={formData.country}
                    onChange={(e) => updateField('country', e.target.value)}
                    className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('country')}`}
                  />
                </div>
              </div>

              <div className="sm:col-span-2 lg:col-span-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.sameAsPermanent === 'Y'}
                    onChange={(e) => updateField('sameAsPermanent', e.target.checked ? 'Y' : 'N')}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  Permanent Address is the same as Correspondence Address
                </label>
              </div>

              {formData.sameAsPermanent === 'N' && (
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Permanent Address</label>
                  <textarea
                    rows={2}
                    value={formData.permAddress}
                    onChange={(e) => updateField('permAddress', e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              )}
            </div>
          </div>

          {/* SECTION 3: KYC & COMPLIANCE VERIFICATION */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
            <h3 className="text-sm font-bold text-navy uppercase tracking-wider mb-4 flex items-center gap-2 pb-3 border-b border-slate-100">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              3. KYC &amp; Regulatory Compliance
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ID Document Type {autoBadge('kycIdType')}
                </label>
                <select
                  value={formData.kycIdType}
                  onChange={(e) => updateField('kycIdType', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('kycIdType')}`}
                >
                  <option value="AADHAAR">Aadhaar Card</option>
                  <option value="NATIONAL_ID">National ID / Civil ID</option>
                  <option value="PASSPORT">Passport</option>
                  <option value="PAN">PAN Card</option>
                  <option value="EMIRATES_ID">Emirates ID</option>
                  <option value="DRIVING_LICENSE">Driving License</option>
                  <option value="VOTER_ID">Voter ID</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ID Number {autoBadge('kycIdNumber')}
                </label>
                <input
                  type="text"
                  value={formData.kycIdNumber}
                  onChange={(e) => updateField('kycIdNumber', e.target.value)}
                  placeholder="e.g. 1234 5678 9012"
                  className={`w-full px-3 py-2 border rounded-lg text-sm font-mono ${fieldRing('kycIdNumber')}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tax ID / PAN / TIN {autoBadge('kycTaxId')}
                </label>
                <input
                  type="text"
                  value={formData.kycTaxId}
                  onChange={(e) => updateField('kycTaxId', e.target.value.toUpperCase())}
                  placeholder="e.g. ABCDE1234F"
                  className={`w-full px-3 py-2 border rounded-lg text-sm font-mono ${fieldRing('kycTaxId')}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">KYC Verification Status</label>
                <select
                  value={formData.kycStatus}
                  onChange={(e) => updateField('kycStatus', e.target.value as KycStatus)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-semibold"
                >
                  <option value="PENDING">PENDING</option>
                  <option value="VERIFIED">VERIFIED</option>
                  <option value="REJECTED">REJECTED</option>
                  <option value="EXPIRED">EXPIRED</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ID Issue Date {autoBadge('kycIdIssueDate')}
                </label>
                <input
                  type="date"
                  value={formData.kycIdIssueDate}
                  onChange={(e) => updateField('kycIdIssueDate', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('kycIdIssueDate')}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ID Expiry Date {autoBadge('kycIdExpiryDate')}
                </label>
                <input
                  type="date"
                  value={formData.kycIdExpiryDate}
                  onChange={(e) => updateField('kycIdExpiryDate', e.target.value)}
                  className={`w-full px-3 py-2 border rounded-lg text-sm ${fieldRing('kycIdExpiryDate')}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">AML / KYC Risk Rating</label>
                <select
                  value={formData.kycRiskRating}
                  onChange={(e) => updateField('kycRiskRating', e.target.value as KycRiskRating)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="LOW">Low Risk</option>
                  <option value="MEDIUM">Medium Risk</option>
                  <option value="HIGH">High Risk (Enhanced Due Diligence)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Politically Exposed Person (PEP)</label>
                <select
                  value={formData.kycPepFlag}
                  onChange={(e) => updateField('kycPepFlag', e.target.value as 'Y' | 'N')}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="N">No</option>
                  <option value="Y">Yes (PEP Flagged)</option>
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 mb-1">KYC Compliance Remarks</label>
                <input
                  type="text"
                  value={formData.kycRemarks}
                  onChange={(e) => updateField('kycRemarks', e.target.value)}
                  placeholder="Verification notes, EDD findings, or document observations..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
            </div>
          </div>

          {/* SECTION 4: EMPLOYMENT, FINANCIAL & BANKING */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
            <h3 className="text-sm font-bold text-navy uppercase tracking-wider mb-4 flex items-center gap-2 pb-3 border-b border-slate-100">
              <Briefcase className="w-4 h-4 text-amber-600" />
              4. Employment, Financial &amp; Banking Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Occupation</label>
                <input
                  type="text"
                  value={formData.occupation}
                  onChange={(e) => updateField('occupation', e.target.value)}
                  placeholder="e.g. Software Engineer, Business Owner"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Employer / Organization</label>
                <input
                  type="text"
                  value={formData.employerName}
                  onChange={(e) => updateField('employerName', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Annual Income ({ccy})</label>
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={formData.annualIncome}
                  onChange={(e) => updateField('annualIncome', e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Source of Funds</label>
                <select
                  value={formData.sourceOfFunds}
                  onChange={(e) => updateField('sourceOfFunds', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="">-- Select --</option>
                  <option value="SALARY">Salary / Employment</option>
                  <option value="BUSINESS">Business Income</option>
                  <option value="INVESTMENTS">Investments / Dividends</option>
                  <option value="PENSION">Pension / Retirement Corpus</option>
                  <option value="SAVINGS">Personal Savings</option>
                  <option value="INHERITANCE">Inheritance</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Bank Name</label>
                <input
                  type="text"
                  value={formData.bankName}
                  onChange={(e) => updateField('bankName', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Account / IBAN</label>
                  <input
                    type="text"
                    value={formData.bankAccount}
                    onChange={(e) => updateField('bankAccount', e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">IFSC / SWIFT</label>
                  <input
                    type="text"
                    value={formData.ifscSwift}
                    onChange={(e) => updateField('ifscSwift', e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* BOTTOM ACTION BAR */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={backToList}
              className="px-5 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-navy hover:bg-navy-light text-white text-sm font-semibold shadow-sm disabled:opacity-50"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {mode === 'CREATE' ? 'Save New Customer & KYC' : 'Update Customer & KYC'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // =========================================================================
  // DIRECTORY LIST VIEW
  // =========================================================================
  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs font-medium text-slate-500">
        <Link to="/dashboard" className="hover:text-navy transition-colors">Dashboard</Link>
        <span className="text-slate-300">/</span>
        <span>Administration</span>
        <span className="text-slate-300">/</span>
        <span className="text-navy font-semibold">Customers &amp; KYC</span>
      </nav>

      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy tracking-tight">Customer &amp; KYC Management</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Comprehensive customer master with full KYC compliance and OCR document auto-fill (Aadhaar, National ID, Passport, PAN).
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchCustomers}
            className="p-2.5 rounded-lg border border-slate-200 text-slate-600 hover:text-navy hover:bg-slate-50 transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={openCreatePage}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-navy hover:bg-navy-light text-white text-xs font-semibold shadow-xs transition-all"
          >
            <UserPlus className="w-4 h-4" />
            <span>New Customer &amp; KYC</span>
          </button>
        </div>
      </div>

      {/* Alerts */}
      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5 shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2.5 shadow-xs">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs">
          <span className="text-xs font-semibold text-slate-500 uppercase">Total Customers</span>
          <p className="text-2xl font-extrabold text-navy mt-1">{customers.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs">
          <span className="text-xs font-semibold text-slate-500 uppercase">Active Accounts</span>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">{activeCount}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs">
          <span className="text-xs font-semibold text-slate-500 uppercase">KYC Verified</span>
          <p className="text-2xl font-extrabold text-indigo-700 mt-1">{kycVerifiedCount}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-xs">
          <span className="text-xs font-semibold text-slate-500 uppercase">KYC Pending / Action</span>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">{kycPendingCount}</p>
        </div>
      </div>

      {/* Directory Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Customer ID, Name, Email, Mobile, or KYC ID..."
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'VERIFIED', 'PENDING', 'REJECTED', 'EXPIRED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setKycFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  kycFilter === st
                    ? 'bg-navy text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st === 'ALL' ? 'All KYC' : st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="px-4 py-3">Customer ID</th>
                <th className="px-4 py-3">Name &amp; Category</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">KYC ID Document</th>
                <th className="px-4 py-3">KYC Status / Risk</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                    Loading customers...
                  </td>
                </tr>
              ) : pagination.pageItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No customers found matching your filter.
                  </td>
                </tr>
              ) : (
                pagination.pageItems.map((c) => (
                  <tr key={c.customerId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-indigo-700">{c.customerId}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{c.customerName}</div>
                      <div className="text-xs text-slate-400">
                        {c.customerType || 'INDIVIDUAL'}
                        {c.dob ? ` • DOB: ${c.dob}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{c.phone || '—'}</div>
                      <div className="text-slate-400">{c.email || '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {c.kycIdNumber ? (
                        <div>
                          <span className="font-semibold text-slate-700">{c.kycIdType || 'ID'}</span>
                          <div className="font-mono text-slate-500">{c.kycIdNumber}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Not Captured</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            c.kycStatus === 'VERIFIED'
                              ? 'bg-emerald-50 text-emerald-700'
                              : c.kycStatus === 'REJECTED' || c.kycStatus === 'EXPIRED'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {c.kycStatus}
                        </span>
                        {c.kycRiskRating && c.kycRiskRating !== 'LOW' && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                            {c.kycRiskRating}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {c.status === 'Y' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
                          <CheckCircle2 className="w-3 h-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                          <XCircle className="w-3 h-3" /> Disabled
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {confirmDeleteId === c.customerId ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleDelete(c.customerId)}
                            className="px-2.5 py-1 rounded bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 rounded bg-slate-100 text-slate-600 text-xs font-semibold hover:bg-slate-200"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditPage(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-indigo-700 hover:bg-indigo-50 text-xs font-semibold"
                            title="Edit Customer & KYC"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(c.customerId)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                            title="Delete Customer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          pageSize={pagination.pageSize}
          onPageChange={pagination.setPage}
        />
      </div>
    </div>
  );
};

export default CustomersPage;
