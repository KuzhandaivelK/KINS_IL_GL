import { Router } from 'express';
import { medicalTestPaymentController } from '../controllers/medicalTestPaymentController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();
router.use(authMiddleware);

// Summary & Empaneled Medical Vendors
router.get('/summary', medicalTestPaymentController.getSummary);
router.get('/vendors', medicalTestPaymentController.getVendors);
router.post('/vendors', medicalTestPaymentController.createVendor);

// Workflow 1: Medical Underwriting (Medical Request -> Test Completion -> Report Received -> Underwriting Decision)
router.get('/underwriting-requests', medicalTestPaymentController.getMedicalRequests);
router.post('/underwriting-requests', medicalTestPaymentController.createMedicalRequest);
router.post('/underwriting-requests/:reqNo/complete-test', medicalTestPaymentController.markTestCompleted);
router.post('/underwriting-requests/:reqNo/report-received', medicalTestPaymentController.recordReportReceived);
router.post('/underwriting-requests/:reqNo/decision', medicalTestPaymentController.recordUnderwritingDecision);

// Workflow 2: Medical Vendor Payment (Invoice Received -> Verification -> Approval -> Payment Processing -> Payment Completed)
router.get('/vendor-invoices', medicalTestPaymentController.getVendorInvoices);
router.post('/vendor-invoices', medicalTestPaymentController.createVendorInvoice);
router.post('/vendor-invoices/:invoiceRefNo/verify', medicalTestPaymentController.verifyVendorInvoice);
router.post('/vendor-invoices/:invoiceRefNo/approve', medicalTestPaymentController.approveVendorInvoice);
router.post('/vendor-invoices/:invoiceRefNo/process-payment', medicalTestPaymentController.initiateVendorPayment);
router.post('/vendor-invoices/:invoiceRefNo/complete-payment', medicalTestPaymentController.completeVendorPayment);

export default router;
