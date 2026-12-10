import { Router } from 'express';
import multer from 'multer';
import { portalController } from '../controllers/portalController';
import { portalPhase2Controller } from '../controllers/portalPhase2Controller';
import { portalQuickQuoteController } from '../controllers/portalQuickQuoteController';
import { annuityController } from '../controllers/annuityController';
import { requirePortalAuth } from '../middleware/portalAuthMiddleware';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

// Public Product Catalogue & B2C/B2B Auth Endpoints
router.get('/public/products', portalController.getProductCatalogue);

// B2C Auth & OTP
router.post('/auth/b2c/register', portalController.b2cRegister);
router.post('/auth/b2c/verify-otp', portalController.b2cVerifyOtp);
router.post('/auth/b2c/resend-otp', portalController.b2cResendOtp);
router.post('/auth/b2c/login', portalController.b2cLogin);

// B2B Organization Registration & Partner Login
router.post('/auth/b2b/register-org', portalController.b2bRegisterOrg);
router.post('/auth/b2b/login', portalController.b2bLogin);

// Session introspection (B2C or B2B)
router.get('/auth/me', requirePortalAuth(['B2C', 'B2B']), portalController.getSessionMe);

// =========================================================================
// B2C CUSTOMER PORTAL ROUTES (Strictly Isolated to Authenticated Customer)
// =========================================================================
router.get('/b2c/dashboard', requirePortalAuth(['B2C']), portalController.b2cDashboard);
router.put('/b2c/profile', requirePortalAuth(['B2C']), portalController.b2cUpdateProfile);
router.post('/b2c/calculate-premium', requirePortalAuth(['B2C']), portalController.b2cCalculatePremium);
router.post('/b2c/compare-products', requirePortalAuth(['B2C']), portalPhase2Controller.b2cCompareProducts);
router.get('/b2c/proposals', requirePortalAuth(['B2C']), portalPhase2Controller.b2cGetProposals);
router.post('/b2c/proposals', requirePortalAuth(['B2C']), portalPhase2Controller.b2cSubmitProposal);
router.get('/b2c/policies/:polNo', requirePortalAuth(['B2C']), portalPhase2Controller.b2cGetPolicyDetail);
router.get('/b2c/payments', requirePortalAuth(['B2C']), portalPhase2Controller.b2cGetPayments);
router.get('/b2c/premium-statement', requirePortalAuth(['B2C']), portalQuickQuoteController.b2cGetPremiumStatement);
router.post('/b2c/payments/checkout', requirePortalAuth(['B2C']), portalPhase2Controller.b2cPaymentCheckout);
router.get('/b2c/ulip/funds', requirePortalAuth(['B2C']), portalPhase2Controller.b2cGetUlipFunds);
router.post('/b2c/ulip/switch', requirePortalAuth(['B2C']), portalPhase2Controller.b2cSwitchUlipFund);
router.post('/b2c/claims/intimate', requirePortalAuth(['B2C']), portalPhase2Controller.intimateClaim);
router.get('/b2c/documents', requirePortalAuth(['B2C']), portalPhase2Controller.getPortalDocuments);
router.post('/b2c/documents/upload', requirePortalAuth(['B2C']), upload.single('file'), portalPhase2Controller.uploadPortalDocument);
router.post('/b2c/service-requests', requirePortalAuth(['B2C']), portalController.b2cCreateServiceRequest);
router.get('/b2c/tickets', requirePortalAuth(['B2C']), portalController.b2cGetTickets);
router.post('/b2c/tickets', requirePortalAuth(['B2C']), portalController.b2cCreateTicket);

// Shared secure document download (ownership checked inside controller)
router.get('/documents/:docId/download', requirePortalAuth(['B2C', 'B2B']), portalPhase2Controller.downloadPortalDocument);

// =========================================================================
// INDIVIDUAL LIFE (IL) QUICK QUOTE ROUTES FOR B2C & B2B PORTALS
// =========================================================================
router.get('/quick-quote/products', requirePortalAuth(['B2C', 'B2B']), portalQuickQuoteController.getProducts);
router.post('/quick-quote/calculate', requirePortalAuth(['B2C', 'B2B']), portalQuickQuoteController.calculate);
router.post('/quick-quote/benefit-illustration', requirePortalAuth(['B2C', 'B2B']), portalQuickQuoteController.getBenefitIllustration);
router.post('/quick-quote/benefit-illustration/pdf', requirePortalAuth(['B2C', 'B2B']), portalQuickQuoteController.downloadBenefitIllustrationPdf);
router.get('/quick-quote/quotes', requirePortalAuth(['B2C', 'B2B']), portalQuickQuoteController.getQuotes);
router.post('/quick-quote/quotes', requirePortalAuth(['B2C', 'B2B']), portalQuickQuoteController.createQuote);
router.delete('/quick-quote/quotes/:id', requirePortalAuth(['B2C', 'B2B']), portalQuickQuoteController.deleteQuote);

