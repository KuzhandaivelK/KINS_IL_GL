import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useSystemCurrency } from './utils/currency';
import { AuthProvider } from './hooks/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppLayout } from './components/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { IndividualLifePage } from './pages/IndividualLifePage';
import { GroupLifePage } from './pages/GroupLifePage';
import { PlaceholderModulePage } from './pages/PlaceholderModulePage';
import { UsersPage } from './pages/UsersPage';
import { MenusPage } from './pages/MenusPage';
import { CustomersPage } from './pages/CustomersPage';
import { TariffRatesPage } from './pages/TariffRatesPage';
import { CoversPage } from './pages/CoversPage';
import { ProductsPage } from './pages/ProductsPage';
import { QuickQuotePage } from './pages/QuickQuotePage';
import { WorkflowPage } from './pages/WorkflowPage';
import { ProposalPage } from './pages/ProposalPage';
import { PolicyPage } from './pages/PolicyPage';
import { PolicyServicingPage } from './pages/PolicyServicingPage';
import { WorkbasketPage } from './pages/WorkbasketPage';
import { ClaimsPage } from './pages/ClaimsPage';
import { ReinsurancePage } from './pages/ReinsurancePage';
import { TreatySetupPage } from './pages/TreatySetupPage';
import { AgencySetupPage } from './pages/AgencySetupPage';
import { ReportsPage } from './pages/ReportsPage';
import { AuditInfoPage } from './pages/AuditInfoPage';
import { BulkPayrollCollectionPage } from './pages/BulkPayrollCollectionPage';
import { IlPolicyServicingPage } from './pages/IlPolicyServicingPage';
import { PortalGatewayPage } from './pages/portal/PortalGatewayPage';
import { B2CLoginPage } from './pages/portal/b2c/B2CLoginPage';
import { B2CDashboardPage } from './pages/portal/b2c/B2CDashboardPage';
import { B2BLoginPage } from './pages/portal/b2b/B2BLoginPage';
import { B2BDashboardPage } from './pages/portal/b2b/B2BDashboardPage';
import { PartnerOrganizationsPage } from './pages/portal/admin/PartnerOrganizationsPage';
import { MedicalTestPaymentPage } from './pages/MedicalTestPaymentPage';
import { AnnuityProductsPage } from './pages/AnnuityProductsPage';
import { AnnuityTransactionsPage } from './pages/AnnuityTransactionsPage';
import { AnnuityValuationPage } from './pages/AnnuityValuationPage';
import { AnnuityLifecyclePage } from './pages/AnnuityLifecyclePage';
import { NumberGenerationPage } from './pages/NumberGenerationPage';
import { BonusSetupPage } from './pages/BonusSetupPage';
import { UnitLinkedOperationsPage } from './pages/UnitLinkedOperationsPage';

