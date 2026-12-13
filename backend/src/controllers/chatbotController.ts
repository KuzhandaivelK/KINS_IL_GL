import { Request, Response } from 'express';
import { chatbotRepository, ChatbotActor } from '../repositories/chatbotRepository';
import { chatbotService, getRoleQuickPrompts } from '../services/chatbotService';

function buildActorFromRequest(req: Request, portalType: 'CORE' | 'B2B' | 'B2C'): ChatbotActor {
  if (portalType === 'CORE') {
    const u = req.user;
    return {
      portalType: 'CORE',
      userId: u?.userId || 'admin',
      userName: u?.userName || u?.userId || 'Administrator',
      userRole: u?.userGroup || 'ADMIN'
    };
  }
  const p = (req as any).portalUser;
  if (portalType === 'B2B') {
    return {
      portalType: 'B2B',
      userId: p?.userId || 'B2B_USER',
      userName: p?.userName || p?.userId || 'Partner',
      userRole: p?.userGroup || 'AGENT',
      orgId: p?.orgId || null,
      orgName: p?.orgName || null,
      email: p?.email || null
    };
  }
  return {
    portalType: 'B2C',
    userId: p?.email || `CUST_${p?.custAuthId || 0}`,
    userName: p?.userName || 'Valued Customer',
    userRole: 'B2C_CUSTOMER',
    custAuthId: p?.custAuthId || null,
    email: p?.email || null
  };
}

function makeHandlers(portalType: 'CORE' | 'B2B' | 'B2C') {
  return {
    async sendMessage(req: Request, res: Response) {
      try {
        const actor = buildActorFromRequest(req, portalType);
        const message = String(req.body?.message || '').trim();
        if (!message) {
          return res.status(400).json({ success: false, message: 'Please enter a message.' });
        }
        const data = await chatbotService.processMessage(actor, message);
        return res.status(200).json({ success: true, data });
      } catch (err: any) {
        return res.status(400).json({ success: false, message: err?.message || 'Chatbot failed to process message' });
      }
    },

    async getHistory(req: Request, res: Response) {
      try {
        const actor = buildActorFromRequest(req, portalType);
        const messages = await chatbotRepository.getHistory(actor, 40);
        const suggestions = getRoleQuickPrompts(portalType, actor.userRole);
        const aiProvider = process.env.GEMINI_API_KEY?.trim() ? 'GEMINI_AI' : 'SMART_DB';
        return res.status(200).json({
          success: true,
          data: {
            portalType,
            userName: actor.userName,
            userRole: actor.userRole,
            aiProvider,
            suggestions,
            messages
          }
        });
      } catch (err: any) {
        return res.status(500).json({ success: false, message: err?.message || 'Failed to load chat history' });
      }
    },

    async clearHistory(req: Request, res: Response) {
      try {
        const actor = buildActorFromRequest(req, portalType);
        await chatbotRepository.clearSession(actor);
        return res.status(200).json({ success: true, message: 'Conversation cleared.' });
      } catch (err: any) {
        return res.status(500).json({ success: false, message: err?.message || 'Failed to clear chat history' });
      }
    }
  };
}

export const chatbotController = {
  core: makeHandlers('CORE'),
  b2b: makeHandlers('B2B'),
  b2c: makeHandlers('B2C')
};
