import { Router } from 'express';
import { chatbotController } from '../controllers/chatbotController';
import { authMiddleware } from '../middleware/authMiddleware';
import { requirePortalAuth } from '../middleware/portalAuthMiddleware';

const router = Router();

// 1. Life Core System AI Chatbot (Internal Staff / Roles)
router.get('/core/history', authMiddleware, chatbotController.core.getHistory);
router.post('/core/message', authMiddleware, chatbotController.core.sendMessage);
router.post('/core/clear', authMiddleware, chatbotController.core.clearHistory);

// 2. B2B Partner Portal AI Chatbot (Strictly Org / Agent Isolated)
router.get('/b2b/history', requirePortalAuth(['B2B']), chatbotController.b2b.getHistory);
router.post('/b2b/message', requirePortalAuth(['B2B']), chatbotController.b2b.sendMessage);
router.post('/b2b/clear', requirePortalAuth(['B2B']), chatbotController.b2b.clearHistory);

// 3. B2C Customer Portal AI Chatbot (Strictly Customer Isolated)
router.get('/b2c/history', requirePortalAuth(['B2C']), chatbotController.b2c.getHistory);
router.post('/b2c/message', requirePortalAuth(['B2C']), chatbotController.b2c.sendMessage);
router.post('/b2c/clear', requirePortalAuth(['B2C']), chatbotController.b2c.clearHistory);

export default router;
