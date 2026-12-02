import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, User, Building2, ShieldCheck, ArrowRight, Globe, Lock, Download } from 'lucide-react';

export const PortalGatewayPage: React.FC = () => {
  const navigate = useNavigate();

  const portals = [
    {
      title: 'B2C — Direct Customer Portal',
      subtitle: 'For Individual Policyholders & Prospects',
      desc: 'Self-service customer registration with OTP verification, KYC profile, live product catalogue & PKG_TARIFF premium calculator, policy benefits, payment history, servicing requests, and support.',
      path: '/b2c/login',
      accent: 'from-blue-600 to-cyan-600',
      badge: 'Direct-to-Consumer',
      icon: User,
      demoHint: 'Sample Account: customer@kinsure.com / Portal@123'
    },
    {
      title: 'B2B — Distribution Partner Portal',
      subtitle: 'Agents, Brokers, Bancassurance, TPAs & Corporates',
      desc: 'Organization-isolated partner workspace for onboarding, branch & staff management, individual/group business tracking, endorsement requests, claims visibility, and commission statements.',
      path: '/b2b/login',
      accent: 'from-indigo-600 to-purple-600',
      badge: '8 Partner Types',
      icon: Building2,
      demoHint: 'Sample Broker: B2B_BROKER1 / Portal@123'
    },
    {
      title: 'Internal Insurance Administration Portal',
      subtitle: 'Underwriters, Operations, Claims, Finance & Reinsurance',
      desc: 'Core enterprise administration console featuring Product & Rating Factory, Underwriting Workflow, Policy Servicing, Bulk Payroll, Claims, Commission Hierarchy, Reinsurance, and Regulatory BI.',
      path: '/login',
      accent: 'from-slate-800 to-blue-900',
      badge: 'Core Admin Engine',
      icon: ShieldCheck,
      demoHint: 'Core Staff Credentials (MTBL_USER)'
    }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 text-white flex flex-col justify-between p-6">
      <div className="max-w-6xl mx-auto w-full pt-8 space-y-10">
        {/* Top Brand Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-lg">
              <Shield className="w-7 h-7 text-white" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-cyan-300">
                Enterprise Life Insurance Digital Platform
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                KINSURE LIFE PLATFORM
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-blue-200">
            <a
              href="/docs/KINSURE_B2B_B2C_Portal_User_Manual.pdf"
              download="KINSURE_B2B_B2C_Portal_User_Manual.pdf"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold shadow-md transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>User Manual (PDF)</span>
            </a>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-white/15">
              <Globe className="w-3.5 h-3.5 text-cyan-300" />
              Multi-Tenant &bull; Multi-Country Ready
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-white/15">
              <Lock className="w-3.5 h-3.5 text-emerald-300" />
              Oracle 19c &bull; RBAC Isolated
            </span>
          </div>
        </div>

        {/* Intro */}
        <div className="max-w-3xl">
          <h2 className="text-xl sm:text-2xl font-bold text-white">
            Select Your Distribution Channel or Administration Console
          </h2>
          <p className="text-sm text-blue-200/80 mt-2">
            All three digital channels operate on a single unified Oracle 19c core insurance engine with strict customer and organization-level data isolation.
          </p>
        </div>

        {/* 3 Portal Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {portals.map(p => {
            const Icon = p.icon;
            return (
              <div
                key={p.title}
                onClick={() => navigate(p.path)}
                className="group cursor-pointer bg-white/5 hover:bg-white/10 border border-white/15 hover:border-cyan-400/50 rounded-2xl p-6 flex flex-col justify-between transition-all shadow-xl"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${p.accent} flex items-center justify-center shadow-md`}>
                      <Icon className="w-6 h-6 text-white" />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white/10 text-cyan-200 border border-white/15">
                      {p.badge}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-white group-hover:text-cyan-300 transition-colors">
                      {p.title}
                    </h3>
                    <p className="text-xs text-cyan-200/90 font-medium mt-0.5">{p.subtitle}</p>
                  </div>

                  <p className="text-xs text-blue-100/75 leading-relaxed">{p.desc}</p>
                </div>

                <div className="pt-5 mt-5 border-t border-white/10 space-y-3">
                  <div className="text-[11px] font-mono text-amber-200/90 bg-black/25 px-2.5 py-1.5 rounded-lg border border-white/10">
                    {p.demoHint}
                  </div>
                  <button
                    type="button"
                    className={`w-full py-2.5 px-4 rounded-xl bg-gradient-to-r ${p.accent} text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md group-hover:scale-[1.01] transition-transform`}
                  >
                    <span>Launch Portal</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="max-w-6xl mx-auto w-full pt-10 text-center text-xs text-blue-300/60">
        KINSURE LIFE PLATFORM &bull; Enterprise B2B &amp; B2C Life Insurance Digital Core &bull; Powered by Oracle 19c, Node.js &amp; React TypeScript
      </div>
    </div>
  );
};

export default PortalGatewayPage;
