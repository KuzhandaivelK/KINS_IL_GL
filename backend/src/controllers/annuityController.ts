import { Request, Response } from 'express';
import { annuityRepository } from '../repositories/annuityRepository';
import { getCachedCurrencyCode } from '../config/currency';

export const annuityController = {
  // =========================================================================
  // 1. PRODUCT CONFIGURATION
  // =========================================================================

  async getProducts(req: Request, res: Response) {
    try {
      const activeOnly = req.query.activeOnly === 'true';
      const data = await annuityRepository.getProducts(activeOnly);
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load annuity products' });
    }
  },

  async createProduct(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const data = await annuityRepository.saveProduct(req.body || {}, user);
      return res.status(201).json({
        success: true,
        message: `Annuity product '${data.PROD_NAME}' (${data.PROD_CODE}) created.`,
        data
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to create annuity product' });
    }
  },

  async updateProduct(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const { prodCode } = req.params;
      const data = await annuityRepository.saveProduct(req.body || {}, user, prodCode);
      return res.status(200).json({
        success: true,
        message: `Annuity product '${data.PROD_CODE}' updated.`,
        data
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to update annuity product' });
    }
  },

  async deleteProduct(req: Request, res: Response) {
    try {
      const { prodCode } = req.params;
      await annuityRepository.deleteProduct(prodCode);
      return res.status(200).json({ success: true, message: `Annuity product '${prodCode}' removed/deactivated.` });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to delete annuity product' });
    }
  },

  // =========================================================================
  // 2. ANNUITY QUOTE CALCULATOR (Core & Portal Shared)
  // =========================================================================

  async calculateQuote(req: Request, res: Response) {
    try {
      const data = await annuityRepository.calculateQuote(req.body || {});
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Annuity calculation failed' });
    }
  },

  // =========================================================================
  // 3. CORE ANNUITY TRANSACTIONS (Contracts, Payouts, Status)
  // =========================================================================

  async getContracts(req: Request, res: Response) {
    try {
      const { status, search } = req.query;
      const data = await annuityRepository.getContracts({
        status: status ? String(status) : undefined,
        search: search ? String(search) : undefined
      });
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load annuity contracts' });
    }
  },

  async createContract(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const result = await annuityRepository.createContract(
        { ...(req.body || {}), sourceChannel: 'CORE' },
        user
      );
      return res.status(201).json({
        success: true,
        message: `Annuity contract ${result.contract.CONTRACT_NO} issued (${getCachedCurrencyCode()} ${Number(result.contract.PURCHASE_PRICE).toLocaleString()}). GL Voucher: ${result.glVoucherNo}`,
        data: result
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to issue annuity contract' });
    }
  },

  async getContractPayouts(req: Request, res: Response) {
    try {
      const { contractNo } = req.params;
      const data = await annuityRepository.getContractPayouts(contractNo);
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load payout schedule' });
    }
  },

  async disbursePayout(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const payoutId = Number(req.params.payoutId);
      const result = await annuityRepository.disbursePayout(payoutId, req.body || {}, user);
      return res.status(200).json({
        success: true,
        message: `Payout ${result.payout.PAYOUT_NO} disbursed (${getCachedCurrencyCode()} ${Number(result.payout.NET_PAYOUT_AMT).toFixed(2)}). GL Voucher: ${result.glVoucherNo}`,
        data: result
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to disburse annuity payout' });
    }
  },

  async updateContractStatus(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const { contractNo } = req.params;
      const { status, remarks } = req.body || {};
      const data = await annuityRepository.updateContractStatus(contractNo, status, remarks || '', user);
      return res.status(200).json({
        success: true,
        message: `Annuity contract ${contractNo} status updated to ${data.CONTRACT_STATUS}.`,
        data
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to update contract status' });
    }
  },

  // =========================================================================
  // 4. ACTUARIAL VALUATION REPORTS
  // =========================================================================

  async getValuationRuns(_req: Request, res: Response) {
    try {
      const data = await annuityRepository.getValuationRuns();
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load valuation runs' });
    }
  },

  async runValuation(req: Request, res: Response) {
    try {
      const user = (req as any).user?.username || 'ADMIN';
      const result = await annuityRepository.runValuation(req.body || {}, user);
      return res.status(201).json({
        success: true,
        message: `Annuity Valuation ${result.run.VAL_RUN_NO} completed for ${result.run.TOTAL_CONTRACTS} active contract(s).`,
        data: result
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to execute annuity valuation' });
    }
  },

  async getValuationById(req: Request, res: Response) {
    try {
      const valRunId = Number(req.params.valRunId);
      const result = await annuityRepository.getValuationById(valRunId);
      return res.status(200).json({ success: true, data: result });
    } catch (err: any) {
      return res.status(404).json({ success: false, message: err.message || 'Valuation run not found' });
    }
  },

  // =========================================================================
  // 5. B2B & B2C PORTAL ANNUITY ENDPOINTS (Channel Isolated)
  // =========================================================================

  async portalGetProducts(_req: Request, res: Response) {
    try {
      const data = await annuityRepository.getProducts(true);
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load annuity plans' });
    }
  },

  async portalGetContracts(req: Request, res: Response) {
    try {
      const pu = req.portalUser;
      if (!pu) return res.status(401).json({ success: false, message: 'Portal session required.' });

      const filters =
        pu.portalType === 'B2C'
          ? { custAuthId: pu.custAuthId }
          : { orgId: pu.orgId };

      const data = await annuityRepository.getContracts(filters);
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load annuity contracts' });
    }
  },

  async portalCreateContract(req: Request, res: Response) {
    try {
      const pu = req.portalUser;
      if (!pu) return res.status(401).json({ success: false, message: 'Portal session required.' });

      const appUser = pu.portalType === 'B2C' ? `B2C_${pu.custAuthId}` : `B2B_${pu.orgId}_${pu.userId}`.slice(0, 45);
      const result = await annuityRepository.createContract(
        {
          ...(req.body || {}),
          sourceChannel: pu.portalType === 'B2C' ? 'B2C' : 'B2B',
          custAuthId: pu.portalType === 'B2C' ? pu.custAuthId : null,
          orgId: pu.portalType === 'B2B' ? pu.orgId : null
        },
        appUser
      );

      return res.status(201).json({
        success: true,
        message: `Annuity contract ${result.contract.CONTRACT_NO} issued successfully (${getCachedCurrencyCode()} ${Number(result.contract.PURCHASE_PRICE).toLocaleString()}).`,
        data: result
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to purchase annuity contract' });
    }
  },

  async portalGetContractPayouts(req: Request, res: Response) {
    try {
      const pu = req.portalUser;
      if (!pu) return res.status(401).json({ success: false, message: 'Portal session required.' });
      const { contractNo } = req.params;

      // Verify ownership
      const owned = await annuityRepository.getContracts(
        pu.portalType === 'B2C' ? { custAuthId: pu.custAuthId, search: contractNo } : { orgId: pu.orgId, search: contractNo }
      );
      if (!owned.some((c) => c.CONTRACT_NO === contractNo)) {
        return res.status(403).json({ success: false, message: 'Access denied for this annuity contract.' });
      }

      const data = await annuityRepository.getContractPayouts(contractNo);
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load annuity payout schedule' });
    }
  }
};
