import { Router } from 'express';
import multer from 'multer';
import { policyServicingController } from '../controllers/policyServicingController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();
const payrollUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10 MB max
});

// Protect all policy servicing endpoints
router.use(authMiddleware);

// 1. Premium Collections
router.post('/collections/first-premium', policyServicingController.recordFirstPremium);
router.post('/collections/renewal-premium', policyServicingController.recordRenewalPremium);
router.get('/collections/schedule/:polNo', policyServicingController.getPolicyPremiumSchedule);
router.get('/receipts', policyServicingController.getReceipts);
router.get('/receipts/:receiptNo', policyServicingController.getReceiptByNo);
router.post('/receipts/:receiptNo/reverse', policyServicingController.reverseReceipt);

// 2. Auto-Lapse, Manual Lapse & Reinstatement
router.post('/lapse/scan', policyServicingController.runAutoLapseScan);
router.get('/lapse/preview/:polNo', policyServicingController.previewManualLapse);
router.post('/lapse/manual', policyServicingController.processManualLapse);
router.get('/lapses', policyServicingController.getLapses);
router.get('/reinstatement/calculate/:polNo', policyServicingController.calculateReinstatement);
router.post('/reinstatement/process/:polNo', policyServicingController.reinstatePolicy);

// 3. Surrenders
router.get('/surrender/eligibility/:polNo', policyServicingController.checkSurrenderEligibility);
router.post('/surrender/request', policyServicingController.createSurrenderRequest);
router.post('/surrender/:surrenderNo/approve', policyServicingController.approveSurrender);
router.get('/surrenders', policyServicingController.getSurrenders);

// 4. Maturities (Auto & Manual)
router.get('/maturity/due', policyServicingController.checkMaturityDue);
router.get('/maturity/preview/:polNo', policyServicingController.previewManualMaturity);
router.post('/maturity/settle', policyServicingController.processMaturitySettlement);
router.get('/maturities', policyServicingController.getMaturities);

// 4b. Paid-Up Conversion
router.get('/paidup/calculate/:polNo', policyServicingController.calculatePaidUp);
router.post('/paidup/process', policyServicingController.processPaidUpConversion);
router.get('/paidups', policyServicingController.getPaidUps);

// 5. Policy Loans
router.get('/loans/eligibility/:polNo', policyServicingController.checkLoanEligibility);
router.post('/loans/disburse', policyServicingController.disburseLoan);
router.post('/loans/:loanNo/repay', policyServicingController.repayLoan);
router.get('/loans', policyServicingController.getLoans);

// 6. Accounting Entries
router.get('/journal-entries', policyServicingController.getJournalEntries);

// 7. Payroll Bulk Premium Collection (IL Module - Upload & Download)
router.get('/payroll/codes', policyServicingController.getPayrollCodes);
router.get('/payroll/due', policyServicingController.getPayrollDuePolicies);
router.post('/payroll/assign', policyServicingController.assignPayrollCode);
router.get('/payroll/download', policyServicingController.downloadPayrollTemplate);
router.post('/payroll/upload/parse', payrollUpload.single('file'), policyServicingController.uploadAndParsePayrollFile);
router.post('/payroll/validate', policyServicingController.validateBulkPayroll);
router.post('/payroll/collect', policyServicingController.collectBulkPayroll);
router.get('/payroll/batches', policyServicingController.getPayrollBatches);
router.get('/payroll/batches/:batchNo', policyServicingController.getPayrollBatchDetail);
router.get('/payroll/batches/:batchNo/download', policyServicingController.downloadPayrollBatchReport);

export default router;
