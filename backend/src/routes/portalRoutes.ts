import { Router } from 'express';
import { portalController } from '../controllers/portalController';
import { requirePortalAuth } from '../middleware/portalAuthMiddleware';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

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
router.post('/b2c/service-requests', requirePortalAuth(['B2C']), portalController.b2cCreateServiceRequest);
router.get('/b2c/tickets', requirePortalAuth(['B2C']), portalController.b2cGetTickets);
router.post('/b2c/tickets', requirePortalAuth(['B2C']), portalController.b2cCreateTicket);

// =========================================================================
// B2B PARTNER PORTAL ROUTES (Strictly Isolated to Authenticated ORG_ID)
// =========================================================================
router.get('/b2b/dashboard', requirePortalAuth(['B2B']), portalController.b2bDashboard);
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

export default router;
