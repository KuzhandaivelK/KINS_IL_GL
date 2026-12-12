import { Request, Response } from 'express';
import oracledb from 'oracledb';
import { getConnection, releaseConnection } from '../config/database';
import { productRepository } from '../repositories/productRepository';
import { quoteRepository } from '../repositories/quoteRepository';
import { quoteController } from './quoteController';
import { portalPhase2Repository } from '../repositories/portalPhase2Repository';
import { policyServicingRepository } from '../repositories/policyServicingRepository';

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
  },

  /**
   * GET /api/portal/b2b/premium-statement
   * Returns org-scoped Policy Premium Statement filterable by Customer, Policy No, Status, and As-Of Date.
   */
  async b2bGetPremiumStatement(req: Request, res: Response): Promise<void> {
    let connection: oracledb.Connection | null = null;
    try {
      const orgId = req.portalUser?.orgId;
      if (!orgId) {
        res.status(403).json({ success: false, message: 'Organization context missing.' });
        return;
      }

      const asOfDate = req.query.asOfDate ? String(req.query.asOfDate).slice(0, 10) : new Date().toISOString().slice(0, 10);
      const customerFilter = req.query.customer ? String(req.query.customer).trim() : '';
      const polNoFilter = req.query.polNo ? String(req.query.polNo).trim() : '';
      const statusFilter = req.query.status ? String(req.query.status).trim().toUpperCase() : 'ALL';

      connection = await getConnection();

      // 1. Ensure all active policies for this B2B organization (portal or core-system) have T_POLICY_PREMIUM_SCHEDULE populated
      const b2bPolicyScopeSql = `(
        p.ORG_ID = :orgId
        OR EXISTS (
          SELECT 1
            FROM T_POLICY_AGENCY_COMM pac
            INNER JOIN T_PORTAL_ORGANIZATION po ON po.ORG_ID = :orgId
           WHERE pac.POL_NO = p.POL_NO
             AND pac.IS_ACTIVE = 'Y'
             AND po.INTERMEDIARY_ID IS NOT NULL
             AND pac.AGENCY_ID = po.INTERMEDIARY_ID
        )
      )`;

      const missingRes = await connection.execute<{ POL_NO: string }>(
        `SELECT p.POL_NO
         FROM T_POLICY_INFO p
         WHERE ${b2bPolicyScopeSql}
           AND p.IS_ACTIVE = 'Y'
           AND NOT EXISTS (
             SELECT 1 FROM T_POLICY_PREMIUM_SCHEDULE s WHERE s.POL_NO = p.POL_NO AND s.IS_ACTIVE = 'Y'
           )`,
        { orgId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      for (const m of missingRes.rows || []) {
        try {
          await policyServicingRepository.getPolicyPremiumSchedule(m.POL_NO, 'SYSTEM');
        } catch {
          // ignore legacy policy schedule sync warnings
        }
      }

      // 2. Fetch distinct org policies & customers for dropdown selectors
      const polListRes = await connection.execute<any>(
        `SELECT
           p.POL_NO,
           NVL(a.PAS_NAME, p.POL_NO) AS INSURED_NAME,
           p.POL_PROD_CODE AS PROD_CODE,
           NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
           p.POL_STATUS,
           NVL(p.POL_SUM_ASSURED, 0) AS SUM_ASSURED
         FROM T_POLICY_INFO p
         LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
         LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
         WHERE ${b2bPolicyScopeSql}
           AND p.IS_ACTIVE = 'Y'
         ORDER BY INSURED_NAME ASC, p.POL_NO DESC`,
        { orgId },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const policies = polListRes.rows || [];
      const customerSet = new Set<string>();
      for (const p of policies) {
        if (p.INSURED_NAME) customerSet.add(String(p.INSURED_NAME));
      }
      const customers = Array.from(customerSet).sort((a, b) => a.localeCompare(b));

      // 3. Query org-scoped premium statement rows
      const binds: Record<string, any> = {
        orgId,
        asOfDate,
        statusFilter,
        polNoPattern: polNoFilter ? `%${polNoFilter.toUpperCase()}%` : '%',
        custPattern: customerFilter ? `%${customerFilter.toUpperCase()}%` : '%'
      };

      const stmtRes = await connection.execute<any>(
        `SELECT * FROM (
           SELECT
             s.SCHEDULE_ID,
             s.POL_NO,
             NVL((SELECT MAX(a.PAS_NAME) FROM T_POLICY_ASSURED a WHERE a.POL_NO = s.POL_NO), s.POL_NO) AS INSURED_NAME,
             p.POL_PROD_CODE AS PROD_CODE,
             NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
             NVL(p.POL_PAY_FREQ, 'ANNUAL') AS PAY_FREQ,
             p.POL_STATUS,
             s.INSTALLMENT_NO,
             s.TOTAL_INSTALLMENTS,
             s.DUE_TYPE,
             TO_CHAR(s.SCHEDULED_DATE, 'YYYY-MM-DD') AS SCHEDULED_DATE,
             TO_CHAR(s.PAID_DATE, 'YYYY-MM-DD') AS PAID_DATE,
             NVL(s.INSTALLMENT_AMOUNT, 0) AS INSTALLMENT_AMOUNT,
             CASE WHEN s.PAYMENT_STATUS = 'PAID' THEN NVL(s.PAID_AMOUNT, s.INSTALLMENT_AMOUNT) ELSE 0 END AS PAID_AMOUNT,
             CASE WHEN s.PAYMENT_STATUS = 'PAID' THEN 0 ELSE NVL(s.INSTALLMENT_AMOUNT, 0) END AS UNPAID_AMOUNT,
             CASE
               WHEN s.PAYMENT_STATUS = 'PAID' THEN 'PAID'
               WHEN TRUNC(s.SCHEDULED_DATE) < TO_DATE(:asOfDate, 'YYYY-MM-DD') THEN 'OVERDUE'
               ELSE 'UNPAID'
             END AS STATEMENT_STATUS,
             s.RECEIPT_NO,
             s.PAY_MODE,
             s.GL_VOUCHER_NO
           FROM T_POLICY_PREMIUM_SCHEDULE s
           INNER JOIN T_POLICY_INFO p ON p.POL_NO = s.POL_NO AND p.IS_ACTIVE = 'Y'
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
           WHERE ${b2bPolicyScopeSql}
             AND s.IS_ACTIVE = 'Y'
             AND UPPER(s.POL_NO) LIKE :polNoPattern
             AND (
               (s.PAYMENT_STATUS = 'PAID' AND TRUNC(NVL(s.PAID_DATE, s.SCHEDULED_DATE)) <= TO_DATE(:asOfDate, 'YYYY-MM-DD'))
               OR
               (s.PAYMENT_STATUS <> 'PAID' AND TRUNC(s.SCHEDULED_DATE) <= TO_DATE(:asOfDate, 'YYYY-MM-DD'))
             )
         ) t
         WHERE UPPER(t.INSURED_NAME) LIKE :custPattern
           AND (:statusFilter = 'ALL' OR t.STATEMENT_STATUS = :statusFilter)
         ORDER BY t.INSURED_NAME ASC, t.POL_NO DESC, t.INSTALLMENT_NO ASC`,
        binds,
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const rows = stmtRes.rows || [];
      const summary = rows.reduce(
        (acc: any, r: any) => {
          acc.totalInstallments += 1;
          acc.totalBilled += Number(r.INSTALLMENT_AMOUNT || 0);
          acc.totalPaid += Number(r.PAID_AMOUNT || 0);
          acc.totalOutstanding += Number(r.UNPAID_AMOUNT || 0);
          if (r.STATEMENT_STATUS === 'PAID') acc.paidCount += 1;
          else if (r.STATEMENT_STATUS === 'OVERDUE') acc.overdueCount += 1;
          else acc.unpaidCount += 1;
          return acc;
        },
        {
          totalInstallments: 0,
          paidCount: 0,
          unpaidCount: 0,
          overdueCount: 0,
          totalBilled: 0,
          totalPaid: 0,
          totalOutstanding: 0
        }
      );

      summary.totalBilled = Math.round(summary.totalBilled * 100) / 100;
      summary.totalPaid = Math.round(summary.totalPaid * 100) / 100;
      summary.totalOutstanding = Math.round(summary.totalOutstanding * 100) / 100;

      res.status(200).json({
        success: true,
        data: {
          asOfDate,
          customers,
          policies,
          summary,
          rows
        }
      });
    } catch (err: any) {
      console.error('B2B Premium Statement error:', err);
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to load B2B Policy Premium Statement'
      });
    } finally {
      if (connection) await releaseConnection(connection);
    }
  },

  /**
   * GET /api/portal/b2c/premium-statement
   * Returns customer-isolated Policy Premium Statement for the authenticated B2C customer.
   */
  async b2cGetPremiumStatement(req: Request, res: Response): Promise<void> {
    let connection: oracledb.Connection | null = null;
    try {
      const custAuthId = req.portalUser?.custAuthId;
      const normEmail = String(req.portalUser?.email || '').trim().toLowerCase();
      if (!custAuthId) {
        res.status(403).json({ success: false, message: 'Customer context missing.' });
        return;
      }

      const asOfDate = req.query.asOfDate ? String(req.query.asOfDate).slice(0, 10) : new Date().toISOString().slice(0, 10);
      const polNoFilter = req.query.polNo ? String(req.query.polNo).trim() : '';
      const statusFilter = req.query.status ? String(req.query.status).trim().toUpperCase() : 'ALL';

      connection = await getConnection();

      // 1. Fetch strictly customer-isolated policies
      const polListRes = await connection.execute<any>(
        `SELECT
           p.POL_NO,
           NVL(a.PAS_NAME, p.POL_NO) AS INSURED_NAME,
           p.POL_PROD_CODE AS PROD_CODE,
           NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
           p.POL_STATUS,
           NVL(p.POL_SUM_ASSURED, 0) AS SUM_ASSURED
         FROM T_POLICY_INFO p
         LEFT JOIN T_POLICY_ASSURED a ON a.POL_NO = p.POL_NO
         LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
         WHERE p.IS_ACTIVE = 'Y'
           AND (
             p.CUST_AUTH_ID = :custAuthId
             OR (a.PAS_EMAIL IS NOT NULL AND LOWER(TRIM(a.PAS_EMAIL)) = :normEmail)
           )
         ORDER BY p.POL_ID DESC`,
        { custAuthId, normEmail },
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );
      const policies = polListRes.rows || [];

      if (policies.length === 0) {
        res.status(200).json({
          success: true,
          data: {
            asOfDate,
            customers: [],
            policies: [],
            summary: {
              totalInstallments: 0,
              paidCount: 0,
              unpaidCount: 0,
              overdueCount: 0,
              totalBilled: 0,
              totalPaid: 0,
              totalOutstanding: 0
            },
            rows: []
          }
        });
        return;
      }

      // 2. Ensure each policy has T_POLICY_PREMIUM_SCHEDULE populated
      for (const p of policies) {
        try {
          const chk = await connection.execute<{ CNT: number }>(
            `SELECT COUNT(1) AS CNT FROM T_POLICY_PREMIUM_SCHEDULE WHERE POL_NO = :polNo AND IS_ACTIVE = 'Y'`,
            { polNo: p.POL_NO },
            { outFormat: oracledb.OUT_FORMAT_OBJECT }
          );
          if (Number(chk.rows?.[0]?.CNT || 0) === 0) {
            await policyServicingRepository.getPolicyPremiumSchedule(p.POL_NO, 'SYSTEM');
          }
        } catch {
          // ignore legacy schedule sync warnings
        }
      }

      const polNos = policies.map((p: any) => String(p.POL_NO));
      const inBinds: Record<string, any> = {
        asOfDate,
        statusFilter,
        polNoPattern: polNoFilter ? `%${polNoFilter.toUpperCase()}%` : '%'
      };
      const placeholders = polNos.map((pn: string, idx: number) => {
        inBinds[`p${idx}`] = pn;
        return `:p${idx}`;
      });

      const stmtRes = await connection.execute<any>(
        `SELECT * FROM (
           SELECT
             s.SCHEDULE_ID,
             s.POL_NO,
             NVL((SELECT MAX(a.PAS_NAME) FROM T_POLICY_ASSURED a WHERE a.POL_NO = s.POL_NO), s.POL_NO) AS INSURED_NAME,
             p.POL_PROD_CODE AS PROD_CODE,
             NVL(pr.PROD_NAME, p.POL_PROD_CODE) AS PROD_NAME,
             NVL(p.POL_PAY_FREQ, 'ANNUAL') AS PAY_FREQ,
             p.POL_STATUS,
             s.INSTALLMENT_NO,
             s.TOTAL_INSTALLMENTS,
             s.DUE_TYPE,
             TO_CHAR(s.SCHEDULED_DATE, 'YYYY-MM-DD') AS SCHEDULED_DATE,
             TO_CHAR(s.PAID_DATE, 'YYYY-MM-DD') AS PAID_DATE,
             NVL(s.INSTALLMENT_AMOUNT, 0) AS INSTALLMENT_AMOUNT,
             CASE WHEN s.PAYMENT_STATUS = 'PAID' THEN NVL(s.PAID_AMOUNT, s.INSTALLMENT_AMOUNT) ELSE 0 END AS PAID_AMOUNT,
             CASE WHEN s.PAYMENT_STATUS = 'PAID' THEN 0 ELSE NVL(s.INSTALLMENT_AMOUNT, 0) END AS UNPAID_AMOUNT,
             CASE
               WHEN s.PAYMENT_STATUS = 'PAID' THEN 'PAID'
               WHEN TRUNC(s.SCHEDULED_DATE) < TO_DATE(:asOfDate, 'YYYY-MM-DD') THEN 'OVERDUE'
               ELSE 'UNPAID'
             END AS STATEMENT_STATUS,
             s.RECEIPT_NO,
             s.PAY_MODE,
             s.GL_VOUCHER_NO
           FROM T_POLICY_PREMIUM_SCHEDULE s
           INNER JOIN T_POLICY_INFO p ON p.POL_NO = s.POL_NO AND p.IS_ACTIVE = 'Y'
           LEFT JOIN MTBL_PRODUCT pr ON pr.PROD_CODE = p.POL_PROD_CODE
           WHERE s.POL_NO IN (${placeholders.join(',')})
             AND s.IS_ACTIVE = 'Y'
             AND UPPER(s.POL_NO) LIKE :polNoPattern
             AND (
               (s.PAYMENT_STATUS = 'PAID' AND TRUNC(NVL(s.PAID_DATE, s.SCHEDULED_DATE)) <= TO_DATE(:asOfDate, 'YYYY-MM-DD'))
               OR
               (s.PAYMENT_STATUS <> 'PAID' AND TRUNC(s.SCHEDULED_DATE) <= TO_DATE(:asOfDate, 'YYYY-MM-DD'))
             )
         ) t
         WHERE (:statusFilter = 'ALL' OR t.STATEMENT_STATUS = :statusFilter)
         ORDER BY t.POL_NO DESC, t.INSTALLMENT_NO ASC`,
        inBinds,
        { outFormat: oracledb.OUT_FORMAT_OBJECT }
      );

      const rows = stmtRes.rows || [];
      const summary = rows.reduce(
        (acc: any, r: any) => {
          acc.totalInstallments += 1;
          acc.totalBilled += Number(r.INSTALLMENT_AMOUNT || 0);
          acc.totalPaid += Number(r.PAID_AMOUNT || 0);
          acc.totalOutstanding += Number(r.UNPAID_AMOUNT || 0);
          if (r.STATEMENT_STATUS === 'PAID') acc.paidCount += 1;
          else if (r.STATEMENT_STATUS === 'OVERDUE') acc.overdueCount += 1;
          else acc.unpaidCount += 1;
          return acc;
        },
        {
          totalInstallments: 0,
          paidCount: 0,
          unpaidCount: 0,
          overdueCount: 0,
          totalBilled: 0,
          totalPaid: 0,
          totalOutstanding: 0
        }
      );

      summary.totalBilled = Math.round(summary.totalBilled * 100) / 100;
      summary.totalPaid = Math.round(summary.totalPaid * 100) / 100;
      summary.totalOutstanding = Math.round(summary.totalOutstanding * 100) / 100;

      const customerNames = Array.from(new Set(policies.map((p: any) => String(p.INSURED_NAME || '')).filter(Boolean)));

      res.status(200).json({
        success: true,
        data: {
          asOfDate,
          customers: customerNames,
          policies,
          summary,
          rows
        }
      });
    } catch (err: any) {
      console.error('B2C Premium Statement error:', err);
      res.status(500).json({
        success: false,
        message: err.message || 'Failed to load Policy Premium Statement'
      });
    } finally {
      if (connection) await releaseConnection(connection);
    }
  }
};
