import { Request, Response } from 'express';
import { annuityLifecycleRepository } from '../repositories/annuityLifecycleRepository';
import { getCachedCurrencyCode } from '../config/currency';

export const annuityLifecycleController = {
  async getCustomers(req: Request, res: Response) {
    try {
      const data = await annuityLifecycleRepository.getCustomers(req.query.search ? String(req.query.search) : undefined);
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load annuity customers' });
    }
  },

  async createCustomer(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const data = await annuityLifecycleRepository.createCustomer(req.body || {}, user);
      return res.status(201).json({
        success: true,
        message: `Customer ${data.FULL_NAME} (${data.CUSTOMER_CODE}) registered.`,
        data
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to register customer' });
    }
  },

  async getProposals(req: Request, res: Response) {
    try {
      const data = await annuityLifecycleRepository.getProposals(req.query.status ? String(req.query.status) : undefined);
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load annuity proposals' });
    }
  },

  async createProposal(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const data = await annuityLifecycleRepository.createProposalWithQuote(req.body || {}, user);
      return res.status(201).json({
        success: true,
        message: `Annuity Proposal ${data.ANN_PROP_NO} & Quotation ${data.QUOTATION_NO} generated (${getCachedCurrencyCode()} ${Number(data.MONTHLY_INCOME_AMT).toFixed(2)}/mo).`,
        data
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to create annuity proposal' });
    }
  },

  async collectPayment(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const data = await annuityLifecycleRepository.collectProposalPayment(req.params.propNo, req.body || {}, user);
      return res.status(200).json({
        success: true,
        message: `Payment collected (${data.RECEIPT_NO}). GL Voucher: ${data.GL_RECEIPT_VOUCHER_NO}`,
        data
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to collect payment' });
    }
  },

  async issuePolicy(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const result = await annuityLifecycleRepository.issuePolicyFromProposal(req.params.propNo, req.body || {}, user);
      return res.status(201).json({
        success: true,
        message: `Annuity Policy ${result.contractNo} issued and payout schedule generated.`,
        data: result
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to issue annuity policy' });
    }
  },

  async getBeneficiaries(req: Request, res: Response) {
    try {
      const data = await annuityLifecycleRepository.getBeneficiaries(
        req.query.contractNo ? String(req.query.contractNo) : undefined,
        req.query.propNo ? String(req.query.propNo) : undefined
      );
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load beneficiaries' });
    }
  },

  async addBeneficiary(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const data = await annuityLifecycleRepository.addBeneficiary(req.body || {}, user);
      return res.status(201).json({
        success: true,
        message: `Beneficiary ${data.NOMINEE_NAME} (${data.SHARE_PCT}%) added.`,
        data
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to add beneficiary' });
    }
  },

  async deleteBeneficiary(req: Request, res: Response) {
    try {
      await annuityLifecycleRepository.deleteBeneficiary(Number(req.params.benefId));
      return res.status(200).json({ success: true, message: 'Beneficiary removed.' });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to remove beneficiary' });
    }
  },

  async getSurvivalVerifications(req: Request, res: Response) {
    try {
      const data = await annuityLifecycleRepository.getSurvivalVerifications(
        req.query.contractNo ? String(req.query.contractNo) : undefined
      );
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load survival verifications' });
    }
  },

  async recordSurvivalVerification(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const data = await annuityLifecycleRepository.recordSurvivalVerification(req.body || {}, user);
      return res.status(201).json({
        success: true,
        message: `Survival Verification ${data.SURV_REF_NO} (${data.VERIFICATION_STATUS}) recorded for ${data.CONTRACT_NO}.`,
        data
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to record survival verification' });
    }
  },

  async getDeathClaims(_req: Request, res: Response) {
    try {
      const data = await annuityLifecycleRepository.getDeathClaims();
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load death claims' });
    }
  },

  async processDeathClaim(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const data = await annuityLifecycleRepository.processDeathClaim(req.body || {}, user);
      return res.status(201).json({
        success: true,
        message: `Death claim ${data.DEATH_CLAIM_NO} processed (${data.APPLICABLE_BENEFIT_TYPE}: ${getCachedCurrencyCode()} ${Number(data.APPLICABLE_BENEFIT_AMT || 0).toFixed(2)}).`,
        data
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to process death claim' });
    }
  },

  async executePayoutEngine(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const payoutId = Number(req.params.payoutId);
      const result = await annuityLifecycleRepository.executePayoutEngine(payoutId, req.body || {}, user);
      return res.status(200).json({
        success: true,
        message: `10-Step Payout Engine completed! Paid ${getCachedCurrencyCode()} ${result.netPaidAmt.toFixed(2)} | Advice: ${result.adviceNo} | GL: ${result.glVoucherNo}`,
        data: result
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Payout Engine blocked execution' });
    }
  },

  async getPaymentHistory(req: Request, res: Response) {
    try {
      const data = await annuityLifecycleRepository.getPaymentHistory(
        req.query.contractNo ? String(req.query.contractNo) : undefined
      );
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load payment history' });
    }
  }
};
