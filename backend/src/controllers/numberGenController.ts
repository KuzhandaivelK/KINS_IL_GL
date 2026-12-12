import { Request, Response } from 'express';
import { numberGenRepository } from '../repositories/numberGenRepository';

export const numberGenController = {
  async listSetups(_req: Request, res: Response) {
    try {
      const data = await numberGenRepository.getAllSetups();
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load number generation setups' });
    }
  },

  async previewNext(req: Request, res: Response) {
    try {
      const entityCode = req.params.entityCode;
      const preview = await numberGenRepository.previewNextNumber(entityCode);
      if (!preview) {
        return res.status(404).json({ success: false, message: `Active setup not found for '${entityCode}'` });
      }
      return res.status(200).json({ success: true, data: { entityCode: entityCode.toUpperCase(), preview } });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to preview next number' });
    }
  },

  async createSetup(req: Request, res: Response) {
    try {
      const user = (req as any).user?.userId || 'ADMIN';
      const data = await numberGenRepository.createSetup(req.body || {}, user);
      return res.status(201).json({
        success: true,
        message: `Number Generation Setup '${data.ENTITY_CODE}' created (Next: ${data.NEXT_PREVIEW}).`,
        data
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to create number generation setup' });
    }
  },

  async updateSetup(req: Request, res: Response) {
    try {
      const user = (req as any).user?.userId || 'ADMIN';
      const data = await numberGenRepository.updateSetup(req.params.entityCode, req.body || {}, user);
      return res.status(200).json({
        success: true,
        message: `Number Generation Setup '${data.ENTITY_CODE}' updated (Next: ${data.NEXT_PREVIEW}).`,
        data
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to update number generation setup' });
    }
  },

  async deleteSetup(req: Request, res: Response) {
    try {
      await numberGenRepository.deleteSetup(req.params.entityCode);
      return res.status(200).json({ success: true, message: `Number Generation Setup '${req.params.entityCode.toUpperCase()}' deleted.` });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to delete number generation setup' });
    }
  }
};
