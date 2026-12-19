import { Request, Response } from 'express';
import { unitLinkedRepository } from '../repositories/unitLinkedRepository';

export const unitLinkedController = {
  async getFunds(_req: Request, res: Response): Promise<void> {
    try {
      const funds = await unitLinkedRepository.getFunds();
      res.json({ success: true, funds });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to load investment funds' });
    }
  },

  async getPolicies(_req: Request, res: Response): Promise<void> {
    try {
      const policies = await unitLinkedRepository.getPolicies();
      res.json({ success: true, policies });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to load Unit Linked policies' });
    }
  },

  async getPolicySummary(req: Request, res: Response): Promise<void> {
    try {
      const summary = await unitLinkedRepository.getPolicySummary(req.params.polNo);
      res.json({ success: true, summary });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message || 'Failed to load policy Unit Linked summary' });
    }
  },

  async allocatePremium(req: Request, res: Response): Promise<void> {
    try {
      const appUser = (req as any).user?.username || 'ADMIN';
      const result = await unitLinkedRepository.allocatePremium(req.params.polNo, req.body, appUser);
      res.json({ success: true, message: 'Fund allocation processed successfully.', result });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message || 'Fund allocation failed' });
    }
  },

  async redirectPremium(req: Request, res: Response): Promise<void> {
    try {
      const appUser = (req as any).user?.username || 'ADMIN';
      const result = await unitLinkedRepository.redirectPremium(req.params.polNo, req.body, appUser);
      res.json({ success: true, message: `Premium Redirection ${result.redirNo} completed.`, result });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message || 'Premium redirection failed' });
    }
  },

  async processWithdrawal(req: Request, res: Response): Promise<void> {
    try {
      const appUser = (req as any).user?.username || 'ADMIN';
      const result = await unitLinkedRepository.processWithdrawal(req.params.polNo, req.body, appUser);
      res.json({ success: true, message: `Partial Withdrawal ${result.withdrawalNo} settled.`, result });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message || 'Partial withdrawal failed' });
    }
  },

  async processRedemption(req: Request, res: Response): Promise<void> {
    try {
      const appUser = (req as any).user?.username || 'ADMIN';
      const result = await unitLinkedRepository.processRedemption(req.params.polNo, req.body, appUser);
      res.json({ success: true, message: `Unit Redemption ${result.redemptionNo} settled.`, result });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message || 'Unit redemption failed' });
    }
  }
};
