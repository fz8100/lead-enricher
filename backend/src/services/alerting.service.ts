/**
 * Alerting Service
 * Handles alert notifications for production monitoring and healthcare compliance
 */

import { EventEmitter } from 'events';
import { logger } from '../utils/logger';
import { monitoringService } from './monitoring.service';
import productionConfig from '../config/production';

interface Alert {
  id: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  message: string;
  source: string;
  timestamp: Date;
  resolved?: Date;
  metadata?: Record<string, unknown>;
}

interface AlertRule {
  id: string;
  name: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  condition: (metrics: any) => boolean;
  cooldownMs: number;
  channels: AlertChannel[];
}

interface AlertChannel {
  type: 'email' | 'webhook' | 'slack' | 'teams' | 'log';
  config: Record<string, unknown>;
  enabled: boolean;
}

interface AlertHistory {
  alert: Alert;
  actions: Array<{
    type: 'sent' | 'acknowledged' | 'resolved';
    timestamp: Date;
    channel?: string;
    details?: Record<string, unknown>;
  }>;
}

class AlertingService extends EventEmitter {
  private activeAlerts: Map<string, Alert> = new Map();
  private alertHistory: Map<string, AlertHistory> = new Map();
  private alertRules: AlertRule[] = [];
  private lastAlertTimes: Map<string, Date> = new Map();
  private monitoringInterval?: NodeJS.Timeout;

  constructor() {
    super();
    this.initializeAlertRules();
    this.startMonitoring();
    this.setupEventListeners();
  }

  private initializeAlertRules(): void {
    const config = productionConfig.monitoring.alertingThresholds;
    
    this.alertRules = [
      {
        id: 'processing_speed_low',
        name: 'Processing Speed Below Threshold',
        description: 'Lead processing speed has fallen below the minimum threshold',
        severity: 'high',
        condition: (metrics) => metrics.application?.leadsProcessedPerHour < config.processingSpeedThreshold,
        cooldownMs: 15 * 60 * 1000, // 15 minutes
        channels: this.getDefaultChannels('high')
      },
      {
        id: 'error_rate_high',
        name: 'High Error Rate',
        description: 'Application error rate exceeds acceptable threshold',
        severity: 'high',
        condition: (metrics) => metrics.application?.errorRate > config.errorRateThreshold,
        cooldownMs: 10 * 60 * 1000, // 10 minutes
        channels: this.getDefaultChannels('high')
      },
      {
        id: 'response_time_high',
        name: 'High API Response Time',
        description: 'API response time is consistently high',
        severity: 'medium',
        condition: (metrics) => metrics.application?.apiResponseTime > config.responseTimeThreshold,
        cooldownMs: 5 * 60 * 1000, // 5 minutes
        channels: this.getDefaultChannels('medium')
      },
      {
        id: 'memory_usage_critical',
        name: 'Critical Memory Usage',
        description: 'System memory usage has reached critical levels',
        severity: 'critical',
        condition: (metrics) => {
          const memUsage = metrics.system?.memoryUsage;
          return memUsage ? (memUsage.heapUsed / memUsage.heapTotal) > config.memoryUsageThreshold : false;
        },
        cooldownMs: 5 * 60 * 1000, // 5 minutes
        channels: this.getDefaultChannels('critical')
      },
      {
        id: 'disk_usage_critical',
        name: 'Critical Disk Usage',
        description: 'Disk usage has reached critical levels',
        severity: 'critical',
        condition: (metrics) => metrics.system?.diskUsage?.percentage > config.diskSpaceThreshold,
        cooldownMs: 30 * 60 * 1000, // 30 minutes
        channels: this.getDefaultChannels('critical')
      },
      {
        id: 'blocking_rate_high',
        name: 'High Anti-Detection Blocking Rate',
        description: 'Anti-detection measures are being blocked frequently',
        severity: 'high',
        condition: (metrics) => metrics.business?.antiDetectionSuccessRate < (1 - config.blockingRateThreshold),
        cooldownMs: 20 * 60 * 1000, // 20 minutes
        channels: this.getDefaultChannels('high')
      },
      {
        id: 'database_connection_failed',
        name: 'Database Connection Issues',
        description: 'Database health check is failing or responding slowly',
        severity: 'critical',
        condition: () => {
          const healthStatus = monitoringService.getHealthStatuses().get('database');
          return healthStatus?.status === 'critical';
        },
        cooldownMs: 2 * 60 * 1000, // 2 minutes
        channels: this.getDefaultChannels('critical')
      },
      {
        id: 'scraping_services_degraded',
        name: 'Scraping Services Degraded',
        description: 'Scraping services are experiencing issues',
        severity: 'high',
        condition: () => {
          const healthStatus = monitoringService.getHealthStatuses().get('scraping');
          return healthStatus?.status === 'critical' || healthStatus?.status === 'degraded';
        },
        cooldownMs: 10 * 60 * 1000, // 10 minutes
        channels: this.getDefaultChannels('high')
      },
      {
        id: 'healthcare_compliance_issue',
        name: 'Healthcare Compliance Issue',
        description: 'Compliance score has dropped below acceptable threshold',
        severity: 'high',
        condition: (metrics) => metrics.business?.complianceScore < 0.95,
        cooldownMs: 60 * 60 * 1000, // 1 hour
        channels: this.getDefaultChannels('high')
      }
    ];

    logger.info('Initialized alert rules', {
      ruleCount: this.alertRules.length,
      severityBreakdown: {
        low: this.alertRules.filter(r => r.severity === 'low').length,
        medium: this.alertRules.filter(r => r.severity === 'medium').length,
        high: this.alertRules.filter(r => r.severity === 'high').length,
        critical: this.alertRules.filter(r => r.severity === 'critical').length
      }
    });
  }

