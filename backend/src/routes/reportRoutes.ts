import { Router } from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import { reportController } from '../controllers/reportController';

const router = Router();

router.use(authMiddleware);

router.get('/proposal-register', reportController.proposalRegister);
router.get('/policy-register', reportController.policyRegister);
router.get('/claims-register', reportController.claimsRegister);
router.get('/regulatory-returns', reportController.regulatoryReturns);
router.get('/actuarial-valuation', reportController.actuarialValuation);
router.get('/lapse-analysis', reportController.lapseAnalysis);
router.get('/management-dashboard', reportController.managementDashboard);
router.get('/agent-commission-statement', reportController.agentCommissionStatement);
router.get('/policy-commission-statement', reportController.policyCommissionStatement);
router.get('/premium-statement', reportController.premiumStatement);

export default router;