// =========================================================================
// ANNUITY MODULE ROUTES FOR B2C & B2B PORTALS
// =========================================================================
router.get('/annuity/products', requirePortalAuth(['B2C', 'B2B']), annuityController.portalGetProducts);
router.post('/annuity/calculate', requirePortalAuth(['B2C', 'B2B']), annuityController.calculateQuote);
router.get('/annuity/contracts', requirePortalAuth(['B2C', 'B2B']), annuityController.portalGetContracts);
router.post('/annuity/contracts', requirePortalAuth(['B2C', 'B2B']), annuityController.portalCreateContract);
router.get('/annuity/contracts/:contractNo/payouts', requirePortalAuth(['B2C', 'B2B']), annuityController.portalGetContractPayouts);

// =========================================================================
// B2B PARTNER PORTAL ROUTES (Strictly Isolated to Authenticated ORG_ID)
// =========================================================================
router.get('/b2b/dashboard', requirePortalAuth(['B2B']), portalController.b2bDashboard);
router.get('/b2b/products', requirePortalAuth(['B2B']), portalPhase2Controller.b2bGetProducts);
router.post('/b2b/calculate-premium', requirePortalAuth(['B2B']), portalPhase2Controller.b2bCalculatePremium);
router.post('/b2b/proposals', requirePortalAuth(['B2B']), portalPhase2Controller.b2bSubmitProposal);
router.get('/b2b/group-quotes', requirePortalAuth(['B2B']), portalPhase2Controller.b2bGetGroupQuotes);
router.get('/b2b/group-quotes/template', requirePortalAuth(['B2B']), portalPhase2Controller.b2bDownloadGroupTemplate);
router.post('/b2b/group-quotes/upload', requirePortalAuth(['B2B']), upload.single('file'), portalPhase2Controller.b2bUploadGroupCensusQuote);
router.post('/b2b/claims/intimate', requirePortalAuth(['B2B']), portalPhase2Controller.intimateClaim);
router.get('/b2b/documents', requirePortalAuth(['B2B']), portalPhase2Controller.getPortalDocuments);
router.post('/b2b/documents/upload', requirePortalAuth(['B2B']), upload.single('file'), portalPhase2Controller.uploadPortalDocument);
router.get('/b2b/reports/export', requirePortalAuth(['B2B']), portalPhase2Controller.b2bExportReport);
router.get('/b2b/premium-statement', requirePortalAuth(['B2B']), portalQuickQuoteController.b2bGetPremiumStatement);
router.get('/b2b/branches', requirePortalAuth(['B2B']), portalController.b2bGetBranches);
router.post('/b2b/branches', requirePortalAuth(['B2B']), portalController.b2bCreateBranch);
router.get('/b2b/users', requirePortalAuth(['B2B']), portalController.b2bGetUsers);
router.post('/b2b/users', requirePortalAuth(['B2B']), portalController.b2bCreateUser);
router.post('/b2b/service-requests', requirePortalAuth(['B2B']), portalController.b2bCreateServiceRequest);

// =========================================================================
// INTERNAL ADMIN PORTAL GOVERNANCE ROUTES
// =========================================================================
router.get('/admin/organizations', authMiddleware, portalController.adminGetOrganizations);
router.post('/admin/organizations/:orgId/decision', authMiddleware, portalController.adminDecideOrganization);
router.get('/admin/organizations/:orgId/products', authMiddleware, portalPhase2Controller.adminGetOrgProducts);
router.put('/admin/organizations/:orgId/products', authMiddleware, portalPhase2Controller.adminSaveOrgProducts);
router.get('/admin/service-requests', authMiddleware, portalPhase2Controller.adminGetServiceRequests);
router.post('/admin/service-requests/:srNo/decision', authMiddleware, portalPhase2Controller.adminDecideServiceRequest);

export default router;
