/**
 * Apify Routes - Handle Apify actor integration endpoints
 */

import { Router, Request, Response } from 'express';
import { catchAsync } from '../middleware/errorHandler';
import { ApifyService } from '../services/apify.service';
import { logger } from '../utils/logger';

const router = Router();
const apifyService = new ApifyService();

/**
 * GET /api/apify/runs/:runId/status
 * Get Apify run status
 */
router.get('/runs/:runId/status', catchAsync(async (req: Request, res: Response) => {
  const { runId } = req.params;

  if (!apifyService.isAvailable()) {
    return res.status(400).json({
      success: false,
      error: 'Apify integration not configured'
    });
  }

  const runInfo = await apifyService.getRunStatus(runId);

  return res.json({
    success: true,
    data: runInfo
  });
}));

/**
 * GET /api/apify/runs/:runId/logs
 * Get Apify run logs
 */
router.get('/runs/:runId/logs', catchAsync(async (req: Request, res: Response) => {
  const { runId } = req.params;

  if (!apifyService.isAvailable()) {
    return res.status(400).json({
      success: false,
      error: 'Apify integration not configured'
    });
  }

  const logs = await apifyService.getRunLogs(runId);

  return res.json({
    success: true,
    data: logs
  });
}));

/**
 * GET /api/apify/datasets/:datasetId/items
 * Get enriched data from Apify dataset
 */
router.get('/datasets/:datasetId/items', catchAsync(async (req: Request, res: Response) => {
  const { datasetId } = req.params;

  if (!apifyService.isAvailable()) {
    return res.status(400).json({
      success: false,
      error: 'Apify integration not configured'
    });
  }

  const items = await apifyService.getDatasetItems(datasetId);

  return res.json({
    success: true,
    data: items
  });
}));

/**
 * POST /api/apify/runs/:runId/abort
 * Abort a running Apify actor
 */
router.post('/runs/:runId/abort', catchAsync(async (req: Request, res: Response) => {
  const { runId } = req.params;

  if (!apifyService.isAvailable()) {
    return res.status(400).json({
      success: false,
      error: 'Apify integration not configured'
    });
  }

  await apifyService.abortRun(runId);

  return res.json({
    success: true,
    message: 'Apify run aborted successfully'
  });
}));

/**
 * POST /api/apify/start
 * Start Apify actor with CSV data
 */
router.post('/start', catchAsync(async (req: Request, res: Response) => {
  const { csvData, options = {} } = req.body;

  if (!apifyService.isAvailable()) {
    return res.status(400).json({
      success: false,
      error: 'Apify integration not configured'
    });
  }

  if (!csvData) {
    return res.status(400).json({
      success: false,
      error: 'CSV data is required'
    });
  }

  logger.info('Starting Apify actor run via API', {
    service: 'apify-routes',
    dataSize: csvData.length,
    options
  });

  const runInfo = await apifyService.startActorRun(csvData, options);

  return res.json({
    success: true,
    data: runInfo
  });
}));

/**
 * GET /api/apify/health
 * Check Apify service health
 */
router.get('/health', catchAsync(async (req: Request, res: Response) => {
  const isAvailable = apifyService.isAvailable();

  return res.json({
    success: true,
    data: {
      available: isAvailable,
      configured: !!process.env.APIFY_TOKEN,
      actorId: process.env.APIFY_ACTOR_ID || 'lead-enricher-actor'
    }
  });
}));

export default router;