import { Router } from 'express';
import { annuityController } from '../controllers/annuityController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();
router.use(authMiddleware);

// 1. Product Configuration
router.get('/products', annuityController.getProducts);
router.post('/products', annuityController.createProduct);
router.put('/products/:prodCode', annuityController.updateProduct);
router.delete('/products/:prodCode', annuityController.deleteProduct);

// 2. Annuity Quote Calculator
router.post('/calculate', annuityController.calculateQuote);

// 3. Transactions (Contracts, Payout Schedule & Disbursement)
router.get('/contracts', annuityController.getContracts);
router.post('/contracts', annuityController.createContract);
router.get('/contracts/:contractNo/payouts', annuityController.getContractPayouts);
router.post('/contracts/:contractNo/status', annuityController.updateContractStatus);
router.post('/payouts/:payoutId/disburse', annuityController.disbursePayout);

// 4. Actuarial Valuation Reports
router.get('/valuations', annuityController.getValuationRuns);
router.post('/valuations/run', annuityController.runValuation);
router.get('/valuations/:valRunId', annuityController.getValuationById);

export default router;
