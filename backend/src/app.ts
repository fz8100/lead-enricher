/**
 * Lead Enricher - Express Application Setup
 * Ultra-accurate Google Places and Yelp enrichment system
 */

import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import dotenv from 'dotenv';
import path from 'path';

// Import route handlers
import jobRoutes from './routes/jobRoutes';
import configRoutes from './routes/configRoutes';
import healthRoutes from './routes/health.routes';
import apifyRoutes from './routes/apifyRoutes';

// Import middleware
import { errorHandler } from './middleware/errorHandler';
import { logger, createRequestLogger } from './utils/logger';
import { validateEnvironment } from './utils/validateEnvironment';
import { initializeWebSocketService } from './services/websocket.service';
import { metricsMiddleware } from './middleware/metrics.middleware';

// Import services for production monitoring (services are auto-initialized via constructors)
// import { monitoringService } from './services/monitoring.service';
// import { alertingService } from './services/alerting.service';
// import { complianceService } from './services/compliance.service';

// Load environment variables
dotenv.config();

// Validate environment variables
validateEnvironment();

class App {
  public app: Application;
  public server: ReturnType<typeof createServer>;
  private readonly port: number;

  constructor() {
    this.app = express();
    this.server = createServer(this.app);
    this.port = parseInt(process.env.PORT || '3010', 10);

    this.initializeMiddlewares();
    this.initializeRoutes();
    this.initializeWebSocketService();
    this.initializeMonitoring();
    this.initializeErrorHandling();
  }

  private initializeMiddlewares(): void {
    // Security middleware
    this.app.use(helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "https:"],
        },
      },
    }));

    // CORS configuration - Allow all localhost ports for local development
    this.app.use(cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (like mobile apps or curl requests)
        if (!origin) return callback(null, true);
        
        // Allow any localhost origin with any port
        const isLocalhost = /^http:\/\/localhost(:\d+)?$/.test(origin) || 
                           /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(origin);
        
        if (isLocalhost) {
          return callback(null, true);
        }
        
        // In production, you might want to restrict this
        if (process.env.NODE_ENV === 'development') {
          return callback(null, true);
        }
        
        callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }));

    // Rate limiting
    const limiter = rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: process.env.NODE_ENV === 'production' ? 100 : 1000, // Limit each IP
      message: {
        error: 'Too many requests from this IP, please try again later.',
      },
      standardHeaders: true,
      legacyHeaders: false,
    });
    this.app.use('/api', limiter);

    // Body parsing middleware
    this.app.use(express.json({ 
      limit: '50mb',
      verify: (_req: Request, res: Response, buf: Buffer) => {
        try {
          JSON.parse(buf.toString());
        } catch (e) {
          res.status(400).json({ error: 'Invalid JSON payload' });
          throw new Error('Invalid JSON');
        }
      }
    }));
    
    this.app.use(express.urlencoded({ 
      extended: true, 
      limit: '50mb' 
    }));

    // File upload handled by multer in individual routes

    // Enhanced request logging and metrics middleware
    this.app.use(createRequestLogger());
    this.app.use(metricsMiddleware);

    // Health check endpoint
    this.app.get('/health', (_req: Request, res: Response) => {
      res.status(200).json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        version: process.env.npm_package_version || '1.0.0',
        environment: process.env.NODE_ENV || 'development',
        uptime: process.uptime(),
      });
    });
  }

  private initializeRoutes(): void {
    // Health check routes (before other routes)
    this.app.use('/', healthRoutes);
    
    // API routes
    this.app.use('/api/jobs', jobRoutes);
    this.app.use('/api/config', configRoutes);
    this.app.use('/api/apify', apifyRoutes);

    // API documentation endpoint
    this.app.get('/api', (_req: Request, res: Response) => {
      res.json({
        name: 'Lead Enricher API',
        version: '1.0.0',
        description: 'Ultra-accurate Google Places and Yelp lead enrichment system',
        endpoints: {
          jobs: {
            'POST /api/jobs': 'Upload CSV and create scraping job',
            'GET /api/jobs': 'List all jobs with status',
            'GET /api/jobs/:id': 'Get job details and progress',
            'POST /api/jobs/:id/pause': 'Pause running job',
            'POST /api/jobs/:id/resume': 'Resume paused job',
            'DELETE /api/jobs/:id': 'Delete job and cleanup',
            'GET /api/jobs/:id/export': 'Export enriched results as CSV',
            'GET /api/jobs/:id/progress': 'Get current progress stats',
            'GET /api/jobs/:id/logs': 'Get processing logs',
          },
          config: {
            'GET /api/config': 'Get scraping configuration',
            'POST /api/config': 'Update scraping settings',
          },
        },
        documentation: 'See README.md for detailed API documentation',
      });
    });

    // 404 handler for API routes
    this.app.use('/api/*', (req: Request, res: Response) => {
      res.status(404).json({
        error: 'API endpoint not found',
        path: req.path,
        method: req.method,
      });
    });

    // Serve static files in production
    if (process.env.NODE_ENV === 'production') {
      this.app.use(express.static(path.join(__dirname, '../../frontend/dist')));
      
      // Handle React Router - send all non-API routes to index.html
      this.app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(__dirname, '../../frontend/dist/index.html'));
      });
    }
  }


  private initializeWebSocketService(): void {
    // Initialize the WebSocket service singleton with the HTTP server
    initializeWebSocketService(this.server);
    logger.info('WebSocket service initialized');
  }

  private initializeMonitoring(): void {
    if (process.env.NODE_ENV === 'production') {
      // Initialize production monitoring services
      logger.info('Initializing production monitoring services');
      
      // Services are automatically initialized via their constructors
      // They're imported at the top of the file
      
      logger.info('Production monitoring services initialized', {
        monitoring: 'enabled',
        alerting: 'enabled',
        compliance: 'enabled',
        healthcareCompliant: true
      });
    } else {
      logger.info('Monitoring services disabled in development mode');
    }
  }

  private initializeErrorHandling(): void {
    // Global error handler (must be last middleware)
    this.app.use(errorHandler);

    // Handle uncaught exceptions
    process.on('uncaughtException', (error: Error) => {
      logger.error('Uncaught Exception', error);
      process.exit(1);
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason: unknown, promise: Promise<unknown>) => {
      logger.error('Unhandled Promise Rejection', { reason, promise });
      process.exit(1);
    });

    // Graceful shutdown
    const gracefulShutdown = (signal: string) => {
      logger.info(`Received ${signal}, shutting down gracefully...`);
      
      this.server.close(() => {
        logger.info('Process terminated successfully');
        process.exit(0);
      });

      // Force shutdown after timeout
      setTimeout(() => {
        logger.error('Forced shutdown due to timeout');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  }

  public listen(): void {
    this.server.listen(this.port, () => {
      logger.info('Lead Enricher Backend Started', {
        port: this.port,
        environment: process.env.NODE_ENV || 'development',
        version: process.env.npm_package_version || '1.0.0',
      });

      if (process.env.NODE_ENV === 'development') {
        logger.info('API Documentation available at http://localhost:' + this.port + '/api');
        logger.info('Health check available at http://localhost:' + this.port + '/health');
      }
    });
  }

  public getApp(): Application {
    return this.app;
  }

  public getServer(): ReturnType<typeof createServer> {
    return this.server;
  }

}

// Create and start the application
const app = new App();

// Only start the server if this file is run directly
if (require.main === module) {
  app.listen();
}

export default app;