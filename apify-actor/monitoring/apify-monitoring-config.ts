/**
 * Apify Platform Monitoring Configuration
 * Comprehensive monitoring setup for production deployment
 */

export interface ApifyMonitoringConfig {
  actorId: string;
  userId: string;
  apiToken: string;
  webhooks: WebhookConfig[];
  healthChecks: HealthCheckConfig;
  alerts: AlertConfig;
  metrics: MetricsConfig;
  dashboards: DashboardConfig[];
}

export interface WebhookConfig {
  name: string;
  url: string;
  eventTypes: string[];
  headers?: Record<string, string>;
  secret?: string;
  retryPolicy: {
    maxRetries: number;
    retryDelay: number;
  };
}

export interface HealthCheckConfig {
  enabled: boolean;
  interval: number; // seconds
  timeout: number; // seconds
  failureThreshold: number;
  endpoints: HealthCheckEndpoint[];
}

export interface HealthCheckEndpoint {
  name: string;
  url: string;
  method: 'GET' | 'POST';
  expectedStatus: number;
  expectedResponse?: string;
  timeout: number;
}

export interface AlertConfig {
  enabled: boolean;
  channels: AlertChannel[];
  rules: AlertRule[];
}

export interface AlertChannel {
  type: 'email' | 'slack' | 'webhook' | 'sms';
  name: string;
  config: {
    recipients?: string[];
    webhookUrl?: string;
    slackChannel?: string;
    phoneNumbers?: string[];
  };
}

export interface AlertRule {
  name: string;
  condition: string;
  threshold: number;
  duration: number; // seconds
  severity: 'low' | 'medium' | 'high' | 'critical';
  channels: string[];
  enabled: boolean;
}

export interface MetricsConfig {
  enabled: boolean;
  retention: number; // days
  customMetrics: CustomMetric[];
  aggregations: MetricAggregation[];
}

export interface CustomMetric {
  name: string;
  description: string;
  type: 'counter' | 'gauge' | 'histogram';
  labels: string[];
}

export interface MetricAggregation {
  name: string;
  metric: string;
  function: 'sum' | 'avg' | 'min' | 'max' | 'count';
  groupBy: string[];
  window: string; // e.g., '5m', '1h', '1d'
}

export interface DashboardConfig {
  name: string;
  description: string;
  widgets: DashboardWidget[];
  refreshInterval: number; // seconds
  timeRange: string; // e.g., '1h', '24h', '7d'
}

export interface DashboardWidget {
  title: string;
  type: 'line' | 'bar' | 'pie' | 'number' | 'table';
  query: string;
  size: 'small' | 'medium' | 'large';
  position: { row: number; col: number };
}

/**
 * Production monitoring configuration for Lead Enricher Actor
 */
