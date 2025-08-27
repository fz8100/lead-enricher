# Healthcare Lead Enricher - Monitoring & Alerting Guide

## Overview

This document provides comprehensive guidance for monitoring the Healthcare Lead Enricher system in production. The monitoring system includes real-time metrics collection, automated alerting, compliance monitoring, and performance analytics.

## Table of Contents

1. [Monitoring Architecture](#monitoring-architecture)
2. [Key Metrics](#key-metrics)
3. [Dashboards](#dashboards)
4. [Alerting](#alerting)
5. [Healthcare Compliance Monitoring](#healthcare-compliance-monitoring)
6. [Performance Monitoring](#performance-monitoring)
7. [Log Analysis](#log-analysis)
8. [Troubleshooting](#troubleshooting)

## Monitoring Architecture

### Components

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Application   │───▶│   Prometheus    │───▶│     Grafana     │
│   (Metrics)     │    │   (Collection)  │    │  (Dashboards)   │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│      Loki       │    │    Promtail     │    │   AlertManager  │
│   (Log Store)   │◀───│  (Log Shipper)  │    │   (Alerting)    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### Access URLs

- **Grafana**: https://your-domain.com/grafana/
- **Prometheus**: https://your-domain.com/prometheus/ (restricted access)
- **Alert Manager**: Internal service only

## Key Metrics

### Application Metrics

#### Processing Metrics
- **`leads_processed_total`**: Total number of leads processed
- **`leads_processed_per_hour`**: Current processing rate
- **`job_completion_rate`**: Percentage of jobs completed successfully
- **`processing_queue_size`**: Number of jobs waiting to be processed
- **`average_processing_time`**: Average time to process a single lead

#### API Metrics
- **`http_requests_total`**: Total HTTP requests by endpoint and status
- **`http_request_duration_seconds`**: Request response time distribution
- **`api_error_rate`**: Percentage of API requests resulting in errors
- **`websocket_connections_active`**: Number of active WebSocket connections

#### Business Metrics
- **`healthcare_leads_enriched`**: Number of healthcare-specific leads processed
- **`data_accuracy_score`**: Overall data accuracy percentage
- **`manual_review_rate`**: Percentage of leads requiring manual review
- **`compliance_score`**: Healthcare compliance score (0-100)

### System Metrics

#### Resource Utilization
- **`cpu_usage_percent`**: CPU utilization per container
- **`memory_usage_bytes`**: Memory consumption per container
- **`disk_usage_percent`**: Disk utilization
- **`network_io_bytes`**: Network traffic in/out

#### Database Metrics
- **`database_connections_active`**: Active database connections
- **`database_query_duration_seconds`**: Database query response times
- **`database_size_bytes`**: Database size growth
- **`backup_success_rate`**: Percentage of successful backups

#### Anti-Detection Metrics
- **`scraping_success_rate`**: Percentage of successful scraping attempts
- **`blocking_rate`**: Percentage of requests blocked by anti-bot measures
- **`request_delay_seconds`**: Average delay between requests
- **`user_agent_rotation_rate`**: Frequency of user agent changes

## Dashboards

### 1. Executive Dashboard

**URL**: https://your-domain.com/grafana/d/executive

**Key Panels**:
- Overall system health status
- Daily processing volume
- Healthcare compliance score
- Revenue impact metrics
- Critical alerts summary

**Audience**: Executives, Business Stakeholders

### 2. Operations Dashboard

**URL**: https://your-domain.com/grafana/d/operations

**Key Panels**:
- System resource utilization
- Application performance metrics
- Error rates and response times
- Active jobs and queue status
- Infrastructure health

**Audience**: DevOps, Operations Team

### 3. Healthcare Compliance Dashboard

**URL**: https://your-domain.com/grafana/d/compliance

**Key Panels**:
- Audit log completeness
- Data retention compliance
- Access control violations
- Encryption status
- Compliance score trends

**Audience**: Compliance Officers, Legal Team

### 4. Performance Analysis Dashboard

**URL**: https://your-domain.com/grafana/d/performance

**Key Panels**:
- Processing throughput trends
- API performance breakdown
- Database performance metrics
- Caching effectiveness
- Bottleneck identification

**Audience**: Developers, Performance Engineers

### 5. Security Monitoring Dashboard

**URL**: https://your-domain.com/grafana/d/security

**Key Panels**:
- Failed authentication attempts
- Suspicious access patterns
- Rate limiting violations
- Security alert history
- Vulnerability scan results

**Audience**: Security Team, IT Operations

## Alerting

### Alert Severity Levels

- **Critical**: System down, data loss risk, security breach
- **High**: Performance degradation, compliance violation, service errors
- **Medium**: Resource constraints, configuration issues, minor failures
- **Low**: Informational, maintenance reminders, optimization opportunities

### Critical Alerts

#### System Availability
```yaml
- alert: ServiceDown
  expr: up{job="lead-enricher"} == 0
  for: 2m
  severity: critical
  summary: "Lead Enricher service is down"
  description: "The Lead Enricher service has been down for more than 2 minutes"
  action_required: "Immediate investigation required"
```

#### Database Issues
```yaml
- alert: DatabaseConnectionFailure
  expr: database_connections_active == 0
  for: 1m
  severity: critical
  summary: "Database connection failure"
  description: "Unable to connect to the database"
  action_required: "Check database service and network connectivity"
```

#### Healthcare Compliance
```yaml
- alert: ComplianceViolation
  expr: compliance_score < 90
  for: 5m
  severity: high
  summary: "Healthcare compliance score below threshold"
  description: "Compliance score has dropped to {{ $value }}%"
  action_required: "Review compliance violations and take corrective action"
```

### High Priority Alerts

#### Performance Issues
```yaml
- alert: HighProcessingTime
  expr: avg_processing_time_seconds > 60
  for: 10m
  severity: high
  summary: "Processing time exceeds threshold"
  description: "Average processing time is {{ $value }} seconds"
  action_required: "Investigate performance bottlenecks"

- alert: LowProcessingRate
  expr: leads_processed_per_hour < 50
  for: 15m
  severity: high
  summary: "Processing rate below minimum threshold"
  description: "Current processing rate is {{ $value }} leads/hour"
  action_required: "Check for processing bottlenecks or service issues"
```

#### Resource Constraints
```yaml
- alert: HighMemoryUsage
  expr: memory_usage_percent > 85
  for: 5m
  severity: high
  summary: "High memory usage detected"
  description: "Memory usage is at {{ $value }}%"
  action_required: "Monitor for memory leaks or consider scaling"

- alert: DiskSpaceWarning
  expr: disk_usage_percent > 80
  for: 10m
  severity: medium
  summary: "Disk space running low"
  description: "Disk usage is at {{ $value }}%"
  action_required: "Clean up old files or expand storage"
```

### Medium Priority Alerts

#### API Performance
```yaml
- alert: HighAPIResponseTime
  expr: http_request_duration_seconds{quantile="0.95"} > 2
  for: 10m
  severity: medium
  summary: "API response time degraded"
  description: "95th percentile response time is {{ $value }} seconds"
  action_required: "Investigate API performance issues"

- alert: ElevatedErrorRate
  expr: api_error_rate > 5
  for: 5m
  severity: medium
  summary: "Elevated API error rate"
  description: "API error rate is {{ $value }}%"
  action_required: "Check application logs for error patterns"
```

### Alert Channels

#### Email Notifications
- **Recipients**: ops-team@your-domain.com, alerts@your-domain.com
- **Format**: HTML with metric details and graphs
- **Frequency**: Immediate for critical, max 1/hour for others

#### Webhook Integration
- **Endpoint**: https://your-webhook-service.com/alerts
- **Payload**: JSON with alert details and context
- **Authentication**: Bearer token authentication

#### Slack Integration
- **Channel**: #lead-enricher-alerts
- **Format**: Rich messages with action buttons
- **Escalation**: Page on-call for critical alerts

## Healthcare Compliance Monitoring

### Audit Trail Monitoring

#### Metrics
- **`audit_events_total`**: Total number of audit events
- **`audit_log_completeness`**: Percentage of complete audit entries
- **`unauthorized_access_attempts`**: Failed access attempts
- **`data_access_violations`**: Access control violations

#### Dashboard Panels
- Audit event timeline
- Data access patterns
- User activity heatmap
- Compliance violation summary

### Data Retention Monitoring

#### Metrics
- **`data_retention_compliance_score`**: Overall retention compliance
- **`expired_data_count`**: Amount of data past retention period
- **`backup_age_days`**: Age of latest backups
- **`archive_success_rate`**: Percentage of successful archives

#### Automated Checks
- Daily scan for data exceeding retention period
- Weekly backup integrity verification
- Monthly compliance report generation
- Quarterly retention policy review

### Access Control Monitoring

#### Metrics
- **`failed_login_attempts`**: Authentication failures
- **`privilege_escalation_attempts`**: Unauthorized access attempts
- **`session_anomalies`**: Unusual session patterns
- **`access_policy_violations`**: Policy compliance violations

#### Real-time Monitoring
- Suspicious access pattern detection
- Geographic access anomaly detection
- Concurrent session monitoring
- Privilege usage tracking

## Performance Monitoring

### Application Performance

#### Key Performance Indicators (KPIs)
- **Throughput**: Leads processed per hour (target: >100)
- **Latency**: Average API response time (target: <500ms)
- **Availability**: System uptime (target: 99.5%)
- **Accuracy**: Data enrichment accuracy (target: >90%)

#### Performance Benchmarks
- **Database Query Time**: <100ms for 95th percentile
- **File Processing**: <30 seconds per 1000 records
- **Memory Usage**: <4GB per container under normal load
- **CPU Usage**: <70% average across all containers

### Capacity Planning

#### Growth Metrics
- **Storage Growth Rate**: GB per month
- **Processing Volume Trend**: Leads per day over time
- **Resource Utilization Trend**: CPU/memory usage patterns
- **API Traffic Growth**: Requests per second trends

#### Scaling Triggers
- **Scale Up**: CPU >80% for 30+ minutes
- **Scale Out**: Processing queue >500 jobs for 15+ minutes
- **Database Scaling**: Query time >500ms for 95th percentile
- **Storage Expansion**: Disk usage >75%

## Log Analysis

### Log Categories

#### Application Logs
- **Location**: `/opt/lead-enricher/backend/logs/combined.log`
- **Format**: Structured JSON with timestamps
- **Retention**: 90 days
- **Analysis**: Error patterns, performance trends

#### Audit Logs
- **Location**: `/opt/lead-enricher/backend/logs/audit.log`
- **Format**: Structured JSON with healthcare compliance fields
- **Retention**: 7 years (healthcare requirement)
- **Analysis**: Compliance violations, access patterns

#### Security Logs
- **Location**: `/opt/lead-enricher/backend/logs/security.log`
- **Format**: Structured JSON with security context
- **Retention**: 1 year
- **Analysis**: Attack patterns, vulnerability attempts

#### Performance Logs
- **Location**: `/opt/lead-enricher/backend/logs/performance.log`
- **Format**: Structured JSON with timing data
- **Retention**: 30 days
- **Analysis**: Bottlenecks, optimization opportunities

### Log Queries

#### Common Loki Queries

**Error Rate Analysis**:
```logql
sum(rate({container="lead-enricher-backend"} |= "ERROR" [5m])) by (level)
```

**Processing Performance**:
```logql
{container="lead-enricher-backend"} |= "Job Completed" | json | avg_over_time(duration[1h])
```

**Healthcare Data Access**:
```logql
{container="lead-enricher-backend"} |= "healthcare_data" | json | count_over_time(action[1d])
```

**Security Events**:
```logql
{container="lead-enricher-backend"} |= "security" | json | 
  rate(severity="high" or severity="critical" [1h])
```

### Log Aggregation Rules

#### Error Aggregation
```yaml
rule: error_rate_by_endpoint
expr: |
  sum(rate({container="lead-enricher-backend"} |= "ERROR" [5m])) 
  by (endpoint)
interval: 30s
```

#### Compliance Aggregation
```yaml
rule: compliance_events_by_type
expr: |
  sum(rate({container="lead-enricher-backend"} |= "compliance" [1h])) 
  by (compliance_type)
interval: 5m
```

## Troubleshooting

### Common Monitoring Issues

#### Missing Metrics
**Problem**: Metrics not appearing in Grafana
**Solution**:
```bash
# Check Prometheus targets
curl http://localhost:9090/api/v1/targets

# Verify application metrics endpoint
curl http://localhost:3000/metrics

# Check Prometheus configuration
docker-compose -f deployment/docker-compose.prod.yml logs prometheus
```

#### Alert Not Firing
**Problem**: Expected alerts not triggering
**Solution**:
```bash
# Verify alert rules
curl http://localhost:9090/api/v1/rules

# Check alert manager status
curl http://localhost:9093/api/v1/status

# Test alert rule manually in Prometheus UI
```

#### Log Ingestion Issues
**Problem**: Logs not appearing in Grafana
**Solution**:
```bash
# Check Promtail status
docker-compose -f deployment/docker-compose.prod.yml logs promtail

# Verify Loki connectivity
curl http://localhost:3100/ready

# Check log file permissions
ls -la /opt/lead-enricher/backend/logs/
```

### Performance Troubleshooting

#### High Resource Usage
1. **Identify Resource Hog**:
   ```bash
   docker stats
   ```

2. **Analyze Container Logs**:
   ```bash
   docker-compose logs --tail=100 backend
   ```

3. **Check Metric Trends**:
   - Review CPU/memory trends in Grafana
   - Identify usage spikes and patterns
   - Correlate with application events

#### Slow Processing
1. **Check Processing Queue**:
   ```bash
   curl -s https://your-domain.com/api/jobs | jq '.activeJobs'
   ```

2. **Analyze Database Performance**:
   ```bash
   curl -s https://your-domain.com/health/database | jq '.queryTime'
   ```

3. **Review Anti-Detection Delays**:
   - Check request delay settings
   - Monitor blocking rates
   - Adjust scraping parameters

### Health Check Failures

#### Service Health Issues
```bash
# Run comprehensive health check
./scripts/health-check.sh

# Check specific service health
curl -k https://your-domain.com/health/api
curl -k https://your-domain.com/health/database
curl -k https://your-domain.com/health/scraping
```

#### Database Connectivity
```bash
# Test database connection
docker-compose -f deployment/docker-compose.prod.yml exec backend \
  npx prisma db pull

# Check database logs
docker-compose -f deployment/docker-compose.prod.yml logs database
```

### Best Practices

1. **Regular Monitoring Reviews**:
   - Daily: Check critical alerts and system health
   - Weekly: Review performance trends and capacity
   - Monthly: Analyze compliance reports and security logs

2. **Alert Fatigue Prevention**:
   - Set appropriate thresholds based on historical data
   - Group related alerts to reduce noise
   - Regularly review and tune alert rules

3. **Proactive Monitoring**:
   - Set up predictive alerts for capacity planning
   - Monitor business metrics alongside technical metrics
   - Establish baseline performance benchmarks

4. **Documentation Maintenance**:
   - Keep runbooks updated for common issues
   - Document alert response procedures
   - Maintain escalation contact lists

---

**Version**: 1.0  
**Last Updated**: $(date)  
**Next Review**: $(date -d "+1 month")

For monitoring support: monitoring@your-domain.com