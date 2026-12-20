import { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { z } from 'zod';
import { proposalRepository } from '../repositories/proposalRepository';

const DEFAULT_IL_MED_DIR = path.resolve(process.cwd(), 'uploads', 'il_medical');

async function resolveIlMedicalUploadDir(): Promise<string> {
  const configuredPath = await proposalRepository.getMedicalDocStoragePath();
  const targetDir = configuredPath ? path.resolve(configuredPath) : DEFAULT_IL_MED_DIR;
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  return targetDir;
}

const assuredInputSchema = z.object({
  CUST_CODE: z.string().max(20).optional().nullable(),
  PAS_NAME: z.string().min(1, 'Life Assured name is required').max(150),
  PAS_DOB: z.string().min(1, 'Date of Birth is required'),
  PAS_AGE: z.number().int().min(0).max(120),
  PAS_GENDER: z.enum(['M', 'F', 'O']),
  PAS_OCCUPATION: z.string().max(100).optional().nullable(),
  PAS_ANN_INCOME: z.number().min(0).optional().default(0),
  PAS_ID_TYPE: z.string().max(30).optional().default('NATIONAL_ID'),
  PAS_ID_NO: z.string().max(50).optional().nullable(),
  PAS_MOBILE: z.string().max(25).optional().nullable(),
  PAS_EMAIL: z.string().email().optional().nullable().or(z.literal('')),
  PAS_ADDRESS: z.string().max(300).optional().nullable(),
  PAS_SMOKER_YN: z.enum(['Y', 'N']).optional().default('N'),
  PAS_HIV_YN: z.enum(['Y', 'N']).optional().default('N'),
  PAS_HEIGHT_CM: z.number().nullable().optional(),
  PAS_WEIGHT_KG: z.number().nullable().optional(),
  PAS_BMI: z.number().nullable().optional(),
  PAS_MEDICAL_HISTORY: z.string().max(1000).optional().nullable(),
  PAS_PAYROLL_CODE: z.string().max(50).optional().nullable()
});

const riderInputSchema = z.object({
  PRD_RIDER_CODE: z.string().min(1).max(20),
  PRD_RIDER_NAME: z.string().min(1).max(150),
  PRD_SUM_ASSURED: z.number().min(0),
  PRD_RATE: z.number().optional().default(0.45),
  PRD_PREMIUM: z.number().min(0)
});

const discLoadInputSchema = z.object({
  PDL_TYPE: z.enum(['DISCOUNT', 'LOADING']),
  PDL_REASON: z.string().min(1).max(50),
  PDL_CALC_TYPE: z.enum(['PERCENTAGE', 'FLAT', 'PER_MILLE']).optional().default('PERCENTAGE'),
  PDL_RATE_VALUE: z.number().optional().default(0),
  PDL_AMOUNT: z.number().min(0),
  PDL_REMARKS: z.string().max(300).optional().nullable()
});

const beneficiaryInputSchema = z.object({
  PBEN_NAME: z.string().max(150).optional().default(''),
  PBEN_RELATION: z.string().max(50).optional().default('SPOUSE'),
  PBEN_DOB: z.string().optional().nullable(),
  PBEN_SHARE_PCT: z.number().min(0).max(100).optional().default(100),
  PBEN_ID_TYPE: z.string().max(30).optional().nullable(),
  PBEN_ID_NO: z.string().max(50).optional().nullable(),
  PBEN_CONTACT: z.string().max(50).optional().nullable(),
  PBEN_GUARDIAN_NAME: z.string().max(150).optional().nullable(),
  PBEN_GUARDIAN_RELATION: z.string().max(50).optional().nullable()
});

const exclusionInputSchema = z.object({
  PEX_CODE: z.string().min(1).max(30),
  PEX_DESC: z.string().min(1).max(500),
  PEX_REASON: z.string().max(100).optional()
});

const createProposalSchema = z.object({
  info: z.object({
    PROP_PROD_CODE: z.string().min(1, 'Product code is required').max(20),
    PROP_PLAN_TYPE: z.string().max(30).optional().default('TERM'),
    PROP_TERM: z.number().int().min(1).max(100),
    PROP_PREM_PAY_TERM: z.number().int().min(1).max(100),
    PROP_SUM_ASSURED: z.number().min(1000),
    PROP_PAY_FREQ: z.enum(['ANNUAL', 'SEMI_ANNUAL', 'QUARTERLY', 'MONTHLY', 'SINGLE']).optional().default('ANNUAL'),
    PROP_MOP: z.string().max(30).optional().default('Y'),
    RI_TREATY_ID: z.number().int().nullable().optional(),
    RI_TREATY_CODE: z.string().max(30).nullable().optional()
  }),
  assured: assuredInputSchema,
  riders: z.array(riderInputSchema).optional().default([]),
  discLoads: z.array(discLoadInputSchema).optional().default([]),
  beneficiaries: z.array(beneficiaryInputSchema).optional().default([]),
  exclusions: z.array(exclusionInputSchema).optional().default([]),
  premiumSummary: z.object({
    PPS_MTH_CODE: z.string().optional(),
    PPS_BASE_RATE: z.number().optional(),
    PPS_BASIC_SUM_ASSURED: z.number(),
    PPS_BASIC_PREMIUM: z.number(),
    PPS_TOTAL_RIDER_PREMIUM: z.number(),
    PPS_TOTAL_LOADING: z.number(),
    PPS_TOTAL_DISCOUNT: z.number(),
    PPS_NET_ANNUAL_PREM: z.number(),
    PPS_MODAL_FACTOR: z.number(),
    PPS_INSTALLMENT_PREM: z.number(),
    PPS_TAX_AMOUNT: z.number().optional().default(0),
    PPS_TOTAL_PAYABLE: z.number()
  }).optional()
});

const calculateTariffSchema = z.object({
  prodCode: z.string().optional(),
  mthCode: z.string().optional(),
  age: z.number().int().min(0).max(120),
  term: z.number().int().min(1).max(100),
  gender: z.enum(['M', 'F', 'O']),
  sumAssured: z.number().min(1000),
  payFreq: z.enum(['ANNUAL', 'SEMI_ANNUAL', 'QUARTERLY', 'MONTHLY', 'SINGLE']).optional().default('ANNUAL'),
  riders: z.array(z.object({
    riderCode: z.string(),
    sumAssured: z.number()
  })).optional().default([]),
  discLoads: z.array(z.object({
    type: z.enum(['DISCOUNT', 'LOADING']),
    calcType: z.enum(['PERCENTAGE', 'FLAT', 'PER_MILLE']),
    rateValue: z.number(),
    reason: z.string()
  })).optional().default([])
});

const workflowActionSchema = z.object({
  action: z.enum(['SUBMIT', 'APPROVE', 'REJECT', 'REWORK']),
  comments: z.string().max(1000).optional().default(''),
  userRole: z.string().optional().default('MAKER')
});

export const proposalController = {
  /**
   * GET /api/proposals
   */
  async getProposals(req: Request, res: Response): Promise<void> {
    try {
      const status = req.query.status as string | undefined;
      const search = req.query.search as string | undefined;

      const proposals = await proposalRepository.findAll(status, search);
      res.json({
        success: true,
        count: proposals.length,
        proposals
      });
    } catch (error: any) {
      console.error('Error in getProposals:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve proposals',
        error: error.message
      });
    }
  },

  /**
   * GET /api/proposals/:id
   */
  async getProposalById(req: Request, res: Response): Promise<void> {
    try {
      const identifier = req.params.id.trim();
      const proposal = await proposalRepository.findByProposalNo(identifier);

      if (!proposal) {
        res.status(404).json({
          success: false,
          message: `Proposal '${identifier}' not found.`
        });
        return;
      }

      res.json({
        success: true,
        proposal
      });
    } catch (error: any) {
      console.error('Error in getProposalById:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve proposal detail',
        error: error.message
      });
    }
  },

  /**
   * GET /api/proposals/mop-codes
   * Retrieve MOP dropdown options from STBL_CODE
   */
  async getMopCodes(_req: Request, res: Response): Promise<void> {
    try {
      const options = await proposalRepository.getMopCodes();
      res.json({
        success: true,
        count: options.length,
        options
      });
    } catch (error: any) {
      console.error('Error in getMopCodes:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve Mode of Payment codes from database',
        error: error.message
      });
    }
  },

  /**
   * POST /api/proposals
   */
  async createProposal(req: Request, res: Response): Promise<void> {
    try {
      const validated = createProposalSchema.parse(req.body);
      const username = (req as any).user?.userId || (req as any).user?.USR_ID || 'admin';

      const proposal = await proposalRepository.create(validated, username);

      res.status(201).json({
        success: true,
        message: `Proposal '${proposal.info.PROP_NO}' created successfully.`,
        proposal
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        const detailMsg = error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
        res.status(400).json({
          success: false,
          message: detailMsg ? `Validation error: ${detailMsg}` : 'Validation error',
          errors: error.issues
        });
        return;
      }

      console.error('Error in createProposal:', error);
      res.status(400).json({
        success: false,
        message: error.message || 'Failed to create proposal',
        error: error.message
      });
    }
  },

  /**
   * PUT /api/proposals/:id
   */
  async updateProposal(req: Request, res: Response): Promise<void> {
    try {
      const propNo = req.params.id.trim();
      const validated = createProposalSchema.parse(req.body);
      const username = (req as any).user?.userId || (req as any).user?.USR_ID || 'admin';

      const updated = await proposalRepository.update(propNo, validated, username);

      res.json({
        success: true,
        message: `Proposal '${propNo}' updated successfully.`,
        proposal: updated
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        const detailMsg = error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
        res.status(400).json({
          success: false,
          message: detailMsg ? `Validation error: ${detailMsg}` : 'Validation error',
          errors: error.issues
        });
        return;
      }

      console.error('Error in updateProposal:', error);
      res.status(400).json({
        success: false,
        message: error.message || 'Failed to update proposal',
        error: error.message
      });
    }
  },

  /**
   * DELETE /api/proposals/:id
   */
  async deleteProposal(req: Request, res: Response): Promise<void> {
    try {
      const propNo = req.params.id.trim();
      const success = await proposalRepository.delete(propNo);

      if (!success) {
        res.status(404).json({
          success: false,
          message: `Proposal '${propNo}' not found.`
        });
        return;
      }

      res.json({
        success: true,
        message: `Proposal '${propNo}' deleted successfully.`
      });
    } catch (error: any) {
      console.error('Error in deleteProposal:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to delete proposal',
        error: error.message
      });
    }
  },

  /**
   * POST /api/proposals/calculate-tariff
   * Direct Oracle PKG_TARIFF calculation endpoint
   */
  async calculateTariff(req: Request, res: Response): Promise<void> {
    try {
      const validated = calculateTariffSchema.parse(req.body);
      const result = await proposalRepository.calculateTariff(validated);

      res.json({
        success: true,
        calculation: result
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: 'Validation error',
          errors: error.issues
        });
        return;
      }

      console.error('Error in calculateTariff:', error);
      const rawMsg = String(error?.message || 'Failed to calculate tariff rate');
      const oraMatch = rawMsg.match(/ORA-206\d\d:\s*([^\n]+)/);
      const cleanMsg = oraMatch ? oraMatch[1].trim() : rawMsg;
      const isTariffNotFound = Boolean(oraMatch) || /tariff rate|cover/i.test(cleanMsg);
      res.status(isTariffNotFound ? 400 : 500).json({
        success: false,
        message: cleanMsg,
        error: cleanMsg
      });
    }
  },

  /**
   * POST /api/proposals/:id/workflow
   * Process Maker / Checker / Underwriter workflow decision with database-driven authorization
   */
  async processWorkflow(req: Request, res: Response): Promise<void> {
    try {
      const propNo = req.params.id.trim();
      const validated = workflowActionSchema.parse(req.body);
      const username = (req as any).user?.userId || (req as any).user?.USR_ID || 'admin';
      const userGroup = ((req as any).user?.userGroup || 'ADMIN').toUpperCase();

      const updated = await proposalRepository.processWorkflowAction(
        propNo,
        validated.action,
        validated.comments,
        username,
        validated.userRole,
        userGroup
      );

      res.json({
        success: true,
        message: `Workflow action '${validated.action}' executed successfully on ${propNo}.`,
        proposal: updated
      });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          message: 'Validation error',
          errors: error.issues
        });
        return;
      }

      console.error('Error in processWorkflow:', error);
      res.status(400).json({
        success: false,
        message: error.message || 'Failed to process workflow action',
        error: error.message
      });
    }
  },

  /**
   * GET /api/proposals/medical-grid?age=30&sumAssured=1000000
   * Returns all Age Band x Sum Assured Band rules + the matched rule for given age & SA
   */
  async getMedicalGrid(req: Request, res: Response): Promise<void> {
    try {
      const grid = await proposalRepository.getMedicalGridRules();
      const ageParam = req.query.age !== undefined ? Number(req.query.age) : null;
      const saParam = req.query.sumAssured !== undefined ? Number(req.query.sumAssured) : null;

      let matchedRule = null;
      if (ageParam !== null && saParam !== null && !isNaN(ageParam) && !isNaN(saParam)) {
        matchedRule =
          grid.find(
            (r) =>
              ageParam >= Number(r.AGE_FROM) &&
              ageParam <= Number(r.AGE_TO) &&
              saParam >= Number(r.SA_FROM) &&
              saParam <= Number(r.SA_TO)
          ) || null;

        // Edge fallback: if age < 18, use youngest band; if age > 75, use oldest band
        if (!matchedRule && grid.length > 0) {
          const clampedAge = Math.max(18, Math.min(75, ageParam));
          matchedRule =
            grid.find(
              (r) =>
                clampedAge >= Number(r.AGE_FROM) &&
                clampedAge <= Number(r.AGE_TO) &&
                saParam >= Number(r.SA_FROM) &&
                saParam <= Number(r.SA_TO)
            ) || grid[grid.length - 1];
        }
      }

      res.json({
        success: true,
        grid,
        matchedRule
      });
    } catch (error: any) {
      console.error('Error in getMedicalGrid:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to fetch medical grid'
      });
    }
  },

  /**
   * GET /api/proposals/:id/medical-docs
   */
  async getMedicalDocuments(req: Request, res: Response): Promise<void> {
    try {
      const propNo = req.params.id.trim();
      const documents = await proposalRepository.getMedicalDocuments(propNo);
      res.json({
        success: true,
        documents
      });
    } catch (error: any) {
      console.error('Error in getMedicalDocuments:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to fetch proposal medical documents'
      });
    }
  },

  /**
   * POST /api/proposals/:id/medical-docs/upload
   */
  async uploadMedicalDocument(req: Request, res: Response): Promise<void> {
    try {
      const propNo = req.params.id.trim();
      if (!req.file || !req.file.buffer) {
        res.status(400).json({
          success: false,
          message: 'Please attach a medical examination document file.'
        });
        return;
      }

      const testName = String(req.body.testName || 'Medical Examination Report (MER)').trim();
      const examDate = req.body.examDate ? String(req.body.examDate).trim() : undefined;
      const clinicName = req.body.clinicName ? String(req.body.clinicName).trim() : undefined;
      const remarks = req.body.remarks ? String(req.body.remarks).trim() : undefined;
      const user = (req as any).user?.userId || (req as any).user?.USR_ID || 'ADMIN';

      const targetDir = await resolveIlMedicalUploadDir();
      const ext = path.extname(req.file.originalname) || '';
      const storedFileName = `MED_${propNo.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
      const fullPath = path.join(targetDir, storedFileName);
      fs.writeFileSync(fullPath, req.file.buffer);

      const savedDoc = await proposalRepository.addMedicalDocument({
        propNo,
        testName,
        fileName: req.file.originalname,
        storedFileName,
        filePath: fullPath,
        mimeType: req.file.mimetype,
        fileSize: req.file.size,
        examDate,
        clinicName,
        remarks,
        user
      });

      res.status(201).json({
        success: true,
        message: `Medical document "${req.file.originalname}" uploaded successfully.`,
        document: savedDoc
      });
    } catch (error: any) {
      console.error('Error in uploadMedicalDocument:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to upload medical document'
      });
    }
  },

  /**
   * GET /api/proposals/medical-docs/:docId/download
   */
  async downloadMedicalDocument(req: Request, res: Response): Promise<void> {
    try {
      const docId = Number(req.params.docId);
      const doc = await proposalRepository.getMedicalDocumentById(docId);
      if (!doc) {
        res.status(404).json({ success: false, message: 'Medical document not found' });
        return;
      }

      const fallbackDir = await resolveIlMedicalUploadDir();
      const fullPath =
        doc.FILE_PATH && doc.FILE_PATH.trim()
          ? doc.FILE_PATH.trim()
          : path.join(fallbackDir, doc.STORED_FILE_NAME);

      if (!fs.existsSync(fullPath)) {
        res.status(404).json({ success: false, message: 'Stored medical document file not found on server' });
        return;
      }

      res.setHeader('Content-Type', doc.MIME_TYPE || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(doc.FILE_NAME)}"`);
      res.sendFile(fullPath);
    } catch (error: any) {
      console.error('Error in downloadMedicalDocument:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to download medical document'
      });
    }
  },

  /**
   * POST /api/proposals/:id/copy
   * Copies an existing proposal into a new DRAFT proposal for the same or another customer
   */
  async copyProposal(req: Request, res: Response): Promise<void> {
    try {
      const sourcePropNo = req.params.id;
      const copyMode =
        String(req.body?.copyMode || 'SAME_CUSTOMER').toUpperCase() === 'ANOTHER_CUSTOMER'
          ? 'ANOTHER_CUSTOMER'
          : 'SAME_CUSTOMER';
      const targetCustomerCode = req.body?.targetCustomerCode ? String(req.body.targetCustomerCode).trim() : undefined;
      const copyBeneficiaries =
        req.body?.copyBeneficiaries !== undefined ? Boolean(req.body.copyBeneficiaries) : undefined;
      const username = (req as any).user?.username || 'ADMIN';

      const copied = await proposalRepository.copyProposal(
        sourcePropNo,
        { copyMode, targetCustomerCode, copyBeneficiaries },
        username
      );

      res.status(201).json({
        success: true,
        message: `Proposal copied from ${sourcePropNo} into new Draft Proposal ${copied.info.PROP_NO}.`,
        proposal: copied
      });
    } catch (error: any) {
      console.error('Error in copyProposal:', error);
      res.status(400).json({
        success: false,
        message: error.message || 'Failed to copy proposal'
      });
    }
  },

  /**
   * POST /api/proposals/:id/ri-approval
   * Approves or rejects the selected RI Treaty on a proposal (unlocks FPR collection)
   */
  async processRiApproval(req: Request, res: Response): Promise<void> {
    try {
      const propNo = req.params.id;
      const decision = String(req.body?.decision || 'APPROVE').toUpperCase() === 'REJECT' ? 'REJECT' : 'APPROVE';
      const remarks = req.body?.remarks ? String(req.body.remarks).trim() : undefined;
      const username = (req as any).user?.username || 'RI_OFFICER';

      const updated = await proposalRepository.processRiApproval(propNo, decision, remarks, username);
      res.json({
        success: true,
        message: `Reinsurance (RI) Treaty ${updated.info.RI_TREATY_CODE} ${decision === 'APPROVE' ? 'approved' : 'rejected'} for Proposal ${propNo}.`,
        proposal: updated
      });
    } catch (error: any) {
      console.error('Error in processRiApproval:', error);
      res.status(400).json({
        success: false,
        message: error.message || 'Failed to process RI approval'
      });
    }
  },

  /**
   * DELETE /api/proposals/medical-docs/:docId
   */
  async deleteMedicalDocument(req: Request, res: Response): Promise<void> {
    try {
      const docId = Number(req.params.docId);
      await proposalRepository.deleteMedicalDocument(docId);
      res.json({
        success: true,
        message: 'Medical document removed successfully.'
      });
    } catch (error: any) {
      console.error('Error in deleteMedicalDocument:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to delete medical document'
      });
    }
  }
};
