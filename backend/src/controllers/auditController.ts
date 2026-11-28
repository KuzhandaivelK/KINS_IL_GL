import { Request, Response, NextFunction } from 'express';
import { auditRepository } from '../repositories/auditRepository';

export const auditController = {
  async getConfig(_req: Request, res: Response, next: NextFunction) {
    try {
      const data = await auditRepository.getAuditConfig();
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async updateConfig(req: Request, res: Response, next: NextFunction) {
    try {
      const enabled = Boolean(req.body?.enabled);
      const user = (req as any).user?.userId || 'ADMIN';
      const data = await auditRepository.setAuditEnabled(enabled, user);
      res.json({
        success: true,
        message: enabled
          ? 'Audit Logging ENABLED in STBL_SYS_PARAM (AUDIT_LOG_ENABLED = Y).'
          : 'Audit Logging DISABLED in STBL_SYS_PARAM (AUDIT_LOG_ENABLED = N). Storing & display stopped.',
        data
      });
    } catch (err) {
      next(err);
    }
  },

  async listReportAudits(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await auditRepository.listReportAudits({
        reportCode: req.query.reportCode as string | undefined,
        runBy: req.query.runBy as string | undefined,
        fromDate: req.query.fromDate as string | undefined,
        toDate: req.query.toDate as string | undefined
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  async listSystemAudits(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await auditRepository.listSystemAudits({
        moduleName: req.query.moduleName as string | undefined,
        userId: req.query.userId as string | undefined,
        actionType: req.query.actionType as string | undefined,
        fromDate: req.query.fromDate as string | undefined,
        toDate: req.query.toDate as string | undefined
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
};
