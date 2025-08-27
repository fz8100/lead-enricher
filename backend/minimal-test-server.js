/**
 * Minimal test server for integration testing
 */

const express = require('express');
const cors = require('cors');
const multer = require('multer');

const app = express();
const PORT = 3008;

// CORS configuration for frontend
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000', 'http://localhost:3002'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

app.use(express.json());

// Multer configuration for file uploads
const upload = multer({ 
  dest: 'temp/', 
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    environment: 'development',
    uptime: process.uptime()
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'Healthcare Lead Enricher API - Integration Test Mode',
    version: '1.0.0',
    status: 'operational',
    endpoints: {
      health: '/health',
      jobs: '/api/jobs (mock)',
      config: '/api/config (mock)'
    }
  });
});

// Mock job endpoints for testing
app.get('/api/jobs', (req, res) => {
  res.json({
    jobs: [],
    total: 0,
    message: 'Mock job endpoint - integration test mode'
  });
});

app.post('/api/jobs', upload.single('csvFile'), (req, res) => {
  console.log('Received job creation request');
  console.log('File:', req.file ? {
    originalname: req.file.originalname,
    size: req.file.size,
    mimetype: req.file.mimetype,
    filename: req.file.filename
  } : 'No file uploaded');
  console.log('Body:', req.body);
  
  if (!req.file) {
    return res.status(400).json({
      error: 'CSV file is required',
      message: 'Please upload a CSV file to create a job'
    });
  }

  // Simulate CSV processing
  const jobId = 'test-job-' + Date.now();
  const estimatedRows = Math.floor(req.file.size / 100); // Rough estimate
  
  res.json({
    id: jobId,
    status: 'created',
    message: 'CSV upload successful - Job created',
    timestamp: new Date().toISOString(),
    fileInfo: {
      originalName: req.file.originalname,
      size: req.file.size,
      estimatedRows: estimatedRows
    },
    estimatedCompletionTime: '10-15 minutes'
  });
});

// Job status tracking
const jobStatuses = {};

// Get specific job details
app.get('/api/jobs/:jobId', (req, res) => {
  const { jobId } = req.params;
  console.log(`Requested job details for: ${jobId}`);
  
  // Simulate job progress
  const job = jobStatuses[jobId] || {
    id: jobId,
    status: 'IN_PROGRESS',
    progress: Math.floor(Math.random() * 100),
    totalRows: 150,
    processedRows: Math.floor(Math.random() * 150),
    enrichedRows: Math.floor(Math.random() * 100),
    createdAt: new Date().toISOString(),
    estimatedCompletion: '5 minutes remaining'
  };

  jobStatuses[jobId] = job;
  res.json(job);
});

// Job progress endpoint
app.get('/api/jobs/:jobId/progress', (req, res) => {
  const { jobId } = req.params;
  console.log(`Progress requested for job: ${jobId}`);
  
  const progress = {
    jobId,
    progress: Math.min(100, (Date.now() % 100000) / 1000),
    status: 'IN_PROGRESS',
    message: 'Processing healthcare leads...',
    totalRows: 150,
    processedRows: Math.floor(Math.random() * 150),
    enrichedRows: Math.floor(Math.random() * 100),
    timestamp: new Date().toISOString()
  };
  
  res.json(progress);
});

// Job pause/resume endpoints
app.post('/api/jobs/:jobId/pause', (req, res) => {
  const { jobId } = req.params;
  console.log(`Pause requested for job: ${jobId}`);
  
  if (jobStatuses[jobId]) {
    jobStatuses[jobId].status = 'PAUSED';
  }
  
  res.json({
    jobId,
    status: 'PAUSED',
    message: 'Job paused successfully',
    timestamp: new Date().toISOString()
  });
});

app.post('/api/jobs/:jobId/resume', (req, res) => {
  const { jobId } = req.params;
  console.log(`Resume requested for job: ${jobId}`);
  
  if (jobStatuses[jobId]) {
    jobStatuses[jobId].status = 'IN_PROGRESS';
  }
  
  res.json({
    jobId,
    status: 'IN_PROGRESS',
    message: 'Job resumed successfully',
    timestamp: new Date().toISOString()
  });
});

// Mock config endpoints
app.get('/api/config', (req, res) => {
  res.json({
    environment: 'development',
    features: {
      csvUpload: true,
      realTimeUpdates: false,
      dataExport: true
    },
    limits: {
      maxFileSize: '50MB',
      maxRowsPerJob: 10000,
      concurrentJobs: 3
    },
    message: 'Mock config endpoint'
  });
});

// 404 handler
app.use('*', (req, res) => {
  console.log(`404 - Route not found: ${req.method} ${req.originalUrl}`);
  res.status(404).json({
    error: 'Route not found',
    method: req.method,
    path: req.originalUrl,
    timestamp: new Date().toISOString()
  });
});

// Start server
const server = app.listen(PORT, () => {
  console.log(`Healthcare Lead Enricher API (Integration Test) started on port ${PORT}`);
  console.log(`Environment: development`);
  console.log(`Process ID: ${process.pid}`);
  console.log(`Available endpoints:`);
  console.log(`  - GET  /health`);
  console.log(`  - GET  /api/jobs`);
  console.log(`  - POST /api/jobs`);
  console.log(`  - GET  /api/config`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

module.exports = app;