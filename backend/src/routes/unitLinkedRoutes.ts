import { Router } from 'express';
import { unitLinkedController } from '../controllers/unitLinkedController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

router.use(authMiddleware);

router.get('/funds', unitLinkedController.getFunds);
router.get('/policies', unitLinkedController.getPolicies);
router.get('/policies/:polNo/summary', unitLinkedController.getPolicySummary);
router.post('/policies/:polNo/allocate-premium', unitLinkedController.allocatePremium);
router.post('/policies/:polNo/redirect-premium', unitLinkedController.redirectPremium);
router.post('/policies/:polNo/withdraw', unitLinkedController.processWithdrawal);
router.post('/policies/:polNo/redeem', unitLinkedController.processRedemption);

export default router;
