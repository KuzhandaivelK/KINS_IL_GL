import { Router } from 'express';
import { numberGenController } from '../controllers/numberGenController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();
router.use(authMiddleware);

router.get('/', numberGenController.listSetups);
router.get('/preview/:entityCode', numberGenController.previewNext);
router.post('/', numberGenController.createSetup);
router.put('/:entityCode', numberGenController.updateSetup);
router.delete('/:entityCode', numberGenController.deleteSetup);

export default router;