export const App: React.FC = () => {
  const sysCurrency = useSystemCurrency();

  return (
    <AuthProvider key={sysCurrency.code}>
      <BrowserRouter>
        <Routes>
          {/* Public Login & Digital Portal Gateway Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/portal" element={<PortalGatewayPage />} />
          <Route path="/b2c/login" element={<B2CLoginPage />} />
          <Route path="/b2c/dashboard" element={<B2CDashboardPage />} />
          <Route path="/b2c" element={<Navigate to="/b2c/login" replace />} />
          <Route path="/b2b/login" element={<B2BLoginPage />} />
          <Route path="/b2b/dashboard" element={<B2BDashboardPage />} />
          <Route path="/b2b" element={<Navigate to="/b2b/login" replace />} />

          {/* Protected Routes wrapped in AppLayout and ProtectedRoute */}
          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/workbasket" element={<WorkbasketPage />} />
            <Route path="/individual-life" element={<IndividualLifePage />} />
            <Route path="/individual-life/quick-quote" element={<QuickQuotePage />} />
            <Route path="/quick-quote" element={<Navigate to="/individual-life/quick-quote" replace />} />
            <Route path="/individual-life/proposal" element={<ProposalPage />} />
            <Route path="/proposal" element={<Navigate to="/individual-life/proposal" replace />} />
            <Route path="/individual-life/payroll-collection" element={<BulkPayrollCollectionPage />} />
            <Route path="/group-life" element={<GroupLifePage />} />
            <Route path="/group-life/quote" element={<GroupLifePage />} />
            <Route path="/product-configuration" element={<Navigate to="/product-configuration/products" replace />} />
            <Route path="/product-configuration/cover" element={<CoversPage />} />
            <Route path="/product-configuration/products" element={<ProductsPage />} />
            <Route path="/product-configuration/bonus" element={<BonusSetupPage />} />
            <Route path="/policy-administration" element={<PolicyPage />} />
            <Route path="/policy-administration/servicing" element={<IlPolicyServicingPage />} />
            <Route path="/policy-administration/unit-linked" element={<UnitLinkedOperationsPage />} />
            <Route path="/underwriting" element={<Navigate to="/underwriting/medical-test-payment" replace />} />
            <Route path="/underwriting/medical-test-payment" element={<MedicalTestPaymentPage />} />
            <Route path="/annuity" element={<Navigate to="/annuity/lifecycle" replace />} />
            <Route path="/annuity/products" element={<AnnuityProductsPage />} />
            <Route path="/annuity/lifecycle" element={<AnnuityLifecyclePage />} />
            <Route path="/annuity/transactions" element={<AnnuityTransactionsPage />} />
            <Route path="/annuity/valuation" element={<AnnuityValuationPage />} />
            <Route path="/premium-collection" element={<Navigate to="/policy-administration/premium-collection" replace />} />
            <Route path="/policy-administration/premium-collection" element={<PolicyServicingPage />} />
            <Route path="/policy-servicing" element={<PolicyServicingPage />} />
            <Route path="/claims-management" element={<ClaimsPage />} />
            <Route path="/agency-setup" element={<Navigate to="/administration/agency-setup" replace />} />
            <Route path="/administration/agency-setup" element={<AgencySetupPage />} />
            <Route path="/reinsurance" element={<ReinsurancePage />} />
            <Route path="/reports" element={<Navigate to="/reports/management-dashboard" replace />} />
            <Route path="/reports/proposal-register" element={<ReportsPage reportType="proposal-register" />} />
            <Route path="/reports/policy-register" element={<ReportsPage reportType="policy-register" />} />
            <Route path="/reports/claims-register" element={<ReportsPage reportType="claims-register" />} />
            <Route path="/reports/regulatory-returns" element={<ReportsPage reportType="regulatory-returns" />} />
            <Route path="/reports/actuarial-valuation" element={<ReportsPage reportType="actuarial-valuation" />} />
            <Route path="/reports/lapse-analysis" element={<ReportsPage reportType="lapse-analysis" />} />
            <Route path="/reports/management-dashboard" element={<ReportsPage reportType="management-dashboard" />} />
            <Route path="/reports/agent-commission-statement" element={<ReportsPage reportType="agent-commission-statement" />} />
            <Route path="/reports/policy-commission-statement" element={<ReportsPage reportType="policy-commission-statement" />} />
            <Route path="/reports/premium-statement" element={<ReportsPage reportType="premium-statement" />} />
            <Route path="/administration" element={<PlaceholderModulePage />} />
            <Route path="/administration/users" element={<UsersPage />} />
            <Route path="/administration/menus" element={<MenusPage />} />
            <Route path="/administration/customers" element={<CustomersPage />} />
            <Route path="/administration/rating" element={<TariffRatesPage />} />
            <Route path="/administration/workflow" element={<WorkflowPage />} />
            <Route path="/administration/number-generation" element={<NumberGenerationPage />} />
            <Route path="/administration/treaty-setup" element={<TreatySetupPage />} />
            <Route path="/administration/audit-log" element={<AuditInfoPage />} />
            <Route path="/administration/partner-organizations" element={<PartnerOrganizationsPage />} />
          </Route>

          {/* Root Redirect to /dashboard (which redirects to /login if unauthenticated) */}
          <Route path="/" element={<Navigate to="/dashboard" replace />} />

          {/* Fallback unknown paths */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
