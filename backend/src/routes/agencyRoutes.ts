import { Router } from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import { agencyController } from '../controllers/agencyController';

const router = Router();
router.use(authMiddleware);

// Agency / Broker / Partner / Other Channel Master CRUD
router.get('/entities', agencyController.listAgencies);
router.post('/entities', agencyController.createAgency);
router.put('/entities/:id', agencyController.updateAgency);
router.delete('/entities/:id', agencyController.deleteAgency);

// Product/Channel Commission Rate Matrix CRUD
router.get('/rates', agencyController.listRates);
router.post('/rates', agencyController.saveRate);
router.delete('/rates/:rateId', agencyController.deleteRate);

// Live Hierarchy Commission Calculation Preview (PKG_AGENCY_COMMISSION)
router.post('/calculate-preview', agencyController.previewCommission);

// Proposal Step 9 Commission
router.get('/proposal/:propNo', agencyController.getProposalCommission);
router.post('/proposal/:propNo', agencyController.saveProposalCommission);

// Policy Step 9 Commission
router.get('/policy/:polNo', agencyController.getPolicyCommissions);
router.post('/policy/:polNo', agencyController.savePolicyCommission);
router.post('/policy-comm/:commNo/status', agencyController.updatePolicyCommissionStatus);

export default router;
