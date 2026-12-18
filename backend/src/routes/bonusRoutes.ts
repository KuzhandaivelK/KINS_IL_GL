import { Router } from 'express';
import { bonusController } from '../controllers/bonusController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();
router.use(authMiddleware);

router.get('/rates', bonusController.listRates);
router.post('/rates', bonusController.saveRates);
router.delete('/rates/:id', bonusController.deleteRate);
router.post('/simulate', bonusController.simulate);

export default router;
