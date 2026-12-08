import { Request, Response } from 'express';
import { medicalTestPaymentRepository } from '../repositories/medicalTestPaymentRepository';
import { getCachedCurrencyCode } from '../config/currency';

export const medicalTestPaymentController = {
  async getSummary(_req: Request, res: Response) {
    try {
      const summary = await medicalTestPaymentRepository.getSummary();
      return res.status(200).json({ success: true, data: summary });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load summary' });
    }
  },

  async getVendors(_req: Request, res: Response) {
    try {
      const vendors = await medicalTestPaymentRepository.getVendors();
      return res.status(200).json({ success: true, count: vendors.length, data: vendors });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load medical vendors' });
    }
  },

  async createVendor(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const vendor = await medicalTestPaymentRepository.createVendor(req.body || {}, user);
      return res.status(201).json({
        success: true,
        message: `Medical vendor '${vendor.VENDOR_NAME}' (${vendor.VENDOR_CODE}) registered.`,
        data: vendor
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to register medical vendor' });
    }
  },

  // =========================================================================
  // WORKFLOW 1: MEDICAL UNDERWRITING WORKFLOW
  // =========================================================================

  async getMedicalRequests(req: Request, res: Response) {
    try {
      const { stage, search } = req.query;
      const rows = await medicalTestPaymentRepository.getMedicalRequests(
        stage ? String(stage) : undefined,
        search ? String(search) : undefined
      );
      return res.status(200).json({ success: true, count: rows.length, data: rows });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load medical underwriting requests' });
    }
  },

  async createMedicalRequest(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const record = await medicalTestPaymentRepository.createMedicalRequest(req.body || {}, user);
      return res.status(201).json({
        success: true,
        message: `Medical request ${record.REQ_NO} created for Proposal ${record.PROP_NO}.`,
        data: record
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to create medical request' });
    }
  },

  async markTestCompleted(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const { reqNo } = req.params;
      const record = await medicalTestPaymentRepository.markTestCompleted(reqNo, req.body || {}, user);
      return res.status(200).json({
        success: true,
        message: `Medical test marked completed for ${reqNo}.`,
        data: record
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to mark test completed' });
    }
  },

  async recordReportReceived(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const { reqNo } = req.params;
      const record = await medicalTestPaymentRepository.recordReportReceived(reqNo, req.body || {}, user);
      return res.status(200).json({
        success: true,
        message: `Medical report recorded for ${reqNo}. Ready for underwriting decision.`,
        data: record
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to record medical report' });
    }
  },

  async recordUnderwritingDecision(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const { reqNo } = req.params;
      const record = await medicalTestPaymentRepository.recordUnderwritingDecision(reqNo, req.body || {}, user);
      return res.status(200).json({
        success: true,
        message: `Underwriting decision (${record.UW_DECISION}) finalized for ${reqNo}.`,
        data: record
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to record underwriting decision' });
    }
  },

  // =========================================================================
  // WORKFLOW 2: MEDICAL VENDOR PAYMENT WORKFLOW
  // =========================================================================

  async getVendorInvoices(req: Request, res: Response) {
    try {
      const { stage, vendorId, search } = req.query;
      const rows = await medicalTestPaymentRepository.getVendorInvoices(
        stage ? String(stage) : undefined,
        vendorId ? Number(vendorId) : undefined,
        search ? String(search) : undefined
      );
      return res.status(200).json({ success: true, count: rows.length, data: rows });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load vendor invoices' });
    }
  },

  async createVendorInvoice(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const record = await medicalTestPaymentRepository.createVendorInvoice(req.body || {}, user);
      return res.status(201).json({
        success: true,
        message: `Vendor invoice ${record.INVOICE_REF_NO} logged for ${record.VENDOR_NAME}.`,
        data: record
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to log vendor invoice' });
    }
  },

  async verifyVendorInvoice(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const { invoiceRefNo } = req.params;
      const record = await medicalTestPaymentRepository.verifyVendorInvoice(invoiceRefNo, req.body || {}, user);
      return res.status(200).json({
        success: true,
        message:
          record.PAYMENT_STAGE === 'REJECTED'
            ? `Invoice ${invoiceRefNo} rejected during verification.`
            : `Invoice ${invoiceRefNo} verified successfully. Ready for approval.`,
        data: record
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to verify vendor invoice' });
    }
  },

  async approveVendorInvoice(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const { invoiceRefNo } = req.params;
      const record = await medicalTestPaymentRepository.approveVendorInvoice(invoiceRefNo, req.body || {}, user);
      return res.status(200).json({
        success: true,
        message:
          record.PAYMENT_STAGE === 'REJECTED'
            ? `Invoice ${invoiceRefNo} rejected during approval.`
            : `Invoice ${invoiceRefNo} approved for ${getCachedCurrencyCode()} ${Number(record.TOTAL_PAYABLE).toFixed(2)}.`,
        data: record
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to approve vendor invoice' });
    }
  },

  async initiateVendorPayment(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const { invoiceRefNo } = req.params;
      const record = await medicalTestPaymentRepository.initiateVendorPayment(invoiceRefNo, req.body || {}, user);
      return res.status(200).json({
        success: true,
        message: `Payment processing initiated for ${invoiceRefNo} (${record.PAYMENT_MODE}).`,
        data: record
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to initiate payment processing' });
    }
  },

  async completeVendorPayment(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const { invoiceRefNo } = req.params;
      const result = await medicalTestPaymentRepository.completeVendorPayment(invoiceRefNo, req.body || {}, user);
      return res.status(200).json({
        success: true,
        message: `Payment completed for ${invoiceRefNo}. GL Voucher ${result.glVoucherNo} posted.`,
        data: result
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to complete vendor payment' });
    }
  }
};
