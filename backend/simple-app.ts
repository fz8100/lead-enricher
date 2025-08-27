/**
 * Simplified Healthcare Lead Enricher API
 * For final testing and validation purposes
 */

import express from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import morgan from 'morgan';
import { validateEnvironment } from './src/utils/validateEnvironment';
import { logger } from './src/utils/logger';
import { errorHandler } from './src/middleware/errorHandler';

// Routes
import jobRoutes from './src/routes/jobRoutes';
import configRoutes from './src/routes/configRoutes';

// Initialize environment
validateEnvironment();

const app = express();
const PORT = process.env.PORT || 3007;

// Basic middleware
app.use(helmet({
  contentSecurityPolicy: false,
}));
app.use(compression());
app.use(morgan('combined', {
  stream: { write: (message) => logger.info(message.trim()) }
}));
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    uptime: process.uptime()
  });
});

// API routes
app.use('/api/jobs', jobRoutes);
app.use('/api/config', configRoutes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'Healthcare Lead Enricher API',
    version: '1.0.0',
    status: 'operational',
    endpoints: {
      health: '/health',
      jobs: '/api/jobs',
      config: '/api/config'
    }
  });
});

// Error handling
app.use(errorHandler);

// 404 handler
app.use('*', (req, res) => {
  logger.warn(`404 - Route not found: ${req.method} ${req.originalUrl}`);
  res.status(404).json({
    error: 'Route not found',
    method: req.method,
    path: req.originalUrl,
    timestamp: new Date().toISOString()
  });
});

// Start server
const server = app.listen(PORT, () => {
  logger.info(`Healthcare Lead Enricher API started successfully`, {
    port: PORT,
    environment: process.env.NODE_ENV || 'development',
    pid: process.pid,
    nodeVersion: process.version,
    endpoints: ['/health', '/api/jobs', '/api/config']
  });
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

export default app;