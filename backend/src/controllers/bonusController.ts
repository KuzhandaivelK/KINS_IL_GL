import { Request, Response } from 'express';
import { bonusRepository } from '../repositories/bonusRepository';

export const bonusController = {
  async listRates(req: Request, res: Response) {
    try {
      const prodCode = req.query.prodCode ? String(req.query.prodCode) : undefined;
      const bonusType = req.query.bonusType ? String(req.query.bonusType) : undefined;
      const data = await bonusRepository.listRates({ prodCode, bonusType });
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load bonus rates' });
    }
  },

  async saveRates(req: Request, res: Response) {
    try {
      const user = (req as any).user?.userId || 'ADMIN';
      const result = await bonusRepository.saveRates(req.body || {}, user);
      return res.status(200).json({
        success: true,
        message: `Saved ${result.affectedYears} year(s) of ${String(req.body?.bonusType || 'REVERSIONARY').toUpperCase()} bonus rate(s) for ${String(req.body?.prodCode || '').toUpperCase()}.`,
        data: result.rates
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to save bonus rate' });
    }
  },

  async deleteRate(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      await bonusRepository.deleteRate(id);
      return res.status(200).json({ success: true, message: 'Bonus rate deleted.' });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to delete bonus rate' });
    }
  },

  async simulate(req: Request, res: Response) {
    try {
      const prodCode = String(req.body?.prodCode || '').trim();
      const sumAssured = Number(req.body?.sumAssured || 0);
      const term = Number(req.body?.term || 10);
      if (!prodCode || sumAssured <= 0 || term <= 0) {
        return res.status(400).json({ success: false, message: 'Product Code, Sum Assured, and Policy Term are required.' });
      }
      const data = await bonusRepository.simulateEndowmentBonus(prodCode, sumAssured, term);
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Bonus simulation failed' });
    }
  }
};
