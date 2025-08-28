/**
 * Performance System Integration
 * Provides a complete performance optimization system for the lead enricher
 */

export { createPerformanceSystem, PerformanceUtils } from './index';

// Re-export all performance components for direct access
export {
  IntelligentCacheManager,
  ConcurrencyManager,
  PerformanceMonitor,
  BatchOptimizer,
  ResourceManager
} from './index';

export type {
  PerformanceSystem,
  PerformanceSystemConfig
} from './index';

// Re-export all types
export * from './types';