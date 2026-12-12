import { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { customerRepository } from '../repositories/customerRepository';
import { extractTextFromDocument, parseKycText } from '../utils/kycOcrParser';

const optionalStr = (max: number) => z.string().max(max).optional().nullable().or(z.literal(''));

const baseCustomerFields = {
  salutation: optionalStr(10),
  firstName: optionalStr(100),
  middleName: optionalStr(100),
  lastName: optionalStr(100),
  dob: optionalStr(20),
  gender: optionalStr(10),
  maritalStatus: optionalStr(10),
  religion: optionalStr(100),
  nationality: optionalStr(60),
  fatherSpouseName: optionalStr(150),
  customerType: optionalStr(50),
  phone: optionalStr(30),
  altPhone: optionalStr(30),
  email: optionalStr(200),
  address: optionalStr(500),
  sameAsPermanent: z.enum(['Y', 'N']).optional(),
  permAddress: optionalStr(500),
  city: optionalStr(100),
  state: optionalStr(100),
  postalCode: optionalStr(20),
  country: optionalStr(80),
  occupation: optionalStr(100),
  employerName: optionalStr(150),
  annualIncome: z.union([z.number(), z.string(), z.null()]).optional(),
  sourceOfFunds: optionalStr(100),
  bankName: optionalStr(150),
  bankAccount: optionalStr(60),
  ifscSwift: optionalStr(40),
  kycIdType: optionalStr(40),
  kycIdNumber: optionalStr(80),
  kycIdIssueDate: optionalStr(20),
  kycIdExpiryDate: optionalStr(20),
  kycTaxId: optionalStr(60),
  kycStatus: z.enum(['PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED']).optional(),
  kycPepFlag: z.enum(['Y', 'N']).optional(),
  kycRiskRating: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  kycDocFilename: optionalStr(255),
  kycDocPath: optionalStr(500),
  kycOcrRawText: z.string().max(50000).optional().nullable(),
  kycRemarks: optionalStr(500)
};

const createCustomerSchema = z.object({
  customerId: z.string().trim().max(20, 'Customer ID cannot exceed 20 characters').optional().default(''),
  customerName: z.string().trim().min(1, 'Customer Name is required').max(200),
  status: z.enum(['Y', 'N']).default('Y'),
  ...baseCustomerFields,
  firstName: z.string().trim().min(1, 'First Name is required').max(100),
  dob: z.string().trim().min(1, 'Date of Birth is required').max(20),
  phone: z.string().trim().min(1, 'Mobile Number is required').max(30)
});

const updateCustomerSchema = z.object({
  customerName: z.string().trim().min(1).max(200).optional(),
  status: z.enum(['Y', 'N']).optional(),
  ...baseCustomerFields,
  firstName: z.string().trim().min(1, 'First Name is required').max(100).optional(),
  dob: z.string().trim().min(1, 'Date of Birth is required').max(20).optional(),
  phone: z.string().trim().min(1, 'Mobile Number is required').max(30).optional()
});

function sanitizeIncome(val: any): number | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  const num = Number(val);
  return Number.isNaN(num) ? null : num;
}

export class CustomerController {
  /**
   * GET /api/customers
   */
  async listCustomers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const search = req.query.search as string | undefined;
      const kycStatus = req.query.kycStatus as string | undefined;
      const customers = await customerRepository.findAll(search, kycStatus);

      res.status(200).json({
        success: true,
        data: { customers }
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/customers/:customerId
   */
  async getCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const customerId = req.params.customerId;
      const customer = await customerRepository.findMappedByCustomerId(customerId);

      if (!customer) {
        res.status(404).json({
          success: false,
          message: `Customer '${customerId}' not found.`
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: { customer }
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/customers/:customerId/proposal-assured
   * Fetches assured details via SP_GET_CUSTOMER_FOR_PROPOSAL for Proposal Entry auto-fill
   */
  async getCustomerForProposal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const customerId = req.params.customerId.trim();
      const assured = await customerRepository.fetchCustomerForProposal(customerId);
      if (!assured) {
        res.status(404).json({
          success: false,
          message: `Customer '${customerId}' not found in Customer Master.`
        });
        return;
      }
      res.status(200).json({
        success: true,
        message: `Fetched assured details for customer '${assured.customerCode}'.`,
        data: { assured }
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/customers/ocr-scan
   * Scans an uploaded KYC image (JPG/PNG/WEBP/BMP/TIFF) or PDF (e.g. Aadhaar, National ID, Passport, PAN)
   * and returns structured auto-fill fields + saved document metadata.
   */
  async scanKycDocument(req: Request, res: Response): Promise<void> {
    try {
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file) {
        res.status(400).json({
          success: false,
          message: 'Please upload an image (JPG, PNG, WEBP) or PDF file of the identity document.'
        });
        return;
      }

      const buffer = file.buffer || (file.path ? fs.readFileSync(file.path) : null);
      if (!buffer || buffer.length === 0) {
        res.status(400).json({ success: false, message: 'Uploaded file is empty.' });
        return;
      }

      // Persist KYC upload under backend/uploads/kyc
      const uploadDir = path.resolve(process.cwd(), 'uploads', 'kyc');
      fs.mkdirSync(uploadDir, { recursive: true });
      const safeName = `${Date.now()}_${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const savedPath = path.join(uploadDir, safeName);
      fs.writeFileSync(savedPath, buffer);

      const { rawText, method, confidence } = await extractTextFromDocument(buffer, file.mimetype, file.originalname);
      const extracted = parseKycText(rawText);

      const autoFilledKeys = Object.entries(extracted).filter(
        ([k, v]) => k !== 'detectedDocType' && v !== undefined && v !== null && String(v).trim() !== ''
      );

      res.status(200).json({
        success: true,
        message: `Document scanned (${extracted.detectedDocType}) — ${autoFilledKeys.length} field(s) extracted for auto-fill.`,
        data: {
          rawText,
          extractionMethod: method,
          confidence,
          extracted,
          autoFilledFields: autoFilledKeys.map(([k]) => k),
          savedDocument: {
            fileName: file.originalname,
            storedPath: `uploads/kyc/${safeName}`
          }
        }
      });
    } catch (err: any) {
      res.status(400).json({
        success: false,
        message: err?.message || 'Failed to scan identity document. Ensure the file is a clear image or valid PDF.'
      });
    }
  }

  /**
   * POST /api/customers
   */
  async createCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = createCustomerSchema.parse(req.body);
      const manualId = parsed.customerId ? parsed.customerId.trim().toUpperCase() : '';

      if (manualId && manualId !== 'AUTO') {
        const existing = await customerRepository.findByCustomerId(manualId);
        if (existing) {
          res.status(409).json({
            success: false,
            message: `Customer with ID '${manualId}' already exists.`
          });
          return;
        }
      }

      const creator = (req as any).user?.userId || 'admin';
      const created = await customerRepository.create({
        ...parsed,
        customerId: manualId || 'AUTO',
        customerName: parsed.customerName.trim(),
        annualIncome: sanitizeIncome(parsed.annualIncome),
        createdBy: creator
      });

      res.status(201).json({
        success: true,
        message: `Customer '${created.customerId}' created successfully.`,
        data: { customer: created }
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: err.errors.map((e) => e.message).join(', ')
        });
        return;
      }
      next(err);
    }
  }

  /**
   * PUT /api/customers/:customerId
   */
  async updateCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const customerId = req.params.customerId;
      const parsed = updateCustomerSchema.parse(req.body);

      const existing = await customerRepository.findByCustomerId(customerId);
      if (!existing) {
        res.status(404).json({
          success: false,
          message: `Customer '${customerId}' not found.`
        });
        return;
      }

      const modifier = (req as any).user?.userId || 'admin';
      const updated = await customerRepository.update(customerId, {
        ...parsed,
        annualIncome: sanitizeIncome(parsed.annualIncome),
        modifiedBy: modifier
      });

      res.status(200).json({
        success: true,
        message: `Customer '${customerId}' updated successfully.`,
        data: { customer: updated }
      });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: err.errors.map((e) => e.message).join(', ')
        });
        return;
      }
      next(err);
    }
  }

  /**
   * DELETE /api/customers/:customerId
   */
  async deleteCustomer(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const customerId = req.params.customerId;

      const existing = await customerRepository.findByCustomerId(customerId);
      if (!existing) {
        res.status(404).json({
          success: false,
          message: `Customer '${customerId}' not found.`
        });
        return;
      }

      await customerRepository.delete(customerId);

      res.status(200).json({
        success: true,
        message: `Customer '${customerId}' deleted successfully.`
      });
    } catch (err) {
      next(err);
    }
  }
}

export const customerController = new CustomerController();
