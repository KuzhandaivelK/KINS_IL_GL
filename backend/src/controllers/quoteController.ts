import { Request, Response } from 'express';
import { z } from 'zod';
import { quoteRepository } from '../repositories/quoteRepository';
import { proposalRepository } from '../repositories/proposalRepository';
import {
  buildEndowmentBenefitIllustration,
  generateEndowmentIllustrationPdf,
  buildVulBenefitIllustration,
  generateVulIllustrationPdf
} from '../services/benefitIllustrationService';
import { PremiumCalculationRequest, PremiumCalculationResponse } from '../types/quote';

const riderInputSchema = z.object({
  PRIDER_CODE: z.string().min(1, 'Rider code is required').max(20),
  PRIDER_NAME: z.string().max(200).optional(),
  PRIDER_SUM_ASSURED: z.number().nullable().optional(),
  PRIDER_PREMIUM: z.number().nullable().optional()
});

const createQuoteSchema = z.object({
  PROS_FULL_NAME: z.string().min(1, 'Prospect full name is required').max(200),
  PROS_DOB: z.string().nullable().optional(),
  PROS_AGE: z.number().min(0).max(120).nullable().optional(),
  PROS_GENDER: z.enum(['M', 'F', 'O']).optional().default('M'),
  PROS_ANN_SALARY: z.number().nullable().optional(),
  PROS_PLAN: z.string().min(1, 'Plan code is required').max(20),
  PROS_TERM: z.number().min(1).max(100).nullable().optional(),
  PROS_SUM_ASSURED: z.number().positive('Sum Assured must be greater than 0'),
  PROS_PREMIUM: z.number().nullable().optional(),
  riders: z.array(riderInputSchema).optional().default([])
});

const updateQuoteSchema = z.object({
  PROS_FULL_NAME: z.string().min(1, 'Prospect full name is required').max(200),
  PROS_DOB: z.string().nullable().optional(),
  PROS_AGE: z.number().min(0).max(120).nullable().optional(),
  PROS_GENDER: z.enum(['M', 'F', 'O']).optional().default('M'),
  PROS_ANN_SALARY: z.number().nullable().optional(),
  PROS_PLAN: z.string().min(1, 'Plan code is required').max(20),
  PROS_TERM: z.number().min(1).max(100).nullable().optional(),
  PROS_SUM_ASSURED: z.number().positive('Sum Assured must be greater than 0'),
  PROS_PREMIUM: z.number().nullable().optional(),
  riders: z.array(riderInputSchema).optional()
});

const calculateSchema = z.object({
  PROS_PLAN: z.string().min(1),
  PROS_AGE: z.number().min(0).max(120),
  PROS_GENDER: z.string().optional().default('M'),
  PROS_TERM: z.number().min(1).max(100),
  PROS_SUM_ASSURED: z.number().positive(),
  riders: z.array(z.object({
    PRIDER_CODE: z.string().min(1),
    PRIDER_SUM_ASSURED: z.number().nonnegative()
  })).optional().default([])
});

export const quoteController = {
  /**
   * GET /api/quotes
   */
  async getQuotes(req: Request, res: Response): Promise<void> {
    try {
      const search = req.query.search as string | undefined;
      const plan = req.query.plan as string | undefined;

      const quotes = await quoteRepository.findAll(search, plan);
      res.json({
        success: true,
        count: quotes.length,
        quotes
      });
    } catch (error: any) {
      console.error('Error in getQuotes:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve quotes from TBL_PROSPECTS',
        error: error.message
      });
    }
  },

  /**
   * GET /api/quotes/:id
   */
  async getQuoteById(req: Request, res: Response): Promise<void> {
    try {
      const prosUid = parseInt(req.params.id, 10);
      if (isNaN(prosUid)) {
        res.status(400).json({
          success: false,
          message: 'Invalid Quote ID parameter'
        });
        return;
      }

      const quote = await quoteRepository.findByUid(prosUid);
      if (!quote) {
        res.status(404).json({
          success: false,
          message: `Quote with ID #${prosUid} not found`
        });
        return;
      }

      res.json({
        success: true,
        quote
      });
    } catch (error: any) {
      console.error('Error in getQuoteById:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve quote details',
        error: error.message
      });
    }
  },

  /**
   * POST /api/quotes
   */
  async createQuote(req: Request, res: Response): Promise<void> {
    try {
      const parseResult = createQuoteSchema.safeParse(req.body);
      if (!parseResult.success) {
        res.status(400).json({
          success: false,
          message: 'Validation failed for quote data',
          errors: parseResult.error.format()
        });
        return;
      }

      const username = (req as any).user?.username || 'admin';
      const created = await quoteRepository.create(parseResult.data, username);

      res.status(201).json({
        success: true,
        message: `Quick Quote #${created.PROS_UID} created successfully for ${created.PROS_FULL_NAME}`,
        quote: created
      });
    } catch (error: any) {
      console.error('Error in createQuote:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to create quick quote in database',
        error: error.message
      });
    }
  },

  /**
   * PUT /api/quotes/:id
   */
  async updateQuote(req: Request, res: Response): Promise<void> {
    try {
      const prosUid = parseInt(req.params.id, 10);
      if (isNaN(prosUid)) {
        res.status(400).json({
          success: false,
          message: 'Invalid Quote ID parameter'
        });
        return;
      }

      const parseResult = updateQuoteSchema.safeParse(req.body);
      if (!parseResult.success) {
        res.status(400).json({
          success: false,
          message: 'Validation failed for quote data',
          errors: parseResult.error.format()
        });
        return;
      }

      const existing = await quoteRepository.findByUid(prosUid);
      if (!existing) {
        res.status(404).json({
          success: false,
          message: `Quote with ID #${prosUid} not found`
        });
        return;
      }

      const username = (req as any).user?.username || 'admin';
      const updated = await quoteRepository.update(prosUid, parseResult.data, username);

      res.json({
        success: true,
        message: `Quick Quote #${prosUid} successfully updated`,
        quote: updated
      });
    } catch (error: any) {
      console.error('Error in updateQuote:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to update quote in database',
        error: error.message
      });
    }
  },

  /**
   * DELETE /api/quotes/:id
   */
  async deleteQuote(req: Request, res: Response): Promise<void> {
    try {
      const prosUid = parseInt(req.params.id, 10);
      if (isNaN(prosUid)) {
        res.status(400).json({
          success: false,
          message: 'Invalid Quote ID parameter'
        });
        return;
      }

      const existing = await quoteRepository.findByUid(prosUid);
      if (!existing) {
        res.status(404).json({
          success: false,
          message: `Quote with ID #${prosUid} not found`
        });
        return;
      }

      const deleted = await quoteRepository.delete(prosUid);
      if (deleted) {
        res.json({
          success: true,
          message: `Quote #${prosUid} and its attached riders were deleted successfully`
        });
      } else {
        res.status(500).json({
          success: false,
          message: `Failed to delete quote #${prosUid}`
        });
      }
    } catch (error: any) {
      console.error('Error in deleteQuote:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to delete quote',
        error: error.message
      });
    }
  },

  /**
   * POST /api/quotes/calculate
   * Premium Calculation Engine hook.
   * Currently calculates indicative actuarial life premium based on Sum Assured, Age, Term, and Riders.
   * Ready to delegate to Oracle DB package procedures once supplied.
   */
  async calculatePremium(req: Request, res: Response): Promise<void> {
    try {
      const parseResult = calculateSchema.safeParse(req.body);
      if (!parseResult.success) {
        res.status(400).json({
          success: false,
          message: 'Invalid premium calculation parameters',
          errors: parseResult.error.format()
        });
        return;
      }

      const { PROS_PLAN, PROS_AGE, PROS_GENDER, PROS_TERM, PROS_SUM_ASSURED, riders } = parseResult.data;

      // Try live Oracle PKG_PROPOSAL_TARIFF first if a product plan is selected
      if (PROS_PLAN && PROS_PLAN.trim()) {
        try {
          const calc = await proposalRepository.calculateTariff({
            prodCode: PROS_PLAN.trim(),
            age: PROS_AGE,
            term: PROS_TERM,
            gender: (PROS_GENDER || 'M') as 'M' | 'F' | 'O',
            sumAssured: PROS_SUM_ASSURED,
            payFreq: 'ANNUAL',
            riders: (riders || []).map((r) => ({
              riderCode: r.PRIDER_CODE,
              sumAssured: r.PRIDER_SUM_ASSURED
            }))
          });

          const totalAnnual = calc.netAnnualPremium;
          const calculationResult: PremiumCalculationResponse = {
            basicPremium: calc.basicPremium,
            riderPremiums: (calc.riders || []).map((r) => ({
              riderCode: r.riderCode,
              premium: r.premium
            })),
            totalPremium: totalAnnual,
            modalPremiums: {
              annual: totalAnnual,
              semiAnnual: Math.round(totalAnnual * 0.52 * 100) / 100,
              quarterly: Math.round(totalAnnual * 0.265 * 100) / 100,
              monthly: Math.round(totalAnnual * 0.088 * 100) / 100
            },
            note:
              calc.ratePer === 1
                ? `Calculated via Tariff Engine [${calc.mthCode}]: Fixed Premium ${calc.tariffRate} (Per 1 Unit).`
                : `Calculated via Tariff Engine [${calc.mthCode}]: Rate ${calc.tariffRate} per ${calc.ratePer} SA.`
          };

          res.json({ success: true, calculation: calculationResult });
          return;
        } catch (tariffErr: any) {
          console.log(`[QuickQuote] Falling back to indicative calculation for ${PROS_PLAN}:`, tariffErr?.message);
        }
      }

      // Fallback indicative actuarial rate calculation (per 1,000 Sum Assured)
      const baseRatePerThousand = Math.max(1.5, (PROS_AGE * 0.12) + (PROS_TERM * 0.05));
      const basicPremium = Math.round(((PROS_SUM_ASSURED / 1000) * baseRatePerThousand) * 100) / 100;

      // Rider premiums
      const riderPremiums = (riders || []).map((r) => {
        // Indicative rider rate ~ 0.45 per 1,000 SA
        const riderRate = 0.45;
        const premium = Math.round(((r.PRIDER_SUM_ASSURED / 1000) * riderRate) * 100) / 100;
        return {
          riderCode: r.PRIDER_CODE,
          premium
        };
      });

      const totalRiderPremium = riderPremiums.reduce((sum, r) => sum + r.premium, 0);
      const totalAnnual = Math.round((basicPremium + totalRiderPremium) * 100) / 100;

      // Standard life modal frequency factors:
      // Semi-Annual: 52% of Annual
      // Quarterly: 26.5% of Annual
      // Monthly: 8.8% of Annual
      const calculationResult: PremiumCalculationResponse = {
        basicPremium,
        riderPremiums,
        totalPremium: totalAnnual,
        modalPremiums: {
          annual: totalAnnual,
          semiAnnual: Math.round(totalAnnual * 0.52 * 100) / 100,
          quarterly: Math.round(totalAnnual * 0.265 * 100) / 100,
          monthly: Math.round(totalAnnual * 0.088 * 100) / 100
        },
        note: 'Indicative actuarial calculation.'
      };

      res.json({
        success: true,
        calculation: calculationResult
      });
    } catch (error: any) {
      console.error('Error in calculatePremium:', error);
      res.status(500).json({
        success: false,
        message: 'Error calculating premium',
        error: error.message
      });
    }
  },

  /**
   * POST /api/quotes/benefit-illustration
   * Builds year-by-year Endowment Policy Benefit Illustration via SP_BUILD_ENDOWMENT_BI
   */
  async getBenefitIllustration(req: Request, res: Response): Promise<void> {
    try {
      const { PROS_FULL_NAME, PROS_PLAN, PROS_AGE, PROS_GENDER, PROS_TERM, PROS_SUM_ASSURED, PROS_PREMIUM } = req.body;
      if (!PROS_PLAN || !PROS_TERM || !PROS_SUM_ASSURED) {
        res.status(400).json({
          success: false,
          message: 'Plan, Policy Term, and Sum Assured are required to generate Benefit Illustration.'
        });
        return;
      }

      const illustration = await buildEndowmentBenefitIllustration({
        prospectName: PROS_FULL_NAME || 'Valued Prospect',
        prodCode: String(PROS_PLAN),
        age: Number(PROS_AGE || 30),
        gender: String(PROS_GENDER || 'M'),
        term: Number(PROS_TERM),
        sumAssured: Number(PROS_SUM_ASSURED),
        annualPremium: PROS_PREMIUM ? Number(PROS_PREMIUM) : undefined,
        surrenderFactor: 0.65
      });

      res.json({ success: true, illustration });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message || 'Failed to build Endowment Benefit Illustration'
      });
    }
  },

  /**
   * POST /api/quotes/benefit-illustration/pdf
   * Builds Endowment Benefit Illustration and streams downloadable PDF file
   */
  async downloadBenefitIllustrationPdf(req: Request, res: Response): Promise<void> {
    try {
      const { PROS_FULL_NAME, PROS_PLAN, PROS_AGE, PROS_GENDER, PROS_TERM, PROS_SUM_ASSURED, PROS_PREMIUM } = req.body;
      if (!PROS_PLAN || !PROS_TERM || !PROS_SUM_ASSURED) {
        res.status(400).json({
          success: false,
          message: 'Plan, Policy Term, and Sum Assured are required to download Benefit Illustration PDF.'
        });
        return;
      }

      const illustration = await buildEndowmentBenefitIllustration({
        prospectName: PROS_FULL_NAME || 'Valued Prospect',
        prodCode: String(PROS_PLAN),
        age: Number(PROS_AGE || 30),
        gender: String(PROS_GENDER || 'M'),
        term: Number(PROS_TERM),
        sumAssured: Number(PROS_SUM_ASSURED),
        annualPremium: PROS_PREMIUM ? Number(PROS_PREMIUM) : undefined,
        surrenderFactor: 0.65
      });

      const pdfBuffer = await generateEndowmentIllustrationPdf(illustration);
      const safePlan = illustration.prodCode.replace(/[^A-Z0-9_-]/gi, '');
      const fileName = `Endowment_Benefit_Illustration_${safePlan}_${illustration.policyTerm}Yr.pdf`;

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      res.status(200).send(pdfBuffer);
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message || 'Failed to generate Benefit Illustration PDF'
      });
    }
  },

  /**
   * POST /api/quotes/vul-benefit-illustration
   * Builds year-by-year Variable Universal Life (VUL) Benefit Illustration with Escalation Premium & Fund Projections
   */
  async getVulBenefitIllustration(req: Request, res: Response): Promise<void> {
    try {
      const {
        PROS_FULL_NAME,
        PROS_PLAN,
        PROS_AGE,
        PROS_GENDER,
        SMOKER,
        PROS_TERM,
        PROS_PPT,
        PROS_SUM_ASSURED,
        INITIAL_PREMIUM,
        PROS_PREMIUM,
        ESCALATION_RATE,
        ESCALATION_TYPE,
        ESCALATION_MAX_YRS,
        DEATH_BENEFIT_OPT,
        LOW_RATE,
        HIGH_RATE,
        ME_CHARGE_PCT,
        WITHDRAWAL_START_YR,
        WITHDRAWAL_ANNUAL,
        REDIRECTION_NOTE,
        FUND_ALLOCATIONS
      } = req.body;

      if (!PROS_PLAN || !PROS_TERM || !PROS_SUM_ASSURED) {
        res.status(400).json({
          success: false,
          message: 'Plan, Policy Term, and Sum Assured are required to generate VUL Benefit Illustration.'
        });
        return;
      }

      const illustration = await buildVulBenefitIllustration({
        prospectName: PROS_FULL_NAME || 'Valued Prospect',
        prodCode: String(PROS_PLAN),
        age: Number(PROS_AGE || 35),
        gender: String(PROS_GENDER || 'M'),
        smoker: SMOKER === true || String(SMOKER || '').toUpperCase() === 'YES' || String(SMOKER || '').toUpperCase() === 'Y',
        term: Number(PROS_TERM),
        ppt: PROS_PPT ? Number(PROS_PPT) : undefined,
        sumAssured: Number(PROS_SUM_ASSURED),
        initialPremium: INITIAL_PREMIUM || PROS_PREMIUM ? Number(INITIAL_PREMIUM || PROS_PREMIUM) : undefined,
        escalationRate: ESCALATION_RATE !== undefined && ESCALATION_RATE !== '' ? Number(ESCALATION_RATE) : undefined,
        escalationType: ESCALATION_TYPE || undefined,
        escalationMaxYears: ESCALATION_MAX_YRS ? Number(ESCALATION_MAX_YRS) : undefined,
        deathBenefitOption: DEATH_BENEFIT_OPT || undefined,
        lowRate: LOW_RATE !== undefined && LOW_RATE !== '' ? Number(LOW_RATE) : undefined,
        highRate: HIGH_RATE !== undefined && HIGH_RATE !== '' ? Number(HIGH_RATE) : undefined,
        meChargePct: ME_CHARGE_PCT !== undefined && ME_CHARGE_PCT !== '' ? Number(ME_CHARGE_PCT) : undefined,
        withdrawalStartYear: WITHDRAWAL_START_YR ? Number(WITHDRAWAL_START_YR) : undefined,
        withdrawalAnnualAmount: WITHDRAWAL_ANNUAL !== undefined && WITHDRAWAL_ANNUAL !== '' ? Number(WITHDRAWAL_ANNUAL) : undefined,
        redirectionNote: REDIRECTION_NOTE || undefined,
        fundAllocations: Array.isArray(FUND_ALLOCATIONS) ? FUND_ALLOCATIONS : undefined
      });

      res.json({ success: true, illustration });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message || 'Failed to build VUL Benefit Illustration'
      });
    }
  },

  /**
   * POST /api/quotes/vul-benefit-illustration/pdf
   * Streams downloadable PDF for Variable Universal Life (VUL) Benefit Illustration
   */
  async downloadVulBenefitIllustrationPdf(req: Request, res: Response): Promise<void> {
    try {
      const {
        PROS_FULL_NAME,
        PROS_PLAN,
        PROS_AGE,
        PROS_GENDER,
        SMOKER,
        PROS_TERM,
        PROS_PPT,
        PROS_SUM_ASSURED,
        INITIAL_PREMIUM,
        PROS_PREMIUM,
        ESCALATION_RATE,
        ESCALATION_TYPE,
        ESCALATION_MAX_YRS,
        DEATH_BENEFIT_OPT,
        LOW_RATE,
        HIGH_RATE,
        ME_CHARGE_PCT,
        WITHDRAWAL_START_YR,
        WITHDRAWAL_ANNUAL,
        REDIRECTION_NOTE,
        FUND_ALLOCATIONS
      } = req.body;

      if (!PROS_PLAN || !PROS_TERM || !PROS_SUM_ASSURED) {
        res.status(400).json({
          success: false,
          message: 'Plan, Policy Term, and Sum Assured are required to download VUL Benefit Illustration PDF.'
        });
        return;
      }

      const illustration = await buildVulBenefitIllustration({
        prospectName: PROS_FULL_NAME || 'Valued Prospect',
        prodCode: String(PROS_PLAN),
        age: Number(PROS_AGE || 35),
        gender: String(PROS_GENDER || 'M'),
        smoker: SMOKER === true || String(SMOKER || '').toUpperCase() === 'YES' || String(SMOKER || '').toUpperCase() === 'Y',
        term: Number(PROS_TERM),
        ppt: PROS_PPT ? Number(PROS_PPT) : undefined,
        sumAssured: Number(PROS_SUM_ASSURED),
        initialPremium: INITIAL_PREMIUM || PROS_PREMIUM ? Number(INITIAL_PREMIUM || PROS_PREMIUM) : undefined,
        escalationRate: ESCALATION_RATE !== undefined && ESCALATION_RATE !== '' ? Number(ESCALATION_RATE) : undefined,
        escalationType: ESCALATION_TYPE || undefined,
        escalationMaxYears: ESCALATION_MAX_YRS ? Number(ESCALATION_MAX_YRS) : undefined,
        deathBenefitOption: DEATH_BENEFIT_OPT || undefined,
        lowRate: LOW_RATE !== undefined && LOW_RATE !== '' ? Number(LOW_RATE) : undefined,
        highRate: HIGH_RATE !== undefined && HIGH_RATE !== '' ? Number(HIGH_RATE) : undefined,
        meChargePct: ME_CHARGE_PCT !== undefined && ME_CHARGE_PCT !== '' ? Number(ME_CHARGE_PCT) : undefined,
        withdrawalStartYear: WITHDRAWAL_START_YR ? Number(WITHDRAWAL_START_YR) : undefined,
        withdrawalAnnualAmount: WITHDRAWAL_ANNUAL !== undefined && WITHDRAWAL_ANNUAL !== '' ? Number(WITHDRAWAL_ANNUAL) : undefined,
        redirectionNote: REDIRECTION_NOTE || undefined,
        fundAllocations: Array.isArray(FUND_ALLOCATIONS) ? FUND_ALLOCATIONS : undefined
      });

      const pdfBuffer = await generateVulIllustrationPdf(illustration);
      const safePlan = illustration.prodCode.replace(/[^A-Z0-9_-]/gi, '');
      const fileName = `VUL_Benefit_Illustration_${safePlan}_${illustration.policyTerm}Yr.pdf`;

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Content-Length', pdfBuffer.length);
      res.status(200).send(pdfBuffer);
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message || 'Failed to generate VUL Benefit Illustration PDF'
      });
    }
  }
};