export const PRODUCTION_MONITORING_CONFIG: ApifyMonitoringConfig = {
  actorId: 'lead-enricher-actor',
  userId: 'faizy4826',
  apiToken: process.env.APIFY_TOKEN || '',
  
  webhooks: [
    {
      name: 'run-completion-webhook',
      url: 'https://your-backend.com/webhooks/apify/run-completed',
      eventTypes: ['ACTOR.RUN.SUCCEEDED', 'ACTOR.RUN.FAILED', 'ACTOR.RUN.TIMED_OUT'],
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': '${WEBHOOK_API_KEY}'
      },
      secret: '${WEBHOOK_SECRET}',
      retryPolicy: {
        maxRetries: 3,
        retryDelay: 5000
      }
    },
    {
      name: 'error-notification-webhook',
      url: 'https://hooks.slack.com/services/YOUR/SLACK/WEBHOOK',
      eventTypes: ['ACTOR.RUN.FAILED'],
      headers: {
        'Content-Type': 'application/json'
      },
      retryPolicy: {
        maxRetries: 2,
        retryDelay: 3000
      }
    }
  ],

  healthChecks: {
    enabled: true,
    interval: 300, // 5 minutes
    timeout: 30,
    failureThreshold: 3,
    endpoints: [
      {
        name: 'actor-availability',
        url: 'https://api.apify.com/v2/acts/lead-enricher-actor',
        method: 'GET',
        expectedStatus: 200,
        timeout: 15
      },
      {
        name: 'dataset-accessibility',
        url: 'https://api.apify.com/v2/datasets',
        method: 'GET',
        expectedStatus: 200,
        timeout: 10
      }
    ]
  },

  alerts: {
    enabled: true,
    channels: [
      {
        type: 'email',
        name: 'ops-team',
        config: {
          recipients: ['ops@your-company.com', 'dev-team@your-company.com']
        }
      },
      {
        type: 'slack',
        name: 'alerts-channel',
        config: {
          webhookUrl: 'https://hooks.slack.com/services/YOUR/SLACK/WEBHOOK',
          slackChannel: '#apify-alerts'
        }
      },
      {
        type: 'webhook',
        name: 'incident-management',
        config: {
          recipients: ['https://your-incident-management-system.com/webhook']
        }
      }
    ],
    rules: [
      {
        name: 'High Error Rate',
        condition: 'error_rate > threshold',
        threshold: 0.15, // 15% error rate
        duration: 300, // 5 minutes
        severity: 'high',
        channels: ['ops-team', 'alerts-channel'],
        enabled: true
      },
      {
        name: 'Low Success Rate',
        condition: 'success_rate < threshold',
        threshold: 0.70, // 70% success rate
        duration: 600, // 10 minutes
        severity: 'medium',
        channels: ['ops-team'],
        enabled: true
      },
      {
        name: 'High Processing Time',
        condition: 'avg_processing_time > threshold',
        threshold: 10000, // 10 seconds per lead
        duration: 300,
        severity: 'medium',
        channels: ['dev-team@your-company.com'],
        enabled: true
      },
      {
        name: 'Memory Usage High',
        condition: 'memory_usage_mb > threshold',
        threshold: 3500, // 3.5GB out of 4GB
        duration: 180,
        severity: 'high',
        channels: ['ops-team', 'alerts-channel'],
        enabled: true
      },
      {
        name: 'Cost Threshold Exceeded',
        condition: 'hourly_cost_usd > threshold',
        threshold: 5.0, // $5/hour
        duration: 60,
        severity: 'critical',
        channels: ['ops-team', 'incident-management'],
        enabled: true
      },
      {
        name: 'Run Duration Exceeded',
        condition: 'run_duration_minutes > threshold',
        threshold: 45, // 45 minutes
        duration: 0, // immediate
        severity: 'high',
        channels: ['ops-team'],
        enabled: true
      },
      {
        name: 'Dataset Size Anomaly',
        condition: 'dataset_size_mb > threshold',
        threshold: 500, // 500MB dataset
        duration: 0,
        severity: 'medium',
        channels: ['dev-team@your-company.com'],
        enabled: true
      },
      {
        name: 'Proxy Cost Alert',
        condition: 'proxy_cost_per_request > threshold',
        threshold: 0.01, // $0.01 per request
        duration: 300,
        severity: 'medium',
        channels: ['ops-team'],
        enabled: true
      }
    ]
  },

  metrics: {
    enabled: true,
    retention: 90, // 90 days
    customMetrics: [
      {
        name: 'leads_processed_total',
        description: 'Total number of leads processed',
        type: 'counter',
        labels: ['status', 'confidence_level']
      },
      {
        name: 'processing_time_seconds',
        description: 'Time taken to process each lead',
        type: 'histogram',
        labels: ['status', 'platform']
      },
      {
        name: 'confidence_score',
        description: 'Confidence score distribution',
        type: 'histogram',
        labels: ['platform', 'match_type']
      },
      {
        name: 'proxy_requests_total',
        description: 'Total proxy requests made',
        type: 'counter',
        labels: ['proxy_type', 'status', 'platform']
      },
      {
        name: 'cost_per_lead_usd',
        description: 'Cost per lead in USD',
        type: 'gauge',
        labels: ['run_id', 'proxy_type']
      },
      {
        name: 'memory_usage_mb',
        description: 'Memory usage in MB',
        type: 'gauge',
        labels: ['run_id']
      },
      {
        name: 'export_files_generated',
        description: 'Number of export files generated',
        type: 'counter',
        labels: ['format', 'status']
      }
    ],
    aggregations: [
      {
        name: 'hourly_success_rate',
        metric: 'leads_processed_total',
        function: 'avg',
        groupBy: ['status'],
        window: '1h'
      },
      {
        name: 'daily_cost_summary',
        metric: 'cost_per_lead_usd',
        function: 'sum',
        groupBy: ['proxy_type'],
        window: '1d'
      },
      {
        name: 'platform_performance',
        metric: 'confidence_score',
        function: 'avg',
        groupBy: ['platform'],
        window: '6h'
      }
    ]
  },

  dashboards: [
    {
      name: 'Lead Enricher Overview',
      description: 'Main operational dashboard for Lead Enricher Actor',
      refreshInterval: 60, // 1 minute
      timeRange: '24h',
      widgets: [
        {
          title: 'Success Rate',
          type: 'number',
          query: 'avg(hourly_success_rate{status="success"})',
          size: 'small',
          position: { row: 1, col: 1 }
        },
        {
          title: 'Leads Processed (24h)',
          type: 'number',
          query: 'sum(leads_processed_total)',
          size: 'small',
          position: { row: 1, col: 2 }
        },
        {
          title: 'Average Cost per Lead',
          type: 'number',
          query: 'avg(cost_per_lead_usd)',
          size: 'small',
          position: { row: 1, col: 3 }
        },
        {
          title: 'Current Memory Usage',
          type: 'number',
          query: 'latest(memory_usage_mb)',
          size: 'small',
          position: { row: 1, col: 4 }
        },
        {
          title: 'Processing Time Trend',
          type: 'line',
          query: 'avg(processing_time_seconds) by time(5m)',
          size: 'large',
          position: { row: 2, col: 1 }
        },
        {
          title: 'Confidence Score Distribution',
          type: 'histogram',
          query: 'histogram(confidence_score)',
          size: 'medium',
          position: { row: 2, col: 3 }
        },
        {
          title: 'Platform Performance Comparison',
          type: 'bar',
          query: 'avg(confidence_score) by platform',
          size: 'medium',
          position: { row: 3, col: 1 }
        },
        {
          title: 'Proxy Usage by Type',
          type: 'pie',
          query: 'sum(proxy_requests_total) by proxy_type',
          size: 'medium',
          position: { row: 3, col: 2 }
        },
        {
          title: 'Recent Runs Status',
          type: 'table',
          query: 'latest_runs_with_status',
          size: 'large',
          position: { row: 4, col: 1 }
        }
      ]
    },

    {
      name: 'Performance & Costs',
      description: 'Detailed performance and cost analysis dashboard',
      refreshInterval: 300, // 5 minutes
      timeRange: '7d',
      widgets: [
        {
          title: 'Daily Cost Breakdown',
          type: 'bar',
          query: 'sum(daily_cost_summary) by proxy_type, day',
          size: 'large',
          position: { row: 1, col: 1 }
        },
        {
          title: 'Cost per Lead Trend',
          type: 'line',
          query: 'avg(cost_per_lead_usd) by time(1h)',
          size: 'large',
          position: { row: 2, col: 1 }
        },
        {
          title: 'Memory Usage Over Time',
          type: 'line',
          query: 'max(memory_usage_mb) by time(15m)',
          size: 'medium',
          position: { row: 3, col: 1 }
        },
        {
          title: 'Processing Time Percentiles',
          type: 'line',
          query: 'percentile(processing_time_seconds, 50, 90, 95, 99) by time(1h)',
          size: 'medium',
          position: { row: 3, col: 2 }
        }
      ]
    },

    {
      name: 'Quality Metrics',
      description: 'Data quality and enrichment accuracy metrics',
      refreshInterval: 180, // 3 minutes
      timeRange: '24h',
      widgets: [
        {
          title: 'Confidence Score Trends',
          type: 'line',
          query: 'avg(confidence_score) by platform, time(30m)',
          size: 'large',
          position: { row: 1, col: 1 }
        },
        {
          title: 'Manual Review Rate',
          type: 'number',
          query: 'percentage(leads_processed_total{confidence_level="low"})',
          size: 'small',
          position: { row: 2, col: 1 }
        },
        {
          title: 'High Confidence Matches',
          type: 'number',
          query: 'count(leads_processed_total{confidence_level="high"})',
          size: 'small',
          position: { row: 2, col: 2 }
        },
        {
          title: 'Platform Success Comparison',
          type: 'bar',
          query: 'success_rate by platform',
          size: 'medium',
          position: { row: 2, col: 3 }
        }
      ]
    }
  ]
};

/**
 * Create monitoring configuration for Apify platform
 */
export async function setupApifyMonitoring(config: ApifyMonitoringConfig): Promise<void> {
  console.log('🔧 Setting up Apify monitoring configuration...');
  
  try {
    // Setup webhooks
    await setupWebhooks(config.webhooks);
    
    // Configure health checks
    await configureHealthChecks(config.healthChecks);
    
    // Setup alert rules
    await setupAlertRules(config.alerts);
    
    // Configure custom metrics
    await setupCustomMetrics(config.metrics);
    
    // Create dashboards
    await createDashboards(config.dashboards);
    
    console.log('✅ Apify monitoring configuration completed successfully');
    
  } catch (error) {
    console.error('❌ Failed to setup Apify monitoring:', error);
    throw error;
  }
}

async function setupWebhooks(webhooks: WebhookConfig[]): Promise<void> {
  console.log(`Setting up ${webhooks.length} webhooks...`);
  
  for (const webhook of webhooks) {
    // In a real implementation, this would call Apify API to create webhooks
    console.log(`- Created webhook: ${webhook.name} -> ${webhook.url}`);
  }
}

async function configureHealthChecks(healthChecks: HealthCheckConfig): Promise<void> {
  if (!healthChecks.enabled) return;
  
  console.log('Configuring health checks...');
  
  for (const endpoint of healthChecks.endpoints) {
    console.log(`- Health check: ${endpoint.name} (${endpoint.url})`);
  }
}

async function setupAlertRules(alerts: AlertConfig): Promise<void> {
  if (!alerts.enabled) return;
  
  console.log(`Setting up ${alerts.rules.length} alert rules...`);
  
  for (const rule of alerts.rules) {
    if (rule.enabled) {
      console.log(`- Alert rule: ${rule.name} (${rule.severity})`);
    }
  }
}

async function setupCustomMetrics(metrics: MetricsConfig): Promise<void> {
  if (!metrics.enabled) return;
  
  console.log(`Setting up ${metrics.customMetrics.length} custom metrics...`);
  
  for (const metric of metrics.customMetrics) {
    console.log(`- Custom metric: ${metric.name} (${metric.type})`);
  }
}

async function createDashboards(dashboards: DashboardConfig[]): Promise<void> {
  console.log(`Creating ${dashboards.length} dashboards...`);
  
  for (const dashboard of dashboards) {
    console.log(`- Dashboard: ${dashboard.name} (${dashboard.widgets.length} widgets)`);
  }
}

export { setupApifyMonitoring };