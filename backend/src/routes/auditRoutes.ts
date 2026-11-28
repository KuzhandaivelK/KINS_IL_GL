import { Router } from 'express';
import { authMiddleware } from '../middleware/authMiddleware';
import { auditController } from '../controllers/auditController';

const router = Router();

router.use(authMiddleware);

router.get('/config', auditController.getConfig);
router.put('/config', auditController.updateConfig);
router.get('/reports', auditController.listReportAudits);
router.get('/system', auditController.listSystemAudits);

export default router;
