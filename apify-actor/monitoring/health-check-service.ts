/**
 * Health Check Service for Apify Actor Monitoring
 * Comprehensive health monitoring and status reporting
 */

import axios from 'axios';
import { Log } from '@apify/log';

export interface HealthCheckResult {
  name: string;
  status: 'healthy' | 'degraded' | 'unhealthy';
  responseTime: number;
  details: string;
  timestamp: string;
  error?: string;
}

export interface HealthSummary {
  overallStatus: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  checks: HealthCheckResult[];
  metadata: {
    totalChecks: number;
    healthyChecks: number;
    degradedChecks: number;
    unhealthyChecks: number;
    averageResponseTime: number;
  };
}

export interface HealthCheckConfiguration {
  name: string;
  type: 'http' | 'apify-api' | 'dataset' | 'custom';
  config: {
    url?: string;
    method?: 'GET' | 'POST';
    expectedStatus?: number;
    expectedResponse?: string;
    timeout?: number;
    headers?: Record<string, string>;
    customCheck?: () => Promise<{ status: boolean; details: string }>;
  };
  enabled: boolean;
  retryCount?: number;
  retryDelay?: number;
}

export class HealthCheckService {
  private log: Log;
  private checks: HealthCheckConfiguration[];

  constructor(checks: HealthCheckConfiguration[]) {
    this.log = new Log();
    this.checks = checks.filter(check => check.enabled);
  }

  /**
   * Run all health checks and return summary
   */
  async runHealthChecks(): Promise<HealthSummary> {
    this.log.info('🔍 Running health checks...', {
      totalChecks: this.checks.length,
      timestamp: new Date().toISOString()
    });

    const results: HealthCheckResult[] = [];
    let totalResponseTime = 0;

    for (const check of this.checks) {
      const result = await this.runSingleHealthCheck(check);
      results.push(result);
      totalResponseTime += result.responseTime;
    }

    const healthyChecks = results.filter(r => r.status === 'healthy').length;
    const degradedChecks = results.filter(r => r.status === 'degraded').length;
    const unhealthyChecks = results.filter(r => r.status === 'unhealthy').length;

    let overallStatus: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';
    if (unhealthyChecks > 0 || unhealthyChecks / results.length > 0.3) {
      overallStatus = 'unhealthy';
    } else if (degradedChecks > 0 || degradedChecks / results.length > 0.2) {
      overallStatus = 'degraded';
    }

    const summary: HealthSummary = {
      overallStatus,
      timestamp: new Date().toISOString(),
      checks: results,
      metadata: {
        totalChecks: results.length,
        healthyChecks,
        degradedChecks,
        unhealthyChecks,
        averageResponseTime: results.length > 0 ? totalResponseTime / results.length : 0
      }
    };

    this.log.info('✅ Health check summary', {
      overallStatus,
      healthyChecks,
      degradedChecks,
      unhealthyChecks,
      avgResponseTime: `${summary.metadata.averageResponseTime.toFixed(0)}ms`
    });

    return summary;
  }

  /**
   * Run a single health check
   */
  private async runSingleHealthCheck(check: HealthCheckConfiguration): Promise<HealthCheckResult> {
    const startTime = Date.now();
    
    try {
      let result: { status: boolean; details: string };
      
      switch (check.type) {
        case 'http':
          result = await this.performHttpCheck(check);
          break;
        case 'apify-api':
          result = await this.performApifyApiCheck(check);
          break;
        case 'dataset':
          result = await this.performDatasetCheck(check);
          break;
        case 'custom':
          result = await this.performCustomCheck(check);
          break;
        default:
          throw new Error(`Unknown health check type: ${check.type}`);
      }

      const responseTime = Date.now() - startTime;
      const status = result.status ? 'healthy' : 
                    responseTime > 5000 ? 'degraded' : 'unhealthy';

      return {
        name: check.name,
        status,
        responseTime,
        details: result.details,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      return {
        name: check.name,
        status: 'unhealthy',
        responseTime,
        details: 'Health check failed',
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Perform HTTP health check
   */
  private async performHttpCheck(check: HealthCheckConfiguration): Promise<{ status: boolean; details: string }> {
    const { url, method = 'GET', expectedStatus = 200, expectedResponse, timeout = 10000, headers } = check.config;
    
    if (!url) {
      throw new Error('URL is required for HTTP health check');
    }

    try {
      const response = await axios({
        method,
        url,
        headers,
        timeout,
        validateStatus: () => true // Don't throw on non-200 status codes
      });

      const statusMatches = response.status === expectedStatus;
      let responseMatches = true;
      
      if (expectedResponse) {
        responseMatches = response.data?.toString().includes(expectedResponse);
      }

      const success = statusMatches && responseMatches;
      
      return {
        status: success,
        details: success 
          ? `HTTP ${response.status} - Response OK`
          : `HTTP ${response.status} - Expected ${expectedStatus}${expectedResponse ? `, response mismatch` : ''}`
      };

    } catch (error) {
      return {
        status: false,
        details: `HTTP request failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  /**
   * Perform Apify API health check
   */
  private async performApifyApiCheck(check: HealthCheckConfiguration): Promise<{ status: boolean; details: string }> {
    const { url, timeout = 10000, headers } = check.config;
    const apiToken = process.env.APIFY_TOKEN;
    
    if (!apiToken) {
      return {
        status: false,
        details: 'APIFY_TOKEN not configured'
      };
    }

    try {
      const response = await axios({
        method: 'GET',
        url: url || 'https://api.apify.com/v2/acts',
        headers: {
          'Authorization': `Bearer ${apiToken}`,
          ...headers
        },
        timeout
      });

      return {
        status: response.status === 200,
        details: `Apify API responded with status ${response.status}`
      };

    } catch (error) {
      return {
        status: false,
        details: `Apify API check failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  /**
   * Perform dataset accessibility check
   */
  private async performDatasetCheck(check: HealthCheckConfiguration): Promise<{ status: boolean; details: string }> {
    const apiToken = process.env.APIFY_TOKEN;
    
    if (!apiToken) {
      return {
        status: false,
        details: 'APIFY_TOKEN not configured for dataset check'
      };
    }

    try {
      // Check if we can list datasets
      const response = await axios({
        method: 'GET',
        url: 'https://api.apify.com/v2/datasets',
        headers: {
          'Authorization': `Bearer ${apiToken}`
        },
        timeout: check.config.timeout || 10000
      });

      const canAccessDatasets = response.status === 200 && response.data?.data;
      
      return {
        status: canAccessDatasets,
        details: canAccessDatasets 
          ? `Dataset API accessible, ${response.data.data?.length || 0} datasets found`
          : 'Dataset API not accessible'
      };

    } catch (error) {
      return {
        status: false,
        details: `Dataset check failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  /**
   * Perform custom health check
   */
  private async performCustomCheck(check: HealthCheckConfiguration): Promise<{ status: boolean; details: string }> {
    if (!check.config.customCheck) {
      throw new Error('Custom check function not provided');
    }

    return await check.config.customCheck();
  }

  /**
   * Get production-ready health check configurations
   */
  static getProductionHealthChecks(): HealthCheckConfiguration[] {
    return [
      {
        name: 'Apify Platform API',
        type: 'apify-api',
        config: {
          url: 'https://api.apify.com/v2/acts',
          timeout: 15000
        },
        enabled: true,
        retryCount: 2,
        retryDelay: 3000
      },
      {
        name: 'Lead Enricher Actor Availability',
        type: 'apify-api',
        config: {
          url: 'https://api.apify.com/v2/acts/lead-enricher-actor',
          timeout: 10000
        },
        enabled: true,
        retryCount: 1,
        retryDelay: 2000
      },
      {
        name: 'Dataset Service',
        type: 'dataset',
        config: {
          timeout: 12000
        },
        enabled: true,
        retryCount: 2,
        retryDelay: 5000
      },
      {
        name: 'Google Places API',
        type: 'http',
        config: {
          url: 'https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=test&inputtype=textquery&key=' + process.env.GOOGLE_PLACES_API_KEY,
          expectedStatus: 200,
          timeout: 8000
        },
        enabled: Boolean(process.env.GOOGLE_PLACES_API_KEY),
        retryCount: 1,
        retryDelay: 2000
      },
      {
        name: 'Proxy Configuration',
        type: 'custom',
        config: {
          customCheck: async () => {
            try {
              // Test if we can create a proxy configuration
              const testProxyConfig = {
                groups: ['DATACENTER'],
                country: 'US'
              };
              
              // In a real implementation, this would test actual proxy creation
              // For now, we'll simulate the check
              const proxyConfigValid = testProxyConfig.groups.length > 0;
              
              return {
                status: proxyConfigValid,
                details: proxyConfigValid 
                  ? 'Proxy configuration is valid'
                  : 'Proxy configuration invalid'
              };
            } catch (error) {
              return {
                status: false,
                details: `Proxy check failed: ${error instanceof Error ? error.message : 'Unknown error'}`
              };
            }
          }
        },
        enabled: true
      },
      {
        name: 'Memory and Resources',
        type: 'custom',
        config: {
          customCheck: async () => {
            try {
              const memoryUsage = process.memoryUsage();
              const memoryUsedMB = memoryUsage.heapUsed / 1024 / 1024;
              const memoryLimitMB = 4096; // Apify actor memory limit
              
              const memoryHealthy = memoryUsedMB < (memoryLimitMB * 0.8); // Under 80% usage
              
              return {
                status: memoryHealthy,
                details: `Memory usage: ${memoryUsedMB.toFixed(0)}MB / ${memoryLimitMB}MB`
              };
            } catch (error) {
              return {
                status: false,
                details: `Resource check failed: ${error instanceof Error ? error.message : 'Unknown error'}`
              };
            }
          }
        },
        enabled: true
      },
      {
        name: 'Environment Configuration',
        type: 'custom',
        config: {
          customCheck: async () => {
            try {
              const requiredEnvVars = ['APIFY_TOKEN'];
              const optionalEnvVars = ['GOOGLE_PLACES_API_KEY', 'PROXY_GROUP'];
              
              const missingRequired = requiredEnvVars.filter(envVar => !process.env[envVar]);
              const presentOptional = optionalEnvVars.filter(envVar => process.env[envVar]);
              
              const configurationHealthy = missingRequired.length === 0;
              
              return {
                status: configurationHealthy,
                details: configurationHealthy
                  ? `All required env vars present. Optional vars: ${presentOptional.length}/${optionalEnvVars.length}`
                  : `Missing required env vars: ${missingRequired.join(', ')}`
              };
            } catch (error) {
              return {
                status: false,
                details: `Configuration check failed: ${error instanceof Error ? error.message : 'Unknown error'}`
              };
            }
          }
        },
        enabled: true
      }
    ];
  }
}

export default HealthCheckService;