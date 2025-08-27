/**
 * Job Routes - Handle CSV upload and job management
 */

import { Router } from 'express';
import { catchAsync } from '../middleware/errorHandler';
import { JobController } from '../controllers/JobController';

const router = Router();
const jobController = new JobController();

// Job Management Routes
router.post('/', jobController.upload, catchAsync(jobController.createJob)); // Upload CSV → Create job & start
router.get('/', catchAsync(jobController.listJobs));             // List all jobs
router.get('/:id', catchAsync(jobController.getJob));            // Get job details
router.post('/:id/pause', catchAsync(jobController.pauseJob));    // Pause job
router.post('/:id/resume', catchAsync(jobController.resumeJob));  // Resume job
router.post('/:id/start', catchAsync(jobController.startJobProcessing));  // Manually start processing
router.delete('/:id', catchAsync(jobController.deleteJob));      // Delete job

// Job Data & Progress Routes
router.get('/:id/progress', catchAsync(jobController.getProgress));  // Get progress stats
router.get('/:id/logs', catchAsync(jobController.getLogs));          // Get processing logs
router.get('/:id/stats', catchAsync(jobController.getStats));        // Get accuracy metrics
router.get('/:id/export', catchAsync(jobController.exportResults));  // Export enriched CSV

export default router;