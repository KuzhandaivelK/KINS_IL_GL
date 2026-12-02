import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, KeyRound, User, ArrowLeft, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { portalService } from '../../../services/portalService';

const PARTNER_TYPES = [
  { value: 'BROKER', label: 'Insurance Broker' },
  { value: 'AGENT', label: 'Insurance Agent' },
  { value: 'CORP_AGENT', label: 'Corporate Agent' },
  { value: 'BANCASSURANCE', label: 'Bancassurance Partner' },
  { value: 'FIN_ADVISOR', label: 'Financial Advisor' },
  { value: 'AGGREGATOR', label: 'Insurance Aggregator' },
  { value: 'TPA', label: 'Third-Party Administrator (TPA)' },
  { value: 'CORP_POLICYHOLDER', label: 'Corporate / Group Policyholder' }
];

export const B2BLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login state
  const [username, setUsername] = useState('B2B_BROKER1');
  const [password, setPassword] = useState('Portal@123');

  // Organization registration state
  const [orgName, setOrgName] = useState('');
  const [partnerType, setPartnerType] = useState('BROKER');
  const [licenseNo, setLicenseNo] = useState('');
  const [countryCode, setCountryCode] = useState('OM');
  const [currencyCode, setCurrencyCode] = useState('USD');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [adminUserId, setAdminUserId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await portalService.b2bLogin(username, password);
      navigate('/b2b/dashboard');
    } catch (err: any) {
      setError(err.message || 'B2B partner login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await portalService.b2bRegisterOrg({
        orgName,
        partnerType,
        licenseNo,
        countryCode,
        currencyCode,
        contactName,
        contactEmail,
        contactPhone,
        adminUserId,
        adminPassword
      });
      setSuccess(res.message);
      setMode('login');
      setUsername(adminUserId.toUpperCase());
      setPassword('');
    } catch (err: any) {
      setError(err.message || 'Organization registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-950 via-slate-900 to-purple-950 flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
        <div className="bg-gradient-to-r from-indigo-700 to-purple-700 p-6 text-white">
          <button
            type="button"
            onClick={() => navigate('/portal')}
            className="inline-flex items-center gap-1 text-xs text-indigo-100 hover:text-white mb-3"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All KINSURE Portals</span>
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
              <Building2 className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-indigo-200">
                KINSURE LIFE PLATFORM
              </div>
              <h1 className="text-lg font-extrabold">B2B Distribution Partner Portal</h1>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 border-b border-gray-200 bg-gray-50 text-xs font-bold">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(null); }}
            className={`py-3 ${mode === 'login' ? 'bg-white text-indigo-700 border-b-2 border-indigo-600' : 'text-gray-500'}`}
          >
            Partner Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(null); }}
            className={`py-3 ${mode === 'register' ? 'bg-white text-indigo-700 border-b-2 border-indigo-600' : 'text-gray-500'}`}
          >
            Register Organization
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Partner Login ID or Email</label>
                <div className="relative">
                  <User className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Password</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
              <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-lg text-[11px] text-indigo-900">
                <strong>Sample Approved Broker:</strong> <code className="font-mono">B2B_BROKER1</code> / <code className="font-mono">Portal@123</code>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-sm font-bold flex items-center justify-center gap-2"
              >
                {loading && <RefreshCw className="w-4 h-4 animate-spin" />}
                <span>{loading ? 'Authenticating...' : 'Sign In to Partner Portal'}</span>
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegisterOrg} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-gray-700 mb-1">Organization Legal Name *</label>
                  <input type="text" required value={orgName} onChange={e => setOrgName(e.target.value)} placeholder="e.g. Horizon Life Brokers LLC" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Partner / Intermediary Type *</label>
                  <select value={partnerType} onChange={e => setPartnerType(e.target.value)} className="w-full px-2 py-2 border border-gray-300 rounded-lg">
                    {PARTNER_TYPES.map(pt => (
                      <option key={pt.value} value={pt.value}>{pt.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Regulatory License / CR No</label>
                  <input type="text" value={licenseNo} onChange={e => setLicenseNo(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Country Code</label>
                  <input type="text" maxLength={5} value={countryCode} onChange={e => setCountryCode(e.target.value.toUpperCase())} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono uppercase" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Currency</label>
                  <input type="text" maxLength={5} value={currencyCode} onChange={e => setCurrencyCode(e.target.value.toUpperCase())} className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono uppercase" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Primary Contact Name *</label>
                  <input type="text" required value={contactName} onChange={e => setContactName(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Contact Email *</label>
                  <input type="email" required value={contactEmail} onChange={e => setContactEmail(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Contact Phone</label>
                  <input type="text" value={contactPhone} onChange={e => setContactPhone(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Admin Login ID (max 20) *</label>
                  <input type="text" required maxLength={20} value={adminUserId} onChange={e => setAdminUserId(e.target.value.toUpperCase())} placeholder="e.g. BRK_HORIZON" className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono uppercase" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-gray-700 mb-1">Admin Password (min 6 chars) *</label>
                  <input type="password" required minLength={6} value={adminPassword} onChange={e => setAdminPassword(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                </div>
              </div>
              <button type="submit" disabled={loading} className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm font-bold">
                {loading ? 'Submitting Onboarding...' : 'Submit Organization for Admin Approval'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default B2BLoginPage;
