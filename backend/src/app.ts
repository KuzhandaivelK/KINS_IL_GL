import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import authRoutes from './routes/authRoutes';
import userRoutes from './routes/userRoutes';
import menuRoutes from './routes/menuRoutes';
import customerRoutes from './routes/customerRoutes';
import tariffRoutes from './routes/tariffRoutes';
import coverRoutes from './routes/coverRoutes';
import productRoutes from './routes/productRoutes';
import quoteRoutes from './routes/quoteRoutes';
import workflowRoutes from './routes/workflowRoutes';
import proposalRoutes from './routes/proposalRoutes';
import policyRoutes from './routes/policyRoutes';
import groupLifeRoutes from './routes/groupLifeRoutes';
import policyServicingRoutes from './routes/policyServicingRoutes';
import endorsementRoutes from './routes/endorsementRoutes';
import claimRoutes from './routes/claimRoutes';
import reinsuranceRoutes from './routes/reinsuranceRoutes';
import agencyRoutes from './routes/agencyRoutes';
import reportRoutes from './routes/reportRoutes';
import auditRoutes from './routes/auditRoutes';
import portalRoutes from './routes/portalRoutes';
import medicalTestPaymentRoutes from './routes/medicalTestPaymentRoutes';
import annuityRoutes from './routes/annuityRoutes';
import numberGenRoutes from './routes/numberGenRoutes';
import chatbotRoutes from './routes/chatbotRoutes';
import bonusRoutes from './routes/bonusRoutes';
import unitLinkedRoutes from './routes/unitLinkedRoutes';
import { systemAuditMiddleware } from './middleware/auditMiddleware';
import { errorHandler } from './middleware/errorHandler';
import { getSystemCurrency } from './config/currency';

const app = express();

// Security HTTP headers
app.use(helmet());

// CORS configuration for frontend
app.use(
  cors({
    origin: [env.FRONTEND_ORIGIN, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
  })
);

// Body parsers
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());

// Request logger (safe, no passwords or tokens logged)
app.use((req, _res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.path}`);
  next();
});

// Full System Audit Middleware (controlled by STBL_SYS_PARAM.AUDIT_LOG_ENABLED)
app.use(systemAuditMiddleware);

// Public System Currency endpoint driven live from STBL_SYS_PARAM (SYS_SUB_PARAM = 'BASE_CURRENCY')
app.get('/api/system-currency', async (_req, res) => {
  try {
    const currency = await getSystemCurrency(true);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, data: currency });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to resolve system currency' });
  }
});

// Mount API routes
app.use('/api', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/menus', menuRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/tariff', tariffRoutes);
app.use('/api/covers', coverRoutes);
app.use('/api/products', productRoutes);
app.use('/api/quotes', quoteRoutes);
app.use('/api/workflows', workflowRoutes);
app.use('/api/proposals', proposalRoutes);
app.use('/api/policies', policyRoutes);
app.use('/api/group-life', groupLifeRoutes);
app.use('/api/policy-servicing', policyServicingRoutes);
app.use('/api/endorsements', endorsementRoutes);
app.use('/api/claims', claimRoutes);
app.use('/api/reinsurance', reinsuranceRoutes);
app.use('/api/agency', agencyRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/portal', portalRoutes);
app.use('/api/medical-test-payment', medicalTestPaymentRoutes);
app.use('/api/annuity', annuityRoutes);
app.use('/api/number-generation', numberGenRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/bonus', bonusRoutes);
app.use('/api/unit-linked', unitLinkedRoutes);

// Centralized error handling
app.use(errorHandler);

export default app;
