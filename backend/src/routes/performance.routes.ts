/**
 * Performance Monitoring API Routes
 * Provides real-time performance metrics and optimization insights
 */

import express from 'express';
import { PerformanceMonitorService } from '../services/performance-monitor.service';
import { JobProcessorService } from '../services/job-processor.service';
import { logger } from '../utils/logger';

const router = express.Router();

// Global performance monitor instance
let performanceMonitor: PerformanceMonitorService | null = null;
let jobProcessor: JobProcessorService | null = null;

/**
 * Initialize performance monitoring
 */
router.post('/monitor/start', async (req, res): Promise<any> => {
  try {
    const { totalLeads, targetRate } = req.body;
    
    if (!totalLeads || totalLeads <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Valid totalLeads count is required'
      });
    }
    
    performanceMonitor = new PerformanceMonitorService(targetRate || 100);
    performanceMonitor.startSession(totalLeads);
    
    logger.info('Performance monitoring started', { totalLeads, targetRate });
    
    return res.json({
      success: true,
      message: 'Performance monitoring started',
      targetRate: targetRate || 100
    });
  } catch (error) {
    logger.error('Failed to start performance monitoring', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * Get current performance metrics
 */
router.get('/monitor/metrics', async (req, res): Promise<any> => {
  try {
    if (!performanceMonitor) {
      return res.status(400).json({
        success: false,
        error: 'Performance monitoring not started'
      });
    }
    
    const metrics = performanceMonitor.getMetrics();
    const stageMetrics = performanceMonitor.getStageMetrics();
    
    return res.json({
      success: true,
      data: {
        metrics,
        stageMetrics,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    logger.error('Failed to get performance metrics', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * Get performance report
 */
router.get('/monitor/report', async (req, res): Promise<any> => {
  try {
    if (!performanceMonitor) {
      return res.status(400).json({
        success: false,
        error: 'Performance monitoring not started'
      });
    }
    
    const report = performanceMonitor.generateReport();
    
    return res.json({
      success: true,
      data: report
    });
  } catch (error) {
    logger.error('Failed to generate performance report', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * Get optimization suggestions
 */
router.get('/monitor/optimize', async (req, res): Promise<any> => {
  try {
    if (!performanceMonitor) {
      return res.status(400).json({
        success: false,
        error: 'Performance monitoring not started'
      });
    }
    
    const suggestions = performanceMonitor.getOptimizationSuggestions();
    const recommendations = performanceMonitor.generateRecommendations();
    
    return res.json({
      success: true,
      data: {
        suggestions,
        recommendations,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    logger.error('Failed to get optimization suggestions', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * Get job processor performance metrics
 */
router.get('/processor/metrics', async (req, res): Promise<any> => {
  try {
    // This would need to be connected to the actual job processor instance
    if (!jobProcessor) {
      return res.status(400).json({
        success: false,
        error: 'Job processor not available'
      });
    }
    
    const metrics = jobProcessor.getPerformanceMetrics();
    const processingState = jobProcessor.getProcessingState();
    
    return res.json({
      success: true,
      data: {
        performance: metrics,
        state: processingState,
        isProcessing: jobProcessor.isProcessing(),
        currentJobId: jobProcessor.getCurrentJobId()
      }
    });
  } catch (error) {
    logger.error('Failed to get processor metrics', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * Performance benchmark test
 */
router.post('/benchmark', async (req, res): Promise<any> => {
  try {
    const { testLeadsCount = 10, targetRate = 100 } = req.body;
    
    // Create test performance monitor
    const testMonitor = new PerformanceMonitorService(targetRate);
    testMonitor.startSession(testLeadsCount);
    
    // Simulate processing
    const startTime = Date.now();
    for (let i = 0; i < testLeadsCount; i++) {
      // Simulate processing time
      await new Promise(resolve => setTimeout(resolve, Math.random() * 2000 + 500));
      testMonitor.recordLeadProcessed(Math.random() > 0.1); // 90% success rate
      
      // Record stages
      testMonitor.recordStage('domain_extraction', Math.random() * 1000 + 200, 1, 0);
      testMonitor.recordStage('google_places', Math.random() * 2000 + 800, Math.random() > 0.2 ? 1 : 0, Math.random() > 0.8 ? 1 : 0);
      testMonitor.recordStage('yelp', Math.random() * 2500 + 1000, Math.random() > 0.3 ? 1 : 0, Math.random() > 0.7 ? 1 : 0);
    }
    
    const totalTime = Date.now() - startTime;
    const report = testMonitor.generateReport();
    
    return res.json({
      success: true,
      data: {
        benchmarkResults: {
          testLeadsCount,
          totalTimeMs: totalTime,
          totalTimeSeconds: (totalTime / 1000).toFixed(2),
          actualRate: Math.round((testLeadsCount / totalTime) * 3600000), // leads per hour
          ...report
        }
      }
    });
  } catch (error) {
    logger.error('Benchmark test failed', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * Export performance data
 */
router.get('/export', async (req, res): Promise<any> => {
  try {
    if (!performanceMonitor) {
      return res.status(400).json({
        success: false,
        error: 'Performance monitoring not started'
      });
    }
    
    const exportData = performanceMonitor.exportMetrics();
    
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="performance-metrics-${Date.now()}.json"`);
    res.send(exportData);
  } catch (error) {
    logger.error('Failed to export performance data', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * Real-time performance dashboard data
 */
router.get('/dashboard', async (req, res): Promise<any> => {
  try {
    const dashboardData = {
      systemInfo: {
        nodeVersion: process.version,
        platform: process.platform,
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        cpu: process.cpuUsage()
      },
      performance: performanceMonitor ? {
        metrics: performanceMonitor.getMetrics(),
        stageMetrics: performanceMonitor.getStageMetrics(),
        report: performanceMonitor.generateReport()
      } : null,
      processor: jobProcessor ? {
        metrics: jobProcessor.getPerformanceMetrics(),
        state: jobProcessor.getProcessingState(),
        isProcessing: jobProcessor.isProcessing()
      } : null,
      timestamp: new Date().toISOString()
    };
    
    return res.json({
      success: true,
      data: dashboardData
    });
  } catch (error) {
    logger.error('Failed to get dashboard data', error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Helper function to set job processor instance
export const setJobProcessor = (processor: JobProcessorService): void => {
  jobProcessor = processor;
};

// Helper function to set performance monitor instance
export const setPerformanceMonitor = (monitor: PerformanceMonitorService): void => {
  performanceMonitor = monitor;
};

export default router;