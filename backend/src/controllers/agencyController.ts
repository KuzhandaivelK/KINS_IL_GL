import { Request, Response } from 'express';
import { getCachedCurrencyCode } from '../config/currency';
import { agencyRepository } from '../repositories/agencyRepository';

export const agencyController = {
  async listAgencies(req: Request, res: Response) {
    try {
      const { channelType, status, search } = req.query;
      const data = await agencyRepository.findAllAgencies({
        channelType: channelType ? String(channelType) : undefined,
        status: status ? String(status) : undefined,
        search: search ? String(search) : undefined
      });
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load agencies' });
    }
  },

  async createAgency(req: Request, res: Response) {
    try {
      const user = req.user?.userId || 'ADMIN';
      if (!req.body.AGENCY_CODE || !req.body.AGENCY_NAME) {
        return res.status(400).json({ success: false, message: 'Agency Code and Agency Name are required.' });
      }
      const created = await agencyRepository.createAgency(req.body, user);
      return res.status(201).json({
        success: true,
        message: `${created.CHANNEL_TYPE} entity ${created.AGENCY_CODE} created successfully.`,
        data: created
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to create agency entity' });
    }
  },

  async updateAgency(req: Request, res: Response) {
    try {
      const user = req.user?.userId || 'ADMIN';
      const agencyId = Number(req.params.id);
      const updated = await agencyRepository.updateAgency(agencyId, req.body, user);
      return res.status(200).json({
        success: true,
        message: `Entity ${updated.AGENCY_CODE} updated successfully.`,
        data: updated
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to update agency entity' });
    }
  },

  async deleteAgency(req: Request, res: Response) {
    try {
      const user = req.user?.userId || 'ADMIN';
      const agencyId = Number(req.params.id);
      await agencyRepository.deleteAgency(agencyId, user);
      return res.status(200).json({ success: true, message: 'Distribution entity deactivated successfully.' });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to deactivate entity' });
    }
  },

  // Rate Rules
  async listRates(_req: Request, res: Response) {
    try {
      const data = await agencyRepository.findAllRates();
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load commission rates' });
    }
  },

  async saveRate(req: Request, res: Response) {
    try {
      const user = req.user?.userId || 'ADMIN';
      const data = await agencyRepository.saveRate(req.body, user);
      return res.status(200).json({ success: true, message: 'Commission rate rule saved.', data });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to save rate rule' });
    }
  },

  async deleteRate(req: Request, res: Response) {
    try {
      const user = req.user?.userId || 'ADMIN';
      await agencyRepository.deleteRate(Number(req.params.rateId), user);
      return res.status(200).json({ success: true, message: 'Commission rate rule removed.' });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to remove rate rule' });
    }
  },

  // Preview via PKG_AGENCY_COMMISSION
  async previewCommission(req: Request, res: Response) {
    try {
      const { agencyId, prodCode, basePremium, premType } = req.body;
      if (!agencyId) {
        return res.status(400).json({ success: false, message: 'Please select an Agent / Broker / Partner.' });
      }
      const data = await agencyRepository.previewHierarchyCommission({
        agencyId: Number(agencyId),
        prodCode: String(prodCode || 'ALL'),
        basePremium: Number(basePremium || 0),
        premType: String(premType || 'FY')
      });
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Commission calculation failed' });
    }
  },

  // Proposal Commission (Step 9)
  async getProposalCommission(req: Request, res: Response) {
    try {
      const data = await agencyRepository.getProposalCommission(req.params.propNo);
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load proposal commission' });
    }
  },

  async saveProposalCommission(req: Request, res: Response) {
    try {
      const user = req.user?.userId || 'ADMIN';
      const { agencyId, prodCode, basePremium, premType, remarks, customRates } = req.body;
      if (!agencyId) {
        return res.status(400).json({ success: false, message: 'Please select an Agent / Broker / Partner.' });
      }
      const data = await agencyRepository.saveProposalCommission(
        {
          propNo: req.params.propNo,
          agencyId: Number(agencyId),
          prodCode: String(prodCode || 'ALL'),
          basePremium: Number(basePremium || 0),
          premType: String(premType || 'FY'),
          remarks,
          customRates
        },
        user
      );
      return res.status(200).json({
        success: true,
        message: `Commission saved for Proposal ${req.params.propNo} (Total: ${getCachedCurrencyCode()} ${Number(data.header.TOTAL_COMM_AMOUNT || 0).toLocaleString()}).`,
        data
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to save proposal commission' });
    }
  },

  // Policy Commission (Step 9)
  async getPolicyCommissions(req: Request, res: Response) {
    try {
      const data = await agencyRepository.getPolicyCommissions(req.params.polNo);
      return res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message || 'Failed to load policy commissions' });
    }
  },

  async savePolicyCommission(req: Request, res: Response) {
    try {
      const user = req.user?.userId || 'ADMIN';
      const { agencyId, premType, basePremium, remarks, customRates } = req.body;
      if (!agencyId) {
        return res.status(400).json({ success: false, message: 'Please select an Agent / Broker / Partner.' });
      }
      const result = await agencyRepository.savePolicyCommission(
        {
          polNo: req.params.polNo,
          agencyId: Number(agencyId),
          premType: String(premType || 'FY'),
          basePremium: basePremium !== undefined ? Number(basePremium) : undefined,
          remarks,
          customRates
        },
        user
      );
      return res.status(201).json({
        success: true,
        message: `Policy Commission ${result.commNo} saved successfully (Total: ${getCachedCurrencyCode()} ${result.totalCommAmount.toLocaleString()}).`,
        data: result
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to save policy commission' });
    }
  },

  async updatePolicyCommissionStatus(req: Request, res: Response) {
    try {
      const user = req.user?.userId || 'ADMIN';
      const status = String(req.body.status || 'APPROVED').toUpperCase() as 'APPROVED' | 'PAID';
      const data = await agencyRepository.updatePolicyCommissionStatus(req.params.commNo, status, user, req.body.remarks);
      return res.status(200).json({
        success: true,
        message: `Commission ${req.params.commNo} marked as ${status}.`,
        data
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Failed to update commission status' });
    }
  }
};
