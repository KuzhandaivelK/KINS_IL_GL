import { Request, Response } from 'express';
import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';
import { productRepository } from '../repositories/productRepository';
import { quoteRepository } from '../repositories/quoteRepository';
import { quoteController } from './quoteController';
import { portalPhase2Repository } from '../repositories/portalPhase2Repository';

function getPortalOwnerTag(req: Request): { tag: string; prefix: string } {
  const pu = req.portalUser;
  if (!pu) {
    return { tag: 'PORTAL_ANON', prefix: 'PORTAL_ANON' };
  }
  if (pu.portalType === 'B2C') {
    const tag = `B2C_${pu.custAuthId || pu.userId}`.slice(0, 30);
    return { tag, prefix: tag };
  }
  const orgPrefix = `B2B_${pu.orgId}_`;
  const tag = `${orgPrefix}${pu.userId || 'USER'}`.slice(0, 30);
  return { tag, prefix: orgPrefix };
}

export const portalQuickQuoteController = {
  /**
   * GET /api/portal/quick-quote/products
   * Returns active Individual Life (IL) products with their attached covers/riders.
   */
  async getProducts(req: Request, res: Response): Promise<void> {
    try {
      const pu = req.portalUser;
      let ilProducts = await productRepository.findAll(undefined, undefined, 'IL');

      // For B2B partners, restrict to authorized quotable products if org mappings exist
      if (pu?.portalType === 'B2B' && pu.orgId) {
        try {
          const authProds = await portalPhase2Repository.getB2BAuthorizedProducts(pu.orgId);
          const quotableCodes = new Set(
            (authProds || [])
              .filter((p: any) => p.CAN_QUOTE_YN === 'Y')
              .map((p: any) => String(p.PROD_CODE))
          );
          if (quotableCodes.size > 0) {
            const filtered = ilProducts.filter((p) => quotableCodes.has(String(p.PROD_CODE)));
            if (filtered.length > 0) {
              ilProducts = filtered;
            }
          }
        } catch {
          // Fallback to all IL products if org product map lookup fails
        }
      }

      // Attach covers/riders to each IL product
      const detailed = await Promise.all(
        ilProducts.map(async (p) => {
          const full = await productRepository.findByCode(p.PROD_CODE);
          return full || { ...p, covers: [] };
        })
      );

      res.status(200).json({
        success: true,
        count: detailed.length,
        data: detailed
      });
    } catch (err: any) {
      console.error('Portal Quick Quote getProducts error:', err);
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to load Individual Life products'
      });
    }
  },

  /**
   * POST /api/portal/quick-quote/calculate
   */
  async calculate(req: Request, res: Response): Promise<void> {
    return quoteController.calculatePremium(req, res);
  },

  /**
   * POST /api/portal/quick-quote/benefit-illustration
   */
  async getBenefitIllustration(req: Request, res: Response): Promise<void> {
    return quoteController.getBenefitIllustration(req, res);
  },

  /**
   * POST /api/portal/quick-quote/benefit-illustration/pdf
   */
  async downloadBenefitIllustrationPdf(req: Request, res: Response): Promise<void> {
    return quoteController.downloadBenefitIllustrationPdf(req, res);
  },

  /**
   * GET /api/portal/quick-quote/quotes
   * Returns saved Quick Quotes isolated to the authenticated B2C customer or B2B organization.
   */
  async getQuotes(req: Request, res: Response): Promise<void> {
    let connection: oracledb.Connection | null = null;
    try {
      const pu = req.portalUser;
      const { tag, prefix } = getPortalOwnerTag(req);
      connection = await getConnection();

      let sql = `
        SELECT
          p.PROS_UID,
          p.PROS_FULL_NAME,
          TO_CHAR(p.PROS_DOB, 'YYYY-MM-DD') AS PROS_DOB,
          p.PROS_AGE,
          p.PROS_GENDER,
          p.PROS_ANN_SALARY,
          p.PROS_PLAN,
          p.PROS_TERM,
          p.PROS_SUM_ASSURED,
          p.PROS_PREMIUM,
          p.PROS_CREATED_BY,
          TO_CHAR(p.PROS_CREATED_ON, 'YYYY-MM-DD HH24:MI:SS') AS PROS_CREATED_ON,
          prod.PROD_NAME AS PLAN_NAME,
          NVL((SELECT COUNT(1) FROM TBL_PROSPECT_RIDER r WHERE r.PROS_UID = p.PROS_UID), 0) AS RIDER_COUNT,
          (NVL(p.PROS_PREMIUM, 0) + NVL((SELECT SUM(r.PRIDER_PREMIUM) FROM TBL_PROSPECT_RIDER r WHERE r.PROS_UID = p.PROS_UID), 0)) AS TOTAL_PREMIUM
        FROM TBL_PROSPECTS p
        LEFT JOIN MTBL_PRODUCT prod ON p.PROS_PLAN = prod.PROD_CODE
        WHERE 1=1
      `;
      const binds: Record<string, any> = {};

      if (pu?.portalType === 'B2C') {
        sql += ` AND p.PROS_CREATED_BY = :ownerTag`;
        binds.ownerTag = tag;
      } else {
        sql += ` AND p.PROS_CREATED_BY LIKE :ownerPrefix`;
        binds.ownerPrefix = `${prefix}%`;
      }

      sql += ` ORDER BY p.PROS_UID DESC`;

      const result = await connection.execute(sql, binds, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      res.status(200).json({
        success: true,
        count: (result.rows || []).length,
        data: result.rows || []
      });
    } catch (err: any) {
      console.error('Portal Quick Quote getQuotes error:', err);
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to load saved quick quotes'
      });
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * POST /api/portal/quick-quote/quotes
   */
  async createQuote(req: Request, res: Response): Promise<void> {
    try {
      const { tag } = getPortalOwnerTag(req);
      const body = req.body || {};

      if (!body.PROS_FULL_NAME || !String(body.PROS_FULL_NAME).trim()) {
        res.status(400).json({ success: false, message: 'Prospect full name is required.' });
        return;
      }
      if (!body.PROS_PLAN) {
        res.status(400).json({ success: false, message: 'Individual Life plan is required.' });
        return;
      }
      if (!body.PROS_SUM_ASSURED || Number(body.PROS_SUM_ASSURED) <= 0) {
        res.status(400).json({ success: false, message: 'Sum Assured must be greater than zero.' });
        return;
      }

      const created = await quoteRepository.create(
        {
          PROS_FULL_NAME: String(body.PROS_FULL_NAME).trim(),
          PROS_DOB: body.PROS_DOB || null,
          PROS_AGE: body.PROS_AGE != null ? Number(body.PROS_AGE) : null,
          PROS_GENDER: body.PROS_GENDER || 'M',
          PROS_ANN_SALARY: body.PROS_ANN_SALARY != null ? Number(body.PROS_ANN_SALARY) : null,
          PROS_PLAN: String(body.PROS_PLAN),
          PROS_TERM: body.PROS_TERM != null ? Number(body.PROS_TERM) : null,
          PROS_SUM_ASSURED: Number(body.PROS_SUM_ASSURED),
          PROS_PREMIUM: body.PROS_PREMIUM != null ? Number(body.PROS_PREMIUM) : null,
          riders: Array.isArray(body.riders) ? body.riders : []
        },
        tag
      );

      res.status(201).json({
        success: true,
        message: `Individual Life Quick Quote #${created.PROS_UID} saved successfully.`,
        data: created
      });
    } catch (err: any) {
      console.error('Portal Quick Quote createQuote error:', err);
      res.status(400).json({
        success: false,
        message: err.message || 'Failed to save quick quote'
      });
    }
  },

  /**
   * DELETE /api/portal/quick-quote/quotes/:id
   */
  async deleteQuote(req: Request, res: Response): Promise<void> {
    try {
      const prosUid = parseInt(req.params.id, 10);
      if (isNaN(prosUid)) {
        res.status(400).json({ success: false, message: 'Invalid Quote ID' });
        return;
      }

      const existing = await quoteRepository.findByUid(prosUid);
      if (!existing) {
        res.status(404).json({ success: false, message: `Quick Quote #${prosUid} not found` });
        return;
      }

      const pu = req.portalUser;
      const { tag, prefix } = getPortalOwnerTag(req);
      const owner = String(existing.PROS_CREATED_BY || '');
      const isOwned = pu?.portalType === 'B2C' ? owner === tag : owner.startsWith(prefix);

      if (!isOwned) {
        res.status(403).json({ success: false, message: 'Access denied for this quote.' });
        return;
      }

      await quoteRepository.delete(prosUid);
      res.status(200).json({
        success: true,
        message: `Quick Quote #${prosUid} deleted.`
      });
    } catch (err: any) {
      console.error('Portal Quick Quote deleteQuote error:', err);
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to delete quick quote'
      });
    }
  }
};
