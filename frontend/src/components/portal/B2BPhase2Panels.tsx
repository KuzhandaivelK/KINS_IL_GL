import React, { useEffect, useRef, useState } from 'react';
import { getCurrencyCode } from '../../utils/currency';
import {
  Calculator,
  FilePlus2,
  Upload,
  Download,
  Users,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  FileSpreadsheet
} from 'lucide-react';
import { portalService } from '../../services/portalService';

/* ========================================================================= */
/* 1. B2B AUTHORIZED PRODUCT QUOTATION & INDIVIDUAL PROPOSAL SUBMISSION      */
/* ========================================================================= */
export const B2BQuoteProposalPanel: React.FC<{
  onSuccess: (m: string) => void;
  onError: (m: string) => void;
  onRefresh: () => void;
}> = ({ onSuccess, onError, onRefresh }) => {
  const [products, setProducts] = useState<any[]>([]);
  const [loadingProds, setLoadingProds] = useState(true);

  // Form fields
  const [prodCode, setProdCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [dob, setDob] = useState('1990-05-15');
  const [gender, setGender] = useState<'M' | 'F' | 'O'>('M');
  const [term, setTerm] = useState(20);
  const [sumAssured, setSumAssured] = useState(500000);
  const [payFreq, setPayFreq] = useState('ANNUAL');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [payrollCode, setPayrollCode] = useState('');
  const [occupation, setOccupation] = useState('Corporate Employee');
  const [annualIncome, setAnnualIncome] = useState(85000);
  const [smokerYn, setSmokerYn] = useState<'N' | 'Y'>('N');
  const [nomineeName, setNomineeName] = useState('');
  const [nomineeRelation, setNomineeRelation] = useState('SPOUSE');

  // Quote state
  const [quoteResult, setQuoteResult] = useState<any>(null);
  const [quoting, setQuoting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadProducts = async () => {
    setLoadingProds(true);
    try {
      const list = await portalService.b2bGetProducts();
      const quotable = list.filter((p: any) => p.CAN_QUOTE_YN === 'Y');
      setProducts(quotable);
      if (quotable.length > 0 && !prodCode) {
        setProdCode(quotable[0].PROD_CODE);
      }
    } catch (err: any) {
      onError(err.message || 'Failed to load authorized products');
    } finally {
      setLoadingProds(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const selectedProduct = products.find(p => p.PROD_CODE === prodCode);
  const computedAge = Math.max(18, Math.min(70, new Date().getFullYear() - new Date(dob || '1990-01-01').getFullYear()));

  const handleQuote = async () => {
    if (!prodCode) return;
    setQuoting(true);
    try {
      const calc = await portalService.b2bCalculatePremium({
        prodCode,
        age: computedAge,
        term,
        gender,
        sumAssured,
        payFreq
      });
      setQuoteResult(calc);
    } catch (err: any) {
      setQuoteResult(null);
      onError(err.message || 'Actuarial quotation failed');
    } finally {
      setQuoting(false);
    }
  };

  const handleSubmitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedProduct && selectedProduct.CAN_ISSUE_YN !== 'Y') {
      onError(`Your organization is only permitted to quote ${prodCode}, not submit proposals.`);
      return;
    }
    if (selectedProduct && Number(sumAssured) > Number(selectedProduct.MAX_SA_LIMIT || 5000000)) {
      onError(`Sum Assured exceeds your authorized partner limit ({getCurrencyCode()} {getCurrencyCode()} ${Number(selectedProduct.MAX_SA_LIMIT).toLocaleString()}).`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await portalService.b2bSubmitProposal({
        prodCode,
        fullName,
        dob,
        age: computedAge,
        gender,
        term,
        premPayTerm: term,
        sumAssured,
        payFreq,
        mobile,
        email,
        nationalId,
        payrollCode: payrollCode || undefined,
        occupation,
        annualIncome,
        smokerYn,
        nomineeName,
        nomineeRelation
      });
      onSuccess(res.message);
      setFullName('');
      setMobile('');
      setEmail('');
      setNationalId('');
      setNomineeName('');
      setQuoteResult(null);
      onRefresh();
    } catch (err: any) {
      onError(err.message || 'Partner proposal submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Authorized Products & Live Quote */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2">
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              Authorized Distribution Products ({products.length})
            </h3>
            <button type="button" onClick={loadProducts} className="text-xs text-indigo-600 font-bold hover:underline">
              Refresh
            </button>
          </div>
          {loadingProds ? (
            <div className="py-6 text-center text-xs text-gray-400">Loading product permissions...</div>
          ) : products.length === 0 ? (
            <div className="py-6 text-center text-xs text-amber-700 bg-amber-50 rounded-lg p-3">
              No products authorized for your organization yet. Contact Internal Admin to enable product access.
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {products.map(p => {
                const active = p.PROD_CODE === prodCode;
                return (
                  <button
                    key={p.PROD_CODE}
                    type="button"
                    onClick={() => { setProdCode(p.PROD_CODE); setQuoteResult(null); }}
                    className={`w-full text-left p-3 rounded-xl border transition-all text-xs ${
                      active ? 'border-indigo-600 bg-indigo-50/70' : 'border-gray-200 hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-indigo-700">{p.PROD_CODE}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                        Max SA: {getCurrencyCode()} {Number(p.MAX_SA_LIMIT || 0).toLocaleString()}
                      </span>
                    </div>
                    <div className="font-bold text-gray-900 mt-0.5">{p.PROD_NAME}</div>
                    <div className="text-[10px] text-gray-500 mt-0.5">
                      Quote: {p.CAN_QUOTE_YN === 'Y' ? 'Allowed' : 'Blocked'} &bull; Submit Proposal: {p.CAN_ISSUE_YN === 'Y' ? 'Allowed' : 'Quote-Only'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Actuarial Illustration Box */}
        <div className="bg-indigo-950 text-white p-5 rounded-xl shadow-xs space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Calculator className="w-4 h-4 text-cyan-300" />
              Instant Partner Quotation
            </h3>
            <button
              type="button"
              disabled={quoting || !prodCode}
              onClick={handleQuote}
              className="px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg font-bold text-xs flex items-center gap-1"
            >
              {quoting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Calculator className="w-3.5 h-3.5" />}
              <span>Generate Quote</span>
            </button>
          </div>
          <div className="text-[11px] text-indigo-200">
            Selected: <strong className="font-mono text-white">{prodCode || '-'}</strong> &bull; Age {computedAge} &bull; {term} Yrs &bull; SA {getCurrencyCode()} {Number(sumAssured).toLocaleString()} ({payFreq})
          </div>
          {quoteResult ? (
            <div className="bg-white/10 rounded-xl p-3.5 space-y-1.5 border border-white/15">
              <div className="flex justify-between">
                <span className="text-indigo-200">Tariff Rate:</span>
                <strong className="font-mono">{quoteResult.tariffRate ?? quoteResult.baseRate} / {quoteResult.ratePer || 1000}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-indigo-200">Net Annual Premium:</span>
                <strong className="font-mono">{getCurrencyCode()} {Number(quoteResult.netAnnualPremium || 0).toLocaleString()}</strong>
              </div>
              <div className="flex justify-between text-sm pt-1.5 border-t border-white/15">
                <span className="font-bold text-cyan-200">Installment Payable:</span>
                <strong className="font-mono text-emerald-300">{getCurrencyCode()} {Number(quoteResult.totalPayable || 0).toLocaleString()}</strong>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-indigo-300">
              Click "Generate Quote" to calculate live actuarial premium before submitting the client proposal.
            </p>
          )}
        </div>
      </div>

      {/* Right: Individual Proposal Enrollment Form */}
      <form onSubmit={handleSubmitProposal} className="lg:col-span-7 bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3.5 text-xs">
        <div className="border-b border-gray-100 pb-2.5">
          <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <FilePlus2 className="w-4 h-4 text-indigo-600" />
            Submit Individual Life Proposal (Tagged to Organization)
          </h2>
          <p className="text-[11px] text-gray-500">
            Creates a live proposal linked to your B2B partner organization for commission attribution &amp; underwriting.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-gray-700 mb-1">Life Assured Full Name *</label>
            <input type="text" required value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Customer full legal name" className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">National ID / Passport *</label>
            <input type="text" required value={nationalId} onChange={e => setNationalId(e.target.value)} placeholder="ID / Civil Number" className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Date of Birth *</label>
            <input type="date" required value={dob} onChange={e => setDob(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Gender / Smoker</label>
            <div className="grid grid-cols-2 gap-2">
              <select value={gender} onChange={e => setGender(e.target.value as any)} className="px-2 py-2 border border-gray-300 rounded-lg">
                <option value="M">Male</option>
                <option value="F">Female</option>
                <option value="O">Other</option>
              </select>
              <select value={smokerYn} onChange={e => setSmokerYn(e.target.value as any)} className="px-2 py-2 border border-gray-300 rounded-lg">
                <option value="N">Non-Smoker</option>
                <option value="Y">Smoker</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Customer Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="client@example.com" className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Mobile Number</label>
            <input type="text" value={mobile} onChange={e => setMobile(e.target.value)} placeholder="+968 9..." className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-gray-100">
          <div>
            <label className="block font-bold text-gray-700 mb-1">Sum Assured ({getCurrencyCode()})</label>
            <input type="number" min={1} step="any" required value={sumAssured} onChange={e => setSumAssured(Number(e.target.value))} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg font-mono" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Term (Yrs)</label>
            <input type="number" min={5} max={40} required value={term} onChange={e => setTerm(Number(e.target.value))} className="w-full px-2.5 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Pay Frequency</label>
            <select value={payFreq} onChange={e => setPayFreq(e.target.value)} className="w-full px-2 py-2 border border-gray-300 rounded-lg">
              <option value="ANNUAL">ANNUAL</option>
              <option value="SEMI_ANNUAL">SEMI_ANNUAL</option>
              <option value="QUARTERLY">QUARTERLY</option>
              <option value="MONTHLY">MONTHLY</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Payroll Code (Opt)</label>
            <input type="text" value={payrollCode} onChange={e => setPayrollCode(e.target.value.toUpperCase())} placeholder="e.g. CORP-01" className="w-full px-2.5 py-2 border border-gray-300 rounded-lg font-mono uppercase" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-bold text-gray-700 mb-1">Occupation</label>
            <input type="text" value={occupation} onChange={e => setOccupation(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Annual Income ({getCurrencyCode()})</label>
            <input type="number" value={annualIncome} onChange={e => setAnnualIncome(Number(e.target.value))} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Primary Nominee Name *</label>
            <input type="text" required value={nomineeName} onChange={e => setNomineeName(e.target.value)} placeholder="Beneficiary full name" className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label className="block font-bold text-gray-700 mb-1">Nominee Relationship</label>
            <select value={nomineeRelation} onChange={e => setNomineeRelation(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
              <option value="SPOUSE">Spouse</option>
              <option value="CHILD">Child</option>
              <option value="PARENT">Parent</option>
              <option value="SIBLING">Sibling</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || !prodCode}
          className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg font-bold flex items-center justify-center gap-2"
        >
          {submitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{submitting ? 'Submitting Proposal...' : 'Submit Partner Proposal'}</span>
        </button>
      </form>
    </div>
  );
};

/* ========================================================================= */
/* 2. B2B GROUP LIFE BULK EMPLOYEE CENSUS UPLOAD & EOI FLAGGING              */
/* ========================================================================= */
export const B2BGroupUploadPanel: React.FC<{
  defaultCorpName?: string;
  onSuccess: (m: string) => void;
  onError: (m: string) => void;
}> = ({ defaultCorpName, onSuccess, onError }) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [quotes, setQuotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const [corpName, setCorpName] = useState(defaultCorpName || '');
  const [prodCode, setProdCode] = useState('GL_TERM_01');
  const [freeCoverLimit, setFreeCoverLimit] = useState(250000);
  const [salaryMultiple, setSalaryMultiple] = useState(3);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const loadQuotes = async () => {
    setLoading(true);
    try {
      const list = await portalService.b2bGetGroupQuotes();
      setQuotes(list);
    } catch (err: any) {
      onError(err.message || 'Failed to load Group Life quotes');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuotes();
  }, []);

  useEffect(() => {
    if (defaultCorpName && !corpName) setCorpName(defaultCorpName);
  }, [defaultCorpName]);

  const handleDownloadTemplate = async () => {
    try {
      await portalService.b2bDownloadGroupTemplate();
    } catch (err: any) {
      onError(err.message || 'Failed to download template');
    }
  };

  const handleUploadCensus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      onError('Please choose an Excel (.xlsx) or CSV employee census file first.');
      return;
    }
    setUploading(true);
    try {
      const res = await portalService.b2bUploadGroupCensus(selectedFile, {
        corpName: corpName || 'Corporate Client',
        prodCode,
        freeCoverLimit,
        salaryMultiple
      });
      onSuccess(res.message);
      setSelectedFile(null);
      if (fileRef.current) fileRef.current.value = '';
      await loadQuotes();
    } catch (err: any) {
      onError(err.message || 'Bulk employee census upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleUploadCensus} className="lg:col-span-5 bg-white p-5 rounded-xl border border-indigo-200 shadow-xs space-y-3.5 text-xs">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
            <h2 className="text-sm font-bold text-indigo-950 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              Group Life Bulk Employee Census Upload
            </h2>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg font-bold text-[11px]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Template (.xlsx)</span>
            </button>
          </div>
          <p className="text-[11px] text-gray-500">
            Upload an Excel or CSV employee census. Any employee whose Sum Assured exceeds the Free Cover Limit (FCL) is automatically flagged for <strong>EOI (Evidence of Insurability)</strong>.
          </p>

          <div>
            <label className="block font-bold text-gray-700 mb-1">Corporate Client / Employer Name *</label>
            <input type="text" required value={corpName} onChange={e => setCorpName(e.target.value)} placeholder="e.g. Oman Energy Logistics LLC" className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-bold text-gray-700 mb-1">Group Product</label>
              <select value={prodCode} onChange={e => setProdCode(e.target.value)} className="w-full px-2 py-2 border border-gray-300 rounded-lg font-mono">
                <option value="GL_TERM_01">GL_TERM_01</option>
                <option value="GL_CREDIT_01">GL_CREDIT_01</option>
                <option value="GL_PA_01">GL_PA_01</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-gray-700 mb-1">FCL ({getCurrencyCode()})</label>
              <input type="number" min={10000} step={10000} value={freeCoverLimit} onChange={e => setFreeCoverLimit(Number(e.target.value))} className="w-full px-2 py-2 border border-gray-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-bold text-gray-700 mb-1">Salary Mult.</label>
              <input type="number" min={1} max={10} value={salaryMultiple} onChange={e => setSalaryMultiple(Number(e.target.value))} className="w-full px-2 py-2 border border-gray-300 rounded-lg font-mono" />
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-dashed border-indigo-300 rounded-xl space-y-2">
            <label className="block font-bold text-indigo-900">Employee Census File (.xlsx / .csv) *</label>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={e => setSelectedFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700"
            />
            {selectedFile && (
              <div className="text-[11px] font-mono text-emerald-700 flex items-center gap-1">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Ready: {selectedFile.name} ({Math.round(selectedFile.size / 1024)} KB)</span>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg font-bold flex items-center justify-center gap-2"
          >
            {uploading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>{uploading ? 'Processing Census & Rating Group...' : 'Upload Census & Generate Group Quote'}</span>
          </button>
        </form>

        <div className="lg:col-span-7 bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-gray-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-900">Organization Group Life Quotes ({quotes.length})</h3>
            <button type="button" onClick={loadQuotes} className="text-xs font-bold text-indigo-600 hover:underline flex items-center gap-1">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 text-gray-600 uppercase font-semibold">
                <tr>
                  <th className="py-2.5 px-3">Quote No</th>
                  <th className="py-2.5 px-3">Corporate Client</th>
                  <th className="py-2.5 px-3 text-center">Members / EOI</th>
                  <th className="py-2.5 px-3 text-right">Total SA</th>
                  <th className="py-2.5 px-3 text-right">Payable Prem</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {quotes.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-gray-400">
                      No Group Life quotes uploaded yet. Download the Excel template and upload your employee census!
                    </td>
                  </tr>
                ) : (
                  quotes.map(q => (
                    <tr key={q.GL_QUOTE_NO} className="hover:bg-indigo-50/20">
                      <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">
                        <div>{q.GL_QUOTE_NO}</div>
                        <div className="text-[10px] text-gray-400">{q.CREATED_ON}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-gray-900">{q.CORP_NAME}</div>
                        <div className="text-[10px] font-mono text-gray-500">{q.PROD_CODE} &bull; FCL {getCurrencyCode()} {Number(q.FREE_COVER_LIMIT || 0).toLocaleString()}</div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="font-mono font-bold">{q.TOTAL_MEMBERS || 0}</span>
                        {Number(q.EOI_COUNT || 0) > 0 && (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                            <AlertTriangle className="w-2.5 h-2.5" /> {q.EOI_COUNT} EOI
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">{getCurrencyCode()} {Number(q.TOTAL_SUM_ASSURED || 0).toLocaleString()}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">{getCurrencyCode()} {Number(q.TOTAL_PAYABLE || 0).toLocaleString()}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-800">{q.QUOTE_STATUS}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
