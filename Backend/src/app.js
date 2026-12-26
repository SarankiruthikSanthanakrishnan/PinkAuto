import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import authRoutes from './routes/auth.routes.js';
import driverRoutes from './routes/driver.routes.js';
import rideRoutes from './routes/ride.routes.js';
import adminRoutes from './routes/admin.routes.js';
import fileRoutes from './routes/file.routes.js';
import sosRoutes from './routes/sos.routes.js';
import pricingRoutes from './routes/pricing.routes.js';
import eventsRoutes from './routes/events.routes.js';
import invoiceRoutes from './routes/invoice.routes.js';
import feedbackRoutes from './routes/feedback.routes.js';
import zoneRoutes from './routes/zone.routes.js';
import { notFoundHandler, errorHandler } from './middleware/error.middleware.js';

const app = express();

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || env.corsOrigins.includes(origin) || env.corsOrigins.includes('*')) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());

// Health check
app.get('/api/v1/health', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'PinkPath Backend API',
    environment: env.nodeEnv,
    faceAuthProvider: env.faceAuth.provider,
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/drivers', driverRoutes);
app.use('/api/v1/rides', rideRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/files', fileRoutes);
app.use('/api/v1/sos', sosRoutes);
app.use('/api/v1/pricing', pricingRoutes);
app.use('/api/v1/events', eventsRoutes);
app.use('/api/v1/invoices', invoiceRoutes);
app.use('/api/v1/feedback', feedbackRoutes);
app.use('/api/v1/zones', zoneRoutes);

// 404 & global error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
