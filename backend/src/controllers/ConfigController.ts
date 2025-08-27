/**
 * Config Controller - Handles scraping configuration
 */

import { Request, Response } from 'express';
import { logger } from '../utils/logger';

export class ConfigController {
  // GET /api/config - Get scraping configuration
  public getConfig = async (_req: Request, res: Response): Promise<void> => {
    logger.info('Getting scraping configuration');
    
    res.status(501).json({
      error: 'Not implemented',
      message: 'Configuration retrieval functionality will be implemented in Phase 2',
      endpoint: 'GET /api/config',
    });
  };

  // POST /api/config - Update scraping configuration
  public updateConfig = async (req: Request, res: Response): Promise<void> => {
    logger.info('Updating scraping configuration', { body: req.body });
    
    res.status(501).json({
      error: 'Not implemented',
      message: 'Configuration update functionality will be implemented in Phase 2',
      endpoint: 'POST /api/config',
    });
  };
}