import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env';
import { portalRepository } from '../repositories/portalRepository';
import { proposalRepository } from '../repositories/proposalRepository';
import { PortalJwtPayload } from '../types/portal';

const b2cRegisterSchema = z.object({
  fullName: z.string().min(2, 'Full name is required').max(150),
  email: z.string().email('Valid email is required'),
  mobile: z.string().max(40).optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  dob: z.string().optional(),
  gender: z.enum(['M', 'F', 'O']).optional(),
  nationalId: z.string().max(60).optional(),
  address: z.string().max(500).optional(),
  countryCode: z.string().max(10).optional()
});

const b2bRegisterOrgSchema = z.object({
  orgName: z.string().min(2, 'Organization name is required').max(200),
  partnerType: z.enum([
    'AGENT',
    'BROKER',
    'CORP_AGENT',
    'BANCASSURANCE',
    'FIN_ADVISOR',
    'AGGREGATOR',
    'TPA',
    'CORP_POLICYHOLDER'
  ]),
  licenseNo: z.string().max(80).optional(),
  countryCode: z.string().max(10).optional(),
  currencyCode: z.string().max(10).optional(),
  contactName: z.string().min(2, 'Primary contact name is required').max(150),
  contactEmail: z.string().email('Valid contact email is required'),
  contactPhone: z.string().max(40).optional(),
  address: z.string().max(500).optional(),
  adminUserId: z.string().min(3, 'Login ID must be at least 3 characters').max(20),
  adminPassword: z.string().min(6, 'Password must be at least 6 characters').max(100)
});

function signPortalToken(payload: PortalJwtPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '24h' });
}

export const portalController = {
  // =========================================================================
  // 1. B2C AUTH & OTP
  // =========================================================================

  async b2cRegister(req: Request, res: Response) {
    try {
      const parsed = b2cRegisterSchema.parse(req.body);
      const { customer, otpCode } = await portalRepository.registerB2CCustomer(parsed);
      return res.status(201).json({
        success: true,
        message: 'Registration successful! Please verify the 6-digit OTP code sent to your email.',
        data: {
          customer,
          otpRequired: true,
          // Exposed only in non-production for local testing without SMTP gateway
          ...(env.NODE_ENV !== 'production' ? { devOtpCode: otpCode } : {})
        }
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, message: err.issues[0]?.message || 'Validation error', errors: err.issues });
      }
      return res.status(400).json({ success: false, message: err.message || 'Registration failed' });
    }
  },

  async b2cVerifyOtp(req: Request, res: Response) {
    try {
      const { email, otpCode, purpose } = req.body;
      if (!email || !otpCode) {
        return res.status(400).json({ success: false, message: 'Email and 6-digit OTP code are required.' });
      }
      const result = await portalRepository.verifyB2COtp(String(email), String(otpCode), purpose ? String(purpose) : 'REGISTER');
      return res.status(result.valid ? 200 : 400).json({
        success: result.valid,
        message: result.message
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'OTP verification failed' });
    }
  },

  async b2cResendOtp(req: Request, res: Response) {
    try {
      const { email, purpose } = req.body;
      if (!email) return res.status(400).json({ success: false, message: 'Email is required.' });
      const { otpCode } = await portalRepository.resendB2COtp(String(email), purpose ? String(purpose) : 'REGISTER');
      return res.status(200).json({
        success: true,
        message: 'A new 6-digit OTP verification code has been generated.',
        data: env.NODE_ENV !== 'production' ? { devOtpCode: otpCode } : {}
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to resend OTP' });
    }
  },

  async b2cLogin(req: Request, res: Response) {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ success: false, message: 'Email and password are required.' });
      }
      const customer = await portalRepository.authenticateB2CCustomer(String(email), String(password));
      const payload: PortalJwtPayload = {
        portalType: 'B2C',
        userId: customer.EMAIL,
        userName: customer.FULL_NAME,
        userGroup: 'B2C_CUSTOMER',
        tenantId: customer.TENANT_ID || 'KINS_DEFAULT',
        custAuthId: customer.CUST_AUTH_ID,
        email: customer.EMAIL,
        mobile: customer.MOBILE || undefined
      };
      const token = signPortalToken(payload);
      return res.status(200).json({
        success: true,
        message: 'Welcome to KINSURE LIFE Customer Portal',
        data: { token, user: payload, profile: customer }
      });
    } catch (err: any) {
      const msg = String(err.message || 'Login failed');
      const isOtp = msg.startsWith('OTP_REQUIRED:');
      return res.status(isOtp ? 403 : 401).json({
        success: false,
        otpRequired: isOtp,
        message: msg.replace('OTP_REQUIRED:', '').trim()
      });
    }
  },

  // =========================================================================
  // 2. B2C DASHBOARD, PROFILE, CATALOGUE, CALCULATOR, REQUESTS & SUPPORT
  // =========================================================================

  async b2cDashboard(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const [profile, dashboard] = await Promise.all([
        portalRepository.getB2CProfileById(pu.custAuthId!),
        portalRepository.getB2CDashboard(pu.custAuthId!, pu.email || '')
      ]);
      return res.status(200).json({
        success: true,
        data: { profile, ...dashboard }
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load B2C dashboard' });
    }
  },

  async b2cUpdateProfile(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const updated = await portalRepository.updateB2CProfile(pu.custAuthId!, req.body);
      return res.status(200).json({
        success: true,
        message: 'Customer profile & KYC details updated successfully.',
        data: updated
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to update profile' });
    }
  },

  async getProductCatalogue(_req: Request, res: Response) {
    try {
      const products = await portalRepository.getPublicProductCatalogue();
      return res.status(200).json({ success: true, count: products.length, data: products });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load product catalogue' });
    }
  },

  async b2cCalculatePremium(req: Request, res: Response) {
    try {
      const { prodCode, age, term, gender, sumAssured, payFreq } = req.body;
      const calc = await proposalRepository.calculateTariff({
        prodCode: String(prodCode || ''),
        age: Number(age || 30),
        term: Number(term || 20),
        gender: (gender || 'M') as 'M' | 'F' | 'O',
        sumAssured: Number(sumAssured || 100000),
        payFreq: (payFreq || 'ANNUAL') as any
      });
      return res.status(200).json({ success: true, data: calc });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Premium calculation failed' });
    }
  },

  async b2cCreateServiceRequest(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const { polNo, srType, requestSummary, payload } = req.body;
      if (!polNo || !srType || !requestSummary) {
        return res.status(400).json({ success: false, message: 'Policy Number, Service Type, and Summary are required.' });
      }
      const sr = await portalRepository.createServiceRequest({
        portalType: 'B2C',
        custAuthId: pu.custAuthId,
        polNo: String(polNo),
        srType: String(srType),
        requestSummary: String(requestSummary),
        payloadJson: payload ? JSON.stringify(payload) : undefined,
        createdBy: pu.email || pu.userId
      });
      return res.status(201).json({
        success: true,
        message: `Service Request ${sr.SR_NO} submitted successfully.`,
        data: sr
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to submit service request' });
    }
  },

  async b2cGetTickets(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const tickets = await portalRepository.getSupportTickets({ custAuthId: pu.custAuthId });
      return res.status(200).json({ success: true, count: tickets.length, data: tickets });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load support tickets' });
    }
  },

  async b2cCreateTicket(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const { polNo, category, priority, subject, description } = req.body;
      if (!subject || !description) {
        return res.status(400).json({ success: false, message: 'Subject and Description are required.' });
      }
      const tkt = await portalRepository.createSupportTicket({
        portalType: 'B2C',
        custAuthId: pu.custAuthId,
        polNo,
        category: category || 'GENERAL',
        priority: priority || 'NORMAL',
        subject,
        description,
        createdBy: pu.email || pu.userId
      });
      return res.status(201).json({
        success: true,
        message: `Support Ticket ${tkt.TICKET_NO} created.`,
        data: tkt
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to create ticket' });
    }
  },

  // =========================================================================
  // 3. B2B PARTNER REGISTRATION, LOGIN, DASHBOARD, BRANCHES & USERS
  // =========================================================================

  async b2bRegisterOrg(req: Request, res: Response) {
    try {
      const parsed = b2bRegisterOrgSchema.parse(req.body);
      const result = await portalRepository.registerB2BOrganization(parsed);
      return res.status(201).json({
        success: true,
        message: `Organization '${result.organization.ORG_NAME}' (${result.organization.ORG_CODE}) registered! Pending Internal Administration approval before sign-in.`,
        data: result
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, message: err.issues[0]?.message || 'Validation error', errors: err.issues });
      }
      return res.status(400).json({ success: false, message: err.message || 'Organization registration failed' });
    }
  },

  async b2bLogin(req: Request, res: Response) {
    try {
      const { username, password } = req.body;
      if (!username || !password) {
        return res.status(400).json({ success: false, message: 'Partner Login ID/Email and password are required.' });
      }
      const partner = await portalRepository.authenticateB2BUser(String(username), String(password));
      const payload: PortalJwtPayload = {
        portalType: 'B2B',
        userId: partner.userId,
        userName: partner.userName,
        userGroup: partner.userGroup,
        tenantId: partner.tenantId,
        email: partner.email,
        mobile: partner.mobile,
        orgId: partner.orgId,
        orgCode: partner.orgCode,
        orgName: partner.orgName,
        partnerType: partner.partnerType,
        branchId: partner.branchId,
        intermediaryId: partner.intermediaryId
      };
      const token = signPortalToken(payload);
      return res.status(200).json({
        success: true,
        message: `Welcome to ${partner.orgName} Partner Portal`,
        data: { token, user: payload, partner }
      });
    } catch (err: any) {
      return res.status(401).json({ success: false, message: err.message || 'B2B Login failed' });
    }
  },

  async b2bDashboard(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const data = await portalRepository.getB2BDashboard(pu.orgId!);
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load B2B dashboard' });
    }
  },

  async b2bGetBranches(req: Request, res: Response) {
    try {
      const branches = await portalRepository.getOrgBranches(req.portalUser!.orgId!);
      return res.status(200).json({ success: true, count: branches.length, data: branches });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load branches' });
    }
  },

  async b2bCreateBranch(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const { branchCode, branchName, city, countryCode, managerName, phone, email } = req.body;
      if (!branchCode || !branchName) {
        return res.status(400).json({ success: false, message: 'Branch Code and Branch Name are required.' });
      }
      const branch = await portalRepository.createOrgBranch(
        pu.orgId!,
        { branchCode, branchName, city, countryCode, managerName, phone, email },
        pu.userId
      );
      return res.status(201).json({ success: true, message: `Branch '${branch.BRANCH_NAME}' created.`, data: branch });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to create branch' });
    }
  },

  async b2bGetUsers(req: Request, res: Response) {
    try {
      const users = await portalRepository.getOrgUsers(req.portalUser!.orgId!);
      return res.status(200).json({ success: true, count: users.length, data: users });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load partner users' });
    }
  },

  async b2bCreateUser(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const { userId, userName, password, userGroup, branchId, email, mobile } = req.body;
      if (!userId || !userName || !password) {
        return res.status(400).json({ success: false, message: 'User ID, Full Name, and Password are required.' });
      }
      const created = await portalRepository.createOrgUser(
        pu.orgId!,
        { userId, userName, password, userGroup, branchId: branchId ? Number(branchId) : null, email, mobile },
        pu.userId
      );
      return res.status(201).json({ success: true, message: `Partner user '${userId.toUpperCase()}' created.`, data: created });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to create partner user' });
    }
  },

  async b2bCreateServiceRequest(req: Request, res: Response) {
    try {
      const pu = req.portalUser!;
      const { polNo, srType, requestSummary, payload } = req.body;
      if (!polNo || !srType || !requestSummary) {
        return res.status(400).json({ success: false, message: 'Policy Number, Request Type, and Summary are required.' });
      }
      const sr = await portalRepository.createServiceRequest({
        portalType: 'B2B',
        orgId: pu.orgId,
        polNo: String(polNo),
        srType: String(srType),
        requestSummary: String(requestSummary),
        payloadJson: payload ? JSON.stringify(payload) : undefined,
        createdBy: pu.userId
      });
      return res.status(201).json({
        success: true,
        message: `Partner Endorsement / Service Request ${sr.SR_NO} submitted.`,
        data: sr
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to submit partner request' });
    }
  },

  // =========================================================================
  // 4. ADMIN PORTAL GOVERNANCE (ORGANIZATION APPROVALS)
  // =========================================================================

  async adminGetOrganizations(req: Request, res: Response) {
    try {
      const { status, partnerType, search } = req.query;
      const list = await portalRepository.getAllOrganizations(
        status ? String(status) : undefined,
        partnerType ? String(partnerType) : undefined,
        search ? String(search) : undefined
      );
      return res.status(200).json({ success: true, count: list.length, data: list });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load partner organizations' });
    }
  },

  async adminDecideOrganization(req: Request, res: Response) {
    try {
      const orgId = Number(req.params.orgId);
      const { decision, remarks } = req.body;
      if (!['APPROVED', 'REJECTED', 'SUSPENDED'].includes(String(decision || '').toUpperCase())) {
        return res.status(400).json({ success: false, message: 'Decision must be APPROVED, REJECTED, or SUSPENDED.' });
      }
      const adminUser = (req as any).user?.userId || (req as any).user?.username || 'ADMIN';
      const updated = await portalRepository.decideOrganization(
        orgId,
        String(decision).toUpperCase() as any,
        remarks,
        adminUser
      );
      return res.status(200).json({
        success: true,
        message: `Organization '${updated.ORG_NAME}' marked as ${updated.APPROVAL_STATUS}.`,
        data: updated
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to update organization status' });
    }
  },

  async getSessionMe(req: Request, res: Response) {
    return res.status(200).json({
      success: true,
      data: { user: req.portalUser }
    });
  }
};
