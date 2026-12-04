import { Request, Response, NextFunction } from 'express';
import { reportRepository, ReportFilter } from '../repositories/reportRepository';
import { agencyRepository } from '../repositories/agencyRepository';
import { auditRepository } from '../repositories/auditRepository';

function parseFilters(req: Request): ReportFilter {
  return {
    fromDate: req.query.fromDate as string | undefined,
    toDate: req.query.toDate as string | undefined,
    lob: (req.query.lob as string | undefined) || 'ALL',
    status: (req.query.status as string | undefined) || 'ALL'
  };
}

function getClientIp(req: Request): string {
  return (
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'localhost'
  );
}

async function runWithReportAudit(
  req: Request,
  res: Response,
  next: NextFunction,
  reportCode: string,
  reportName: string,
  executor: (filters: ReportFilter) => Promise<any>
) {
  const start = Date.now();
  const filters = parseFilters(req);
  const reqUser = (req as any).user;
  const runBy = reqUser?.userId || reqUser?.username || 'SYSTEM';
  const userGroup = reqUser?.userGroup || reqUser?.role || undefined;

  try {
    const data = await executor(filters);
    const executionMs = Date.now() - start;
    const recordCount = Array.isArray(data?.rows)
      ? data.rows.length
      : Array.isArray(data?.formL1)
        ? data.formL1.length
        : Array.isArray(data?.productPerformance)
          ? data.productPerformance.length
          : 1;

    // Log into T_REPORT_AUDIT_LOG (only stored if STBL_SYS_PARAM.AUDIT_LOG_ENABLED = 'Y')
    await auditRepository.logReportAudit({
      reportCode,
      reportName,
      runBy,
      userGroup,
      filters,
      recordCount,
      executionMs,
      status: 'SUCCESS',
      clientIp: getClientIp(req)
    });

    res.json({ success: true, data });
  } catch (err: any) {
    const executionMs = Date.now() - start;
    await auditRepository.logReportAudit({
      reportCode,
      reportName,
      runBy,
      userGroup,
      filters,
      recordCount: 0,
      executionMs,
      status: 'FAILED',
      errorMsg: err?.message || 'Report execution failed',
      clientIp: getClientIp(req)
    });
    next(err);
  }
}

export const reportController = {
  proposalRegister: (req: Request, res: Response, next: NextFunction) =>
    runWithReportAudit(req, res, next, 'PROPOSAL_REGISTER', 'Proposal Register', (f) =>
      reportRepository.getProposalRegister(f)
    ),

  policyRegister: (req: Request, res: Response, next: NextFunction) =>
    runWithReportAudit(req, res, next, 'POLICY_REGISTER', 'Policy Register', (f) =>
      reportRepository.getPolicyRegister(f)
    ),

  claimsRegister: (req: Request, res: Response, next: NextFunction) =>
    runWithReportAudit(req, res, next, 'CLAIMS_REGISTER', 'Claims Register', (f) =>
      reportRepository.getClaimsRegister(f)
    ),

  regulatoryReturns: (req: Request, res: Response, next: NextFunction) =>
    runWithReportAudit(req, res, next, 'REGULATORY_RETURNS', 'Regulatory Returns', () =>
      reportRepository.getRegulatoryReturns()
    ),

  actuarialValuation: (req: Request, res: Response, next: NextFunction) =>
    runWithReportAudit(req, res, next, 'ACTUARIAL_VALUATION', 'Actuarial Valuation Reports', (f) =>
      reportRepository.getActuarialValuation(f)
    ),

  lapseAnalysis: (req: Request, res: Response, next: NextFunction) =>
    runWithReportAudit(req, res, next, 'LAPSE_ANALYSIS', 'Lapse Analysis', (f) =>
      reportRepository.getLapseAnalysis(f)
    ),

  managementDashboard: (req: Request, res: Response, next: NextFunction) =>
    runWithReportAudit(req, res, next, 'MANAGEMENT_DASHBOARD', 'Management Dashboards', () =>
      reportRepository.getManagementDashboard()
    ),

  agentCommissionStatement: (req: Request, res: Response, next: NextFunction) =>
    runWithReportAudit(req, res, next, 'AGENT_COMMISSION_STATEMENT', 'Agent Commission Statement', (f) =>
      agencyRepository.getAgentCommissionStatement({
        fromDate: f.fromDate,
        toDate: f.toDate,
        channelType: (req.query.channelType as string | undefined) || (req.query.channelCode as string | undefined) || 'ALL',
        agencyId: req.query.agencyId ? Number(req.query.agencyId) : undefined,
        premType: (req.query.premType as string | undefined) || 'ALL',
        status: f.status || 'ALL'
      })
    ),

  policyCommissionStatement: (req: Request, res: Response, next: NextFunction) =>
    runWithReportAudit(req, res, next, 'POLICY_COMMISSION_STATEMENT', 'Policy Commission Statement', (f) =>
      agencyRepository.getPolicyCommissionStatement({
        fromDate: f.fromDate,
        toDate: f.toDate,
        channelType: (req.query.channelType as string | undefined) || (req.query.channelCode as string | undefined) || 'ALL',
        polNo: req.query.polNo as string | undefined,
        premType: (req.query.premType as string | undefined) || 'ALL',
        status: f.status || 'ALL'
      })
    ),

  premiumStatement: (req: Request, res: Response, next: NextFunction) =>
    runWithReportAudit(req, res, next, 'PREMIUM_STATEMENT', 'Premium Statement (Paid & Unpaid)', (f) =>
      reportRepository.getPremiumStatement({
        ...f,
        asOfDate: req.query.asOfDate as string | undefined,
        polNo: req.query.polNo as string | undefined
      })
    )
};
