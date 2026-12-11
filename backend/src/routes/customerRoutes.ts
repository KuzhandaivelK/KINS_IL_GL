import { Router } from 'express';
import multer from 'multer';
import { customerController } from '../controllers/customerController';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

const kycUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/bmp',
      'image/tiff',
      'application/pdf'
    ];
    if (allowed.includes(file.mimetype) || /\.(jpg|jpeg|png|webp|bmp|tiff|pdf)$/i.test(file.originalname)) {
      cb(null, true);
    } else {
      cb(new Error('Only Image (JPG, PNG, WEBP, BMP, TIFF) or PDF files are supported for KYC OCR scanning.'));
    }
  }
});

// Protect customer management endpoints with authMiddleware
router.use(authMiddleware);

router.get('/', (req, res, next) => customerController.listCustomers(req, res, next));
router.post('/ocr-scan', kycUpload.single('document'), (req, res) => customerController.scanKycDocument(req, res));
router.get('/:customerId/proposal-assured', (req, res, next) => customerController.getCustomerForProposal(req, res, next));
router.get('/:customerId', (req, res, next) => customerController.getCustomer(req, res, next));
router.post('/', (req, res, next) => customerController.createCustomer(req, res, next));
router.put('/:customerId', (req, res, next) => customerController.updateCustomer(req, res, next));
router.delete('/:customerId', (req, res, next) => customerController.deleteCustomer(req, res, next));

export default router;
