import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { PortalJwtPayload, PortalType } from '../types/portal';

declare global {
  namespace Express {
    interface Request {
      portalUser?: PortalJwtPayload;
    }
  }
}

/**
 * Channel-aware Portal JWT & Data Isolation Middleware.
 * Strictly validates that the JWT belongs to one of the allowed portal types
 * (B2C, B2B, or ADMIN) so B2C customers can never access B2B/Admin routes
 * and B2B organizations remain strictly isolated by ORG_ID.
 */
export function requirePortalAuth(allowedPortals: PortalType[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    let token: string | undefined;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies?.portalAuthToken) {
      token = req.cookies.portalAuthToken;
    } else if (allowedPortals.includes('ADMIN') && req.cookies?.authToken) {
      token = req.cookies.authToken;
    }

    if (!token) {
      res.status(401).json({
        success: false,
        message: 'Portal authentication required. Please sign in.'
      });
      return;
    }

    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as any;
      const portalType: PortalType = decoded.portalType || 'ADMIN';

      if (!allowedPortals.includes(portalType)) {
        res.status(403).json({
          success: false,
          message: `Access denied. This endpoint requires ${allowedPortals.join(' or ')} portal credentials.`
        });
        return;
      }

      if (portalType === 'B2B' && !decoded.orgId) {
        res.status(403).json({
          success: false,
          message: 'Organization context missing in B2B session.'
        });
        return;
      }

      if (portalType === 'B2C' && !decoded.custAuthId) {
        res.status(403).json({
          success: false,
          message: 'Customer context missing in B2C session.'
        });
        return;
      }

      req.portalUser = {
        portalType,
        userId: decoded.userId || decoded.email || 'USER',
        userName: decoded.userName || decoded.fullName || decoded.userId || 'User',
        userGroup: decoded.userGroup || (portalType === 'B2C' ? 'B2C_CUSTOMER' : 'USER'),
        tenantId: decoded.tenantId || 'KINS_DEFAULT',
        custAuthId: decoded.custAuthId,
        email: decoded.email,
        mobile: decoded.mobile,
        orgId: decoded.orgId,
        orgCode: decoded.orgCode,
        orgName: decoded.orgName,
        partnerType: decoded.partnerType,
        branchId: decoded.branchId,
        intermediaryId: decoded.intermediaryId
      };

      next();
    } catch (err: any) {
      res.status(401).json({
        success: false,
        message: err?.name === 'TokenExpiredError' ? 'Portal session expired. Please sign in again.' : 'Invalid portal session token.'
      });
    }
  };
}
