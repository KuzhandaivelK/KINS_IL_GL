import { Router } from 'express';
import { annuityController } from '../controllers/annuityController';
import { annuityLifecycleController } from '../controllers/annuityLifecycleController';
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

// 5. Annuity Lifecycle Screens & 10-Step Payout Engine
router.get('/lifecycle/customers', annuityLifecycleController.getCustomers);
router.post('/lifecycle/customers', annuityLifecycleController.createCustomer);

router.get('/lifecycle/proposals', annuityLifecycleController.getProposals);
router.post('/lifecycle/proposals', annuityLifecycleController.createProposal);
router.post('/lifecycle/proposals/:propNo/collect-payment', annuityLifecycleController.collectPayment);
router.post('/lifecycle/proposals/:propNo/issue-policy', annuityLifecycleController.issuePolicy);

router.get('/lifecycle/beneficiaries', annuityLifecycleController.getBeneficiaries);
router.post('/lifecycle/beneficiaries', annuityLifecycleController.addBeneficiary);
router.delete('/lifecycle/beneficiaries/:benefId', annuityLifecycleController.deleteBeneficiary);

router.get('/lifecycle/survival-verifications', annuityLifecycleController.getSurvivalVerifications);
router.post('/lifecycle/survival-verifications', annuityLifecycleController.recordSurvivalVerification);

router.get('/lifecycle/death-claims', annuityLifecycleController.getDeathClaims);
router.post('/lifecycle/death-claims', annuityLifecycleController.processDeathClaim);

router.post('/lifecycle/payout-engine/execute/:payoutId', annuityLifecycleController.executePayoutEngine);
router.get('/lifecycle/payment-history', annuityLifecycleController.getPaymentHistory);

export default router;
