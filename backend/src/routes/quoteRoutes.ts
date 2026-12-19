import { Router } from 'express';
import { quoteController } from '../controllers/quoteController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

// Protect quote endpoints with authMiddleware
router.use(authMiddleware);

// Premium Calculation & Benefit Illustration endpoints (Endowment & VUL)
router.post('/calculate', quoteController.calculatePremium);
router.post('/benefit-illustration', quoteController.getBenefitIllustration);
router.post('/benefit-illustration/pdf', quoteController.downloadBenefitIllustrationPdf);
router.post('/vul-benefit-illustration', quoteController.getVulBenefitIllustration);
router.post('/vul-benefit-illustration/pdf', quoteController.downloadVulBenefitIllustrationPdf);

// Standard CRUD endpoints
router.get('/', quoteController.getQuotes);
router.get('/:id', quoteController.getQuoteById);
router.post('/', quoteController.createQuote);
router.put('/:id', quoteController.updateQuote);
router.delete('/:id', quoteController.deleteQuote);

export default router;
