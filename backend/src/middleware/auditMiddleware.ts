import { Request, Response, NextFunction } from 'express';
import { auditRepository } from '../repositories/auditRepository';

function deriveModule(path: string): string {
  const seg = path.replace(/^\/api\/?/, '').split('/')[0] || 'SYSTEM';
  const map: Record<string, string> = {
    auth: 'AUTHENTICATION',
    users: 'USER_MANAGEMENT',
    menus: 'MENU_SETUP',
    customers: 'CUSTOMERS',
    tariff: 'RATING_ENGINE',
    covers: 'COVERS',
    products: 'PRODUCTS',
    quotes: 'QUICK_QUOTE',
    workflows: 'WORKFLOW',
    proposals: 'PROPOSALS',
    policies: 'POLICIES',
    'group-life': 'GROUP_LIFE',
    'policy-servicing': 'POLICY_SERVICING',
    endorsements: 'ENDORSEMENTS',
    claims: 'CLAIMS',
    reinsurance: 'REINSURANCE',
    commissions: 'COMMISSION',
    reports: 'REPORTS',
    audit: 'AUDIT_CONFIG'
  };
  return map[seg] || seg.toUpperCase();
}

function deriveAction(method: string, path: string): string {
  const lower = path.toLowerCase();
  if (lower.includes('/login')) return 'LOGIN';
  if (lower.includes('/logout')) return 'LOGOUT';
  if (lower.includes('/approve')) return 'APPROVE';
  if (lower.includes('/reject')) return 'REJECT';
  if (lower.includes('/settle')) return 'SETTLE';
  if (lower.includes('/calculate')) return 'CALCULATE';
  if (lower.startsWith('/api/reports/')) return 'RUN_REPORT';
  if (method === 'POST') return 'CREATE';
  if (method === 'PUT' || method === 'PATCH') return 'UPDATE';
  if (method === 'DELETE') return 'DELETE';
  return 'VIEW';
}

function sanitizeBody(body: any): string | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const clone: Record<string, any> = {};
  for (const [k, v] of Object.entries(body)) {
    if (/password|token|secret/i.test(k)) {
      clone[k] = '***';
    } else if (typeof v === 'string' && v.length > 120) {
      clone[k] = `${v.slice(0, 120)}...`;
    } else {
      clone[k] = v;
    }
  }
  const str = JSON.stringify(clone);
  return str === '{}' ? undefined : str.slice(0, 950);
}

/**
 * Global Full-System Audit Middleware.
 * Captures all write operations (POST/PUT/PATCH/DELETE), authentication events,
 * and report executions across KINS. Storage is gated by STBL_SYS_PARAM.AUDIT_LOG_ENABLED.
 */
export const systemAuditMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const path = req.originalUrl.split('?')[0];

  // Skip health checks and read-only GET requests (except /api/reports/* which are audited)
  if (path === '/api/health' || (req.method === 'GET' && !path.startsWith('/api/reports/'))) {
    next();
    return;
  }

  const startTime = Date.now();

  res.on('finish', () => {
    const durationMs = Date.now() - startTime;
    const reqUser = (req as any).user;
    const userId =
      reqUser?.userId ||
      reqUser?.username ||
      (path.includes('/login') ? String(req.body?.username || req.body?.userId || 'UNKNOWN') : 'ANONYMOUS');
    const userGroup = reqUser?.userGroup || reqUser?.role || undefined;
    const entityRef =
      req.body?.polNo ||
      req.body?.propNo ||
      req.body?.claimNo ||
      req.body?.commNo ||
      req.body?.allocNo ||
      req.body?.treatyCode ||
      req.body?.structCode ||
      req.params?.polNo ||
      req.params?.id ||
      undefined;

    const clientIp =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      'localhost';

    void auditRepository.logSystemAudit({
      userId: String(userId),
      userGroup,
      moduleName: deriveModule(path),
      actionType: deriveAction(req.method, path),
      httpMethod: req.method,
      endpointPath: path,
      entityRef: entityRef ? String(entityRef) : undefined,
      statusCode: res.statusCode,
      durationMs,
      requestSummary: sanitizeBody(req.body),
      clientIp,
      outcome: res.statusCode >= 200 && res.statusCode < 400 ? 'SUCCESS' : 'FAILED'
    });
  });

  next();
};
