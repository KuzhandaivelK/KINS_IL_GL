import React from 'react';
import { getCurrencyCode } from '../utils/currency';
import { Printer, X, ShieldCheck, FileCheck2 } from 'lucide-react';
import { PolicyEndorsementRecord } from '../types/endorsement';

interface EndorsementSlipModalProps {
  endorsement: PolicyEndorsementRecord;
  policyInfo: {
    POL_NO: string;
    POL_PROD_CODE?: string;
    POL_SUM_ASSURED?: number;
    POL_PAY_FREQ?: string;
    POL_INCEPTION_DATE?: string;
    POL_MATURITY_DATE?: string;
    POL_STATUS?: string;
  };
  insuredName?: string;
  onClose: () => void;
}

function safeParseJson(raw?: string | null): Record<string, any> | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function formatFieldValue(val: any): string {
  if (val === null || val === undefined || val === '') return '—';
  if (Array.isArray(val)) {
    return val
      .map((item, idx) =>
        typeof item === 'object'
          ? `#${idx + 1}: ${item.name || item.PBN_NAME || JSON.stringify(item)}${item.sharePct || item.PBN_SHARE_PCT ? ` (${item.sharePct ?? item.PBN_SHARE_PCT}%)` : ''}`
          : String(item)
      )
      .join('; ');
  }
  if (typeof val === 'object') return JSON.stringify(val);
  if (typeof val === 'number') return val.toLocaleString(undefined, { maximumFractionDigits: 3 });
  return String(val);
}

export const EndorsementSlipModal: React.FC<EndorsementSlipModalProps> = ({
  endorsement,
  policyInfo,
  insuredName,
  onClose
}) => {
  const prevObj = safeParseJson(endorsement.PREV_VALUE_JSON);
  const newObj = safeParseJson(endorsement.NEW_VALUE_JSON);

  const allKeys = Array.from(
    new Set([...(prevObj ? Object.keys(prevObj) : []), ...(newObj ? Object.keys(newObj) : [])])
  );

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Sticky Top Action Bar (hidden on print) */}
        <div className="shrink-0 bg-gradient-to-r from-indigo-900 to-slate-900 px-5 py-3.5 text-white flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="w-5 h-5 text-emerald-300" />
            <div>
              <h3 className="text-sm font-bold tracking-wide">Official Policy Endorsement Slip</h3>
              <p className="text-[11px] text-indigo-200 font-mono">{endorsement.ENDORSEMENT_NO}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-bold shadow-sm transition"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-white/75 hover:text-white rounded-lg hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Printable Slip Body */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 bg-white">
          {/* Formal Letterhead */}
          <div className="border-b-2 border-indigo-900 pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-indigo-900 font-extrabold text-lg tracking-tight">
                <ShieldCheck className="w-6 h-6 text-indigo-700" />
                KINS ENTERPRISE LIFE INSURANCE
              </div>
              <p className="text-[11px] text-slate-500 uppercase tracking-widest mt-0.5">
                Policy Administration & Contractual Endorsement Certificate
              </p>
            </div>
            <div className="sm:text-right">
              <div className="inline-block px-3 py-1 rounded bg-indigo-50 border border-indigo-200 text-indigo-900 font-mono text-xs font-bold">
                SLIP NO: {endorsement.ENDORSEMENT_NO}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Issued On: {endorsement.CREATED_ON?.split(' ')[0] || new Date().toISOString().split('T')[0]}
              </div>
            </div>
          </div>

          {/* Contract & Endorsement Metadata */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-500">Policy Number</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">{policyInfo.POL_NO}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-500">Life Assured</div>
              <div className="font-semibold text-slate-900 mt-0.5">{insuredName || policyInfo.POL_NO}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-500">Product Code</div>
              <div className="font-semibold text-slate-900 mt-0.5">{policyInfo.POL_PROD_CODE || '—'}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-500">Endorsement Type</div>
              <div className="font-bold text-indigo-800 mt-0.5">{endorsement.ENDORSEMENT_TYPE.replace(/_/g, ' ')}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-500">Category</div>
              <div className="font-semibold text-slate-900 mt-0.5">{endorsement.ENDORSEMENT_CATEGORY}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-500">Effective Date</div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5">{endorsement.EFFECTIVE_DATE}</div>
            </div>
          </div>

          {/* Endorsement Clause Statement */}
          <div className="text-xs text-slate-700 leading-relaxed border-l-4 border-indigo-600 pl-4 py-1 bg-indigo-50/40 rounded-r-lg">
            It is hereby declared and agreed that, effective <strong>{endorsement.EFFECTIVE_DATE}</strong>, Policy No.{' '}
            <strong className="font-mono">{policyInfo.POL_NO}</strong> issued on the life of{' '}
            <strong>{insuredName || policyInfo.POL_NO}</strong> is formally amended as detailed below. All other terms,
            conditions, privileges, and exclusions of the original Policy Contract remain unaltered and in full force.
          </div>

          {/* Before vs After Schedule */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              Schedule of Contractual Alterations
            </h4>
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-700 uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-3.5 py-2 text-left">Amended Field</th>
                    <th className="px-3.5 py-2 text-left">Prior Contract Value</th>
                    <th className="px-3.5 py-2 text-left">Endorsed New Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allKeys.length > 0 ? (
                    allKeys.map((key) => (
                      <tr key={key}>
                        <td className="px-3.5 py-2.5 font-semibold text-slate-800 capitalize">
                          {key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ')}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600">
                          {formatFieldValue(prevObj?.[key])}
                        </td>
                        <td className="px-3.5 py-2.5 font-bold text-emerald-800">
                          {formatFieldValue(newObj?.[key])}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={3} className="px-3.5 py-3 text-slate-600">
                        {endorsement.REASON}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Financial Impact & Reason */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
              <div className="text-[10px] font-bold uppercase text-slate-500">Reason / Justification</div>
              <div className="text-slate-800 font-medium mt-1">{endorsement.REASON}</div>
              {endorsement.REMARKS && (
                <div className="text-slate-500 italic mt-1">Remarks: {endorsement.REMARKS}</div>
              )}
            </div>
            <div className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/50 flex flex-col justify-center">
              <div className="text-[10px] font-bold uppercase text-indigo-700">Premium Adjustment Impact</div>
              <div className="text-lg font-extrabold font-mono text-indigo-900 mt-0.5">
                {Number(endorsement.PREMIUM_IMPACT || 0) > 0
                  ? `+ ${getCurrencyCode()} ${Number(endorsement.PREMIUM_IMPACT).toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                  : Number(endorsement.PREMIUM_IMPACT || 0) < 0
                    ? `- ${getCurrencyCode()} ${Math.abs(Number(endorsement.PREMIUM_IMPACT)).toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                    : `${getCurrencyCode()} 0.00 (No Financial Impact)`}
              </div>
            </div>
          </div>

          {/* Authorization Footer */}
          <div className="pt-6 border-t border-slate-200 grid grid-cols-2 gap-6 text-xs">
            <div>
              <div className="text-slate-500">Authorized By:</div>
              <div className="font-bold text-slate-900 mt-1">{endorsement.APPROVED_BY || endorsement.CREATED_BY}</div>
              <div className="text-[11px] text-slate-500 font-mono">
                Date: {endorsement.APPROVED_ON?.split(' ')[0] || endorsement.CREATED_ON?.split(' ')[0]}
              </div>
            </div>
            <div className="text-right">
              <div className="inline-block border-t border-slate-400 pt-1.5 px-6 mt-6 text-[11px] font-semibold text-slate-700">
                Authorized Signatory — Policy Administration
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Bottom Close Bar (hidden on print) */}
        <div className="shrink-0 px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100"
          >
            Close Slip
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-sm"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Endorsement Slip
          </button>
        </div>
      </div>
    </div>
  );
};
