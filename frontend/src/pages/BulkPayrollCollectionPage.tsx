import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, ChevronRight, ArrowLeft } from 'lucide-react';
import { BulkPayrollCollectionPanel } from '../components/BulkPayrollCollectionPanel';

export const BulkPayrollCollectionPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
            <span>Individual Life (IL)</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-blue-600 font-semibold">Payroll Bulk Premium Collection</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2.5">
            <Building2 className="w-7 h-7 text-blue-600" />
            IL Payroll Bulk Premium Collection
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Employer Payroll Code Billing &bull; Excel / CSV Download &amp; Upload Facility &bull; Automated RPR Receipting, GL Posting &amp; Renewal Commission
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/individual-life/proposal')}
            className="flex items-center gap-1.5 px-3.5 py-2 border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 rounded-lg text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Proposals</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/premium-collection')}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg text-xs font-semibold transition-colors"
          >
            <span>Premium Collection Console</span>
          </button>
        </div>
      </div>

      {/* Main Payroll Bulk Collection Panel */}
      <BulkPayrollCollectionPanel />
    </div>
  );
};

export default BulkPayrollCollectionPage;