  private getDefaultChannels(severity: string): AlertChannel[] {
    const channels: AlertChannel[] = [
      {
        type: 'log',
        config: { level: 'error' },
        enabled: true
      }
    ];

    // Add email for high and critical alerts
    if (severity === 'high' || severity === 'critical') {
      channels.push({
        type: 'email',
        config: {
          to: process.env.ALERT_EMAIL || 'alerts@your-domain.com',
          from: 'monitoring@your-domain.com',
          smtp: {
            host: process.env.SMTP_HOST || 'localhost',
            port: parseInt(process.env.SMTP_PORT || '587', 10),
            secure: false,
            auth: {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASS
            }
          }
        },
        enabled: !!process.env.ALERT_EMAIL
      });
    }

    // Add webhook for critical alerts
    if (severity === 'critical') {
      channels.push({
        type: 'webhook',
        config: {
          url: process.env.ALERT_WEBHOOK_URL,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${process.env.ALERT_WEBHOOK_TOKEN}`
          }
        },
        enabled: !!process.env.ALERT_WEBHOOK_URL
      });
    }

    return channels;
  }

  private startMonitoring(): void {
    this.monitoringInterval = setInterval(() => {
      this.checkAlertRules();
    }, 30000); // Check every 30 seconds

    logger.info('Alert monitoring started', {
      checkInterval: '30s',
      activeRules: this.alertRules.length
    });
  }

  private setupEventListeners(): void {
    // Listen to monitoring service events
    monitoringService.on('metricsCollected', (metrics) => {
      this.evaluateMetrics(metrics);
    });

    monitoringService.on('criticalAlert', (alertData) => {
      this.createAlert({
        id: `critical_${Date.now()}`,
        severity: 'critical',
        title: 'Critical Service Alert',
        message: `Service ${alertData.service} is in critical state`,
        source: 'monitoring',
        timestamp: new Date(),
        metadata: alertData
      });
    });

    monitoringService.on('alert', (alertData) => {
      this.createAlert({
        id: `metric_${Date.now()}`,
        severity: alertData.condition.severity,
        title: alertData.condition.description,
        message: `${alertData.condition.description}: Current value ${alertData.currentValue}, Threshold: ${alertData.condition.threshold}`,
        source: 'metrics',
        timestamp: new Date(),
        metadata: alertData
      });
    });
  }

  private checkAlertRules(): void {
    const metrics = {
      system: monitoringService.getSystemMetrics(),
      application: monitoringService.getApplicationMetrics(),
      business: monitoringService.getBusinessMetrics()
    };

    this.evaluateMetrics(metrics);
  }

  private evaluateMetrics(metrics: any): void {
    for (const rule of this.alertRules) {
      try {
        if (rule.condition(metrics)) {
          // Check cooldown period
          const lastAlert = this.lastAlertTimes.get(rule.id);
          const now = new Date();
          
          if (lastAlert && (now.getTime() - lastAlert.getTime()) < rule.cooldownMs) {
            continue; // Skip this alert due to cooldown
          }

          // Create alert
          const alert: Alert = {
            id: `${rule.id}_${Date.now()}`,
            severity: rule.severity,
            title: rule.name,
            message: rule.description,
            source: 'rule_engine',
            timestamp: now,
            metadata: {
              ruleId: rule.id,
              metrics
            }
          };

          this.createAlert(alert);
          this.lastAlertTimes.set(rule.id, now);
        }
      } catch (error) {
        logger.error(`Error evaluating alert rule ${rule.id}`, error);
      }
    }
  }

  private async createAlert(alert: Alert): Promise<void> {
    try {
      // Store active alert
      this.activeAlerts.set(alert.id, alert);

      // Create alert history
      const history: AlertHistory = {
        alert,
        actions: [{
          type: 'sent',
          timestamp: new Date()
        }]
      };
      this.alertHistory.set(alert.id, history);

      // Log alert creation
      logger.warn('Alert created', {
        id: alert.id,
        severity: alert.severity,
        title: alert.title,
        message: alert.message,
        source: alert.source,
        metadata: alert.metadata
      });

      // Send notifications through configured channels
      const rule = this.alertRules.find(r => r.id === alert.metadata?.ruleId);
      const channels = rule?.channels || this.getDefaultChannels(alert.severity);

      for (const channel of channels.filter(c => c.enabled)) {
        try {
          await this.sendAlert(alert, channel);
          history.actions.push({
            type: 'sent',
            timestamp: new Date(),
            channel: channel.type,
            details: { success: true }
          });
        } catch (error) {
          logger.error(`Failed to send alert via ${channel.type}`, error);
          history.actions.push({
            type: 'sent',
            timestamp: new Date(),
            channel: channel.type,
            details: { success: false, error: error instanceof Error ? error.message : 'Unknown error' }
          });
        }
      }

      // Emit alert event
      this.emit('alertCreated', alert);

    } catch (error) {
      logger.error('Failed to create alert', { alert, error });
    }
  }

  private async sendAlert(alert: Alert, channel: AlertChannel): Promise<void> {
    switch (channel.type) {
      case 'log':
        this.sendLogAlert(alert, channel);
        break;
      case 'email':
        await this.sendEmailAlert(alert, channel);
        break;
      case 'webhook':
        await this.sendWebhookAlert(alert, channel);
        break;
      case 'slack':
        await this.sendSlackAlert(alert, channel);
        break;
      default:
        logger.warn(`Unsupported alert channel type: ${channel.type}`);
    }
  }

  private sendLogAlert(alert: Alert, channel: AlertChannel): void {
    const logLevel = channel.config.level as string || 'warn';
    const logMessage = `ALERT [${alert.severity.toUpperCase()}]: ${alert.title} - ${alert.message}`;
    
    logger.log(logLevel, logMessage, {
      alertId: alert.id,
      severity: alert.severity,
      source: alert.source,
      timestamp: alert.timestamp,
      metadata: alert.metadata
    });
  }

  private async sendEmailAlert(alert: Alert, channel: AlertChannel): Promise<void> {
    // Email implementation would go here
    // For now, just log that we would send an email
    logger.info('Would send email alert', {
      to: channel.config.to,
      subject: `[${alert.severity.toUpperCase()}] ${alert.title}`,
      alert
    });
  }

  private async sendWebhookAlert(alert: Alert, channel: AlertChannel): Promise<void> {
    // Webhook implementation would go here
    // For now, just log that we would send a webhook
    logger.info('Would send webhook alert', {
      url: channel.config.url,
      alert
    });
  }

  private async sendSlackAlert(alert: Alert, _channel: AlertChannel): Promise<void> {
    // Slack implementation would go here
    logger.info('Would send Slack alert', { alert });
  }

  // Public API methods
  public getActiveAlerts(): Alert[] {
    return Array.from(this.activeAlerts.values());
  }

  public getAlertHistory(limit = 100): AlertHistory[] {
    return Array.from(this.alertHistory.values())
      .sort((a, b) => b.alert.timestamp.getTime() - a.alert.timestamp.getTime())
      .slice(0, limit);
  }

  public acknowledgeAlert(alertId: string, acknowledgedBy: string): boolean {
    const alert = this.activeAlerts.get(alertId);
    if (!alert) return false;

    const history = this.alertHistory.get(alertId);
    if (history) {
      history.actions.push({
        type: 'acknowledged',
        timestamp: new Date(),
        details: { acknowledgedBy }
      });
    }

    logger.info('Alert acknowledged', { alertId, acknowledgedBy });
    this.emit('alertAcknowledged', { alertId, acknowledgedBy });
    return true;
  }

  public resolveAlert(alertId: string, resolvedBy: string, resolution?: string): boolean {
    const alert = this.activeAlerts.get(alertId);
    if (!alert) return false;

    alert.resolved = new Date();
    this.activeAlerts.delete(alertId);

    const history = this.alertHistory.get(alertId);
    if (history) {
      history.actions.push({
        type: 'resolved',
        timestamp: new Date(),
        details: { resolvedBy, resolution }
      });
    }

    logger.info('Alert resolved', { alertId, resolvedBy, resolution });
    this.emit('alertResolved', { alertId, resolvedBy, resolution });
    return true;
  }

  public getAlertRule(ruleId: string): AlertRule | undefined {
    return this.alertRules.find(rule => rule.id === ruleId);
  }

  public updateAlertRule(ruleId: string, updates: Partial<AlertRule>): boolean {
    const ruleIndex = this.alertRules.findIndex(rule => rule.id === ruleId);
    if (ruleIndex === -1) return false;

    this.alertRules[ruleIndex] = { ...this.alertRules[ruleIndex], ...updates };
    logger.info('Alert rule updated', { ruleId, updates });
    return true;
  }

  public testAlert(severity: 'low' | 'medium' | 'high' | 'critical' = 'medium'): void {
    const testAlert: Alert = {
      id: `test_${Date.now()}`,
      severity,
      title: 'Test Alert',
      message: 'This is a test alert to verify the alerting system is working correctly',
      source: 'test',
      timestamp: new Date(),
      metadata: { test: true }
    };

    this.createAlert(testAlert);
    logger.info('Test alert created', { alertId: testAlert.id, severity });
  }

  public getHealthcareComplianceAlerts(): Alert[] {
    return Array.from(this.activeAlerts.values())
      .filter(alert => 
        alert.title.toLowerCase().includes('compliance') ||
        alert.title.toLowerCase().includes('audit') ||
        alert.title.toLowerCase().includes('healthcare')
      );
  }

  public stop(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
    }
    logger.info('Alerting service stopped');
  }
}

// Export singleton instance
export const alertingService = new AlertingService();
export default AlertingService;