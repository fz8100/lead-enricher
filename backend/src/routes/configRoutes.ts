/**
 * Configuration Routes - Handle scraping settings
 */

import { Router } from 'express';
import { catchAsync } from '../middleware/errorHandler';
import { ConfigController } from '../controllers/ConfigController';

const router = Router();
const configController = new ConfigController();

// Configuration Routes
router.get('/', catchAsync(configController.getConfig));      // Get scraping settings
router.post('/', catchAsync(configController.updateConfig));  // Update configuration

export default router;