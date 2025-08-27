# Healthcare Lead Enricher - Production Troubleshooting Guide

## Overview

This document provides comprehensive troubleshooting procedures for the Healthcare Lead Enricher system in production. It covers common issues, diagnostic procedures, resolution steps, and escalation processes.

## Table of Contents

1. [Quick Reference](#quick-reference)
2. [System Diagnostics](#system-diagnostics)
3. [Application Issues](#application-issues)
4. [Database Problems](#database-problems)
5. [Performance Issues](#performance-issues)
6. [Security & Compliance Issues](#security--compliance-issues)
7. [Infrastructure Problems](#infrastructure-problems)
8. [Monitoring & Alerting Issues](#monitoring--alerting-issues)
9. [Recovery Procedures](#recovery-procedures)
10. [Escalation Process](#escalation-process)

## Quick Reference

### Emergency Contacts
- **Operations Team**: ops@your-domain.com, +1-555-OPS-TEAM
- **On-Call Engineer**: +1-555-ON-CALL (24/7)
- **Security Team**: security@your-domain.com
- **Compliance Officer**: compliance@your-domain.com

### Critical Commands
```bash
# System health check
./scripts/health-check.sh --url https://your-domain.com

# View service status
docker-compose -f deployment/docker-compose.prod.yml ps

# Check logs
docker-compose -f deployment/docker-compose.prod.yml logs --tail=50

# Emergency restart
docker-compose -f deployment/docker-compose.prod.yml restart

# Emergency backup
./scripts/backup.sh --emergency
```

### Service URLs
- **Main Application**: https://your-domain.com
- **Health Check**: https://your-domain.com/health
- **API Status**: https://your-domain.com/api
- **Monitoring**: https://your-domain.com/grafana/

## System Diagnostics

### 1. Initial Assessment

#### System Health Overview
```bash
#!/bin/bash
echo "=== Healthcare Lead Enricher System Status ==="
echo "Timestamp: $(date)"
echo "Hostname: $(hostname)"
echo "Uptime: $(uptime)"
echo ""

# Check Docker status
echo "=== Docker Status ==="
docker version --format 'Version: {{.Server.Version}}'
docker system info --format 'Containers: {{.ContainersRunning}}/{{.Containers}}'
echo ""

# Check service status
echo "=== Service Status ==="
docker-compose -f deployment/docker-compose.prod.yml ps
echo ""

# Check system resources
echo "=== System Resources ==="
echo "Memory Usage:"
free -h
echo ""
echo "Disk Usage:"
df -h
echo ""
echo "CPU Load:"
uptime | awk '{print $10 $11 $12}'
```

#### Quick Health Check
```bash
# Run automated health check
./scripts/health-check.sh

# Check specific service health
curl -s https://your-domain.com/health/api | jq
curl -s https://your-domain.com/health/database | jq
curl -s https://your-domain.com/health/system | jq
```

### 2. Log Analysis

#### Centralized Log Viewing
```bash
# View all service logs
docker-compose -f deployment/docker-compose.prod.yml logs --tail=100

# View specific service logs
docker-compose -f deployment/docker-compose.prod.yml logs backend --tail=50
docker-compose -f deployment/docker-compose.prod.yml logs database --tail=50
docker-compose -f deployment/docker-compose.prod.yml logs nginx --tail=50

# Follow logs in real-time
docker-compose -f deployment/docker-compose.prod.yml logs -f backend
```

#### Error Log Analysis
```bash
# Find recent errors
docker-compose -f deployment/docker-compose.prod.yml logs | grep -i error | tail -20

# Find critical issues
docker-compose -f deployment/docker-compose.prod.yml logs | grep -E "(CRITICAL|FATAL|ERROR)" | tail -10

# Application-specific error patterns
docker-compose -f deployment/docker-compose.prod.yml logs backend | \
  grep -E "(500|timeout|failed|exception)" | tail -20
```

### 3. Network Diagnostics

#### Connectivity Tests
```bash
# Test external connectivity
curl -I https://google.com
curl -I https://places.googleapis.com

# Test internal service connectivity
curl -I http://localhost:3000/health
curl -I http://localhost:9090/-/healthy  # Prometheus
curl -I http://localhost:3001/login     # Grafana

# Test database connectivity
docker-compose -f deployment/docker-compose.prod.yml exec backend \
  node -e "
    const { PrismaClient } = require('@prisma/client');
    const prisma = new PrismaClient();
    prisma.\$queryRaw\`SELECT 1\`.then(() => {
      console.log('Database connection: OK');
      process.exit(0);
    }).catch(err => {
      console.log('Database connection: FAILED');
      console.log(err.message);
      process.exit(1);
    });
  "
```

## Application Issues

### 1. Service Won't Start

#### Symptoms
- Container exits immediately
- Health checks fail
- Service unreachable

#### Diagnostic Steps
```bash
# Check container status
docker-compose -f deployment/docker-compose.prod.yml ps

# View container logs for startup errors
docker-compose -f deployment/docker-compose.prod.yml logs backend

# Check environment variables
docker-compose -f deployment/docker-compose.prod.yml exec backend env | grep -E "(NODE_ENV|DATABASE_URL|PORT)"

# Verify configuration files
docker-compose -f deployment/docker-compose.prod.yml exec backend ls -la /app/config/
```

#### Common Causes & Solutions

**Missing Environment Variables**:
```bash
# Check .env.production file
ls -la .env.production
grep -E "(DATABASE_URL|GOOGLE_PLACES_API_KEY)" .env.production

# Solution: Update missing environment variables
vim .env.production
docker-compose -f deployment/docker-compose.prod.yml restart backend
```

**Database Connection Issues**:
```bash
# Check database service status
docker-compose -f deployment/docker-compose.prod.yml logs database

# Test database connection
docker-compose -f deployment/docker-compose.prod.yml exec database \
  psql -U postgres -d lead_enricher_prod -c "SELECT 1;"

# Solution: Restart database or fix connection string
docker-compose -f deployment/docker-compose.prod.yml restart database
```

**Port Conflicts**:
```bash
# Check what's using the ports
sudo netstat -tlnp | grep -E "(3000|5432|6379)"
sudo lsof -i :3000

# Solution: Stop conflicting services or change ports
sudo systemctl stop conflicting-service
```

### 2. High Error Rates

#### Symptoms
- Increased 500 errors
- Failed job processing
- API timeouts

#### Diagnostic Steps
```bash
# Check error rates in logs
docker-compose -f deployment/docker-compose.prod.yml logs backend | \
  grep -c "ERROR" && echo "Recent errors found"

# Check API error responses
curl -s https://your-domain.com/api/jobs | jq '.error // "No error"'

# Monitor real-time errors
docker-compose -f deployment/docker-compose.prod.yml logs -f backend | grep -i error
```

#### Common Solutions

**Memory Issues**:
```bash
# Check memory usage
docker stats --no-stream

# If memory usage > 80%, restart service
docker-compose -f deployment/docker-compose.prod.yml restart backend

# Increase memory limits in docker-compose file if needed
```

**API Rate Limiting**:
```bash
# Check for rate limiting errors
docker-compose -f deployment/docker-compose.prod.yml logs backend | grep -i "rate limit"

# Temporary solution: Restart to reset rate limits
docker-compose -f deployment/docker-compose.prod.yml restart backend

# Long-term: Review and adjust rate limiting configuration
```

### 3. Processing Queue Issues

#### Symptoms
- Jobs stuck in processing
- Long queue times
- No job progress

#### Diagnostic Steps
```bash
# Check queue status
curl -s https://your-domain.com/api/jobs | jq '.stats'

# Check for stuck jobs
curl -s https://your-domain.com/api/jobs?status=processing | jq '.jobs[] | {id, createdAt, status}'

# Check processor logs
docker-compose -f deployment/docker-compose.prod.yml logs backend | grep -i "processor"
```

#### Solutions
```bash
# Restart job processor
docker-compose -f deployment/docker-compose.prod.yml restart backend

# Clear stuck jobs (if safe to do so)
curl -X POST "https://your-domain.com/api/jobs/clear-stuck" \
  -H "Content-Type: application/json"

# Scale processing (add more workers)
docker-compose -f deployment/docker-compose.prod.yml scale backend=2
```

## Database Problems

### 1. Connection Issues

#### Symptoms
- "Connection refused" errors
- Database timeouts
- Query failures

#### Diagnostic Steps
```bash
# Check database container status
docker-compose -f deployment/docker-compose.prod.yml ps database

# Test database connectivity
docker-compose -f deployment/docker-compose.prod.yml exec database \
  psql -U postgres -l

# Check database logs
docker-compose -f deployment/docker-compose.prod.yml logs database --tail=50

# Monitor database connections
docker-compose -f deployment/docker-compose.prod.yml exec database \
  psql -U postgres -d lead_enricher_prod -c "SELECT count(*) FROM pg_stat_activity;"
```

#### Solutions

**Database Service Down**:
```bash
# Restart database service
docker-compose -f deployment/docker-compose.prod.yml restart database

# If restart fails, check disk space
df -h

# Check database volume
docker volume inspect lead-enricher-postgres-data
```

**Connection Pool Exhaustion**:
```bash
# Check active connections
docker-compose -f deployment/docker-compose.prod.yml exec database \
  psql -U postgres -d lead_enricher_prod -c \
  "SELECT state, count(*) FROM pg_stat_activity GROUP BY state;"

# Solution: Restart application to reset connection pool
docker-compose -f deployment/docker-compose.prod.yml restart backend
```

### 2. Performance Issues

#### Symptoms
- Slow queries
- High database CPU
- Query timeouts

#### Diagnostic Steps
```bash
# Check slow queries
docker-compose -f deployment/docker-compose.prod.yml exec database \
  psql -U postgres -d lead_enricher_prod -c \
  "SELECT query, mean_time, calls FROM pg_stat_statements ORDER BY mean_time DESC LIMIT 10;"

# Check database performance
curl -s https://your-domain.com/health/database | jq '.queryTime'

# Monitor database stats
docker-compose -f deployment/docker-compose.prod.yml exec database \
  psql -U postgres -d lead_enricher_prod -c \
  "SELECT schemaname, tablename, n_tup_ins, n_tup_upd, n_tup_del FROM pg_stat_user_tables;"
```

#### Solutions

**Database Maintenance**:
```bash
# Run VACUUM ANALYZE
docker-compose -f deployment/docker-compose.prod.yml exec database \
  psql -U postgres -d lead_enricher_prod -c "VACUUM ANALYZE;"

# Update table statistics
docker-compose -f deployment/docker-compose.prod.yml exec database \
  psql -U postgres -d lead_enricher_prod -c "ANALYZE;"
```

**Index Optimization**:
```bash
# Check for missing indexes
docker-compose -f deployment/docker-compose.prod.yml exec database \
  psql -U postgres -d lead_enricher_prod -c \
  "SELECT * FROM pg_stat_user_tables WHERE idx_scan < seq_scan;"

# Create indexes as needed (example)
# docker-compose -f deployment/docker-compose.prod.yml exec database \
#   psql -U postgres -d lead_enricher_prod -c \
#   "CREATE INDEX CONCURRENTLY idx_jobs_status ON jobs(status);"
```

### 3. Data Corruption

#### Symptoms
- Database integrity errors
- Inconsistent data
- Backup restore failures

#### Diagnostic Steps
```bash
# Check database integrity
docker-compose -f deployment/docker-compose.prod.yml exec database \
  psql -U postgres -d lead_enricher_prod -c "SELECT pg_database_size('lead_enricher_prod');"

# Verify table integrity
docker-compose -f deployment/docker-compose.prod.yml exec database \
  psql -U postgres -d lead_enricher_prod -c \
  "SELECT schemaname, tablename, n_tup_ins, n_tup_del FROM pg_stat_user_tables;"
```

#### Recovery Actions
```bash
# Emergency backup
./scripts/backup.sh --emergency --database-only

# Restore from latest backup if corruption is severe
./scripts/restore-database.sh --latest-backup

# Contact DBA or escalate to Level 3 support
```

## Performance Issues

### 1. High CPU Usage

#### Symptoms
- System slowness
- High load averages
- Application timeouts

#### Diagnostic Steps
```bash
# Check CPU usage by container
docker stats --no-stream

# Check system load
uptime
top -b -n 1 | head -20

# Identify CPU-intensive processes
docker-compose -f deployment/docker-compose.prod.yml exec backend \
  top -b -n 1 | head -10
```

#### Solutions

**Scale Services**:
```bash
# Add more backend instances
docker-compose -f deployment/docker-compose.prod.yml scale backend=3

# Monitor scaling effect
docker stats --no-stream
```

**Optimize Processing**:
```bash
# Reduce concurrent processing
# Update environment variables
echo "MAX_CONCURRENT_JOBS=2" >> .env.production
docker-compose -f deployment/docker-compose.prod.yml restart backend
```

### 2. Memory Issues

#### Symptoms
- Out of memory errors
- Container restarts
- System swapping

#### Diagnostic Steps
```bash
# Check memory usage
free -h
docker stats --no-stream

# Check for memory leaks
docker-compose -f deployment/docker-compose.prod.yml logs backend | grep -i "memory\|heap\|oom"

# Monitor memory trends
watch 'docker stats --no-stream | grep backend'
```

#### Solutions

**Increase Memory Limits**:
```yaml
# Update docker-compose.prod.yml
services:
  backend:
    deploy:
      resources:
        limits:
          memory: 4G  # Increase from 2G
```

**Restart Services**:
```bash
# Restart to clear memory
docker-compose -f deployment/docker-compose.prod.yml restart backend

# If issue persists, restart all services
docker-compose -f deployment/docker-compose.prod.yml restart
```

### 3. Storage Issues

#### Symptoms
- Disk space warnings
- Write failures
- Backup failures

#### Diagnostic Steps
```bash
# Check disk usage
df -h

# Check largest files
find /opt/lead-enricher -type f -size +100M -ls

# Check log file sizes
ls -lh /opt/lead-enricher/backend/logs/

# Check Docker volumes
docker system df
```

#### Solutions

**Clean Up Logs**:
```bash
# Rotate old logs
find /opt/lead-enricher/backend/logs/ -name "*.log" -mtime +30 -delete

# Clean Docker system
docker system prune -f
docker volume prune -f
```

**Expand Storage**:
```bash
# Add disk space (varies by cloud provider)
# Example for AWS EBS:
# aws ec2 modify-volume --volume-id vol-xxx --size 200

# Resize filesystem after expanding volume
sudo resize2fs /dev/xvda1
```

## Security & Compliance Issues

### 1. Authentication Failures

#### Symptoms
- High failed login attempts
- Unauthorized access warnings
- Session issues

#### Diagnostic Steps
```bash
# Check authentication logs
docker-compose -f deployment/docker-compose.prod.yml logs backend | grep -i "auth\|login\|session"

# Check for brute force attempts
docker-compose -f deployment/docker-compose.prod.yml logs nginx | grep -E "(401|403)" | tail -20

# Monitor real-time auth attempts
docker-compose -f deployment/docker-compose.prod.yml logs -f nginx | grep -E "(POST /api/auth)"
```

#### Response Actions
```bash
# Check rate limiting status
curl -I https://your-domain.com/api/auth/login

# Block suspicious IPs (temporary)
# Add to nginx configuration or use fail2ban

# Reset user sessions if compromised
# curl -X POST "https://your-domain.com/api/auth/reset-sessions"
```

### 2. Compliance Violations

#### Symptoms
- Compliance score drops
- Audit trail gaps
- Data retention violations

#### Diagnostic Steps
```bash
# Check compliance status
curl -s https://your-domain.com/api/compliance/status | jq

# Review audit logs
docker-compose -f deployment/docker-compose.prod.yml logs backend | grep -i "audit\|compliance"

# Check data retention
./scripts/check-data-retention.sh
```

#### Immediate Actions
```bash
# Generate compliance report
curl -X POST "https://your-domain.com/api/compliance/report" \
  -H "Content-Type: application/json" \
  -d '{"urgentReview": true}'

# Notify compliance team
echo "Compliance violation detected at $(date)" | \
  mail -s "URGENT: Compliance Alert" compliance@your-domain.com

# Escalate to Level 3 support
```

### 3. Data Breach Response

#### Immediate Response (First 30 minutes)
```bash
# 1. Isolate affected systems
docker-compose -f deployment/docker-compose.prod.yml down

# 2. Preserve evidence
./scripts/backup.sh --emergency --forensic-mode

# 3. Notify security team
echo "SECURITY INCIDENT: Potential data breach at $(date)" | \
  mail -s "CRITICAL: Security Incident" security@your-domain.com

# 4. Document incident
echo "$(date): Security incident detected" >> /var/log/security-incidents.log
```

#### Follow-up Actions (30+ minutes)
1. Contact legal and compliance teams
2. Prepare breach notification documents
3. Coordinate with law enforcement if required
4. Begin forensic analysis
5. Implement containment measures

## Infrastructure Problems

### 1. Docker Issues

#### Container Won't Start
```bash
# Check container status
docker-compose -f deployment/docker-compose.prod.yml ps

# View container logs
docker logs <container_id>

# Check resource constraints
docker inspect <container_id> | grep -A 5 -B 5 "Memory\|Cpu"

# Restart container
docker-compose -f deployment/docker-compose.prod.yml restart <service>
```

#### Docker Daemon Issues
```bash
# Check Docker daemon status
sudo systemctl status docker

# Restart Docker daemon
sudo systemctl restart docker

# Check Docker logs
sudo journalctl -u docker.service -f
```

### 2. Network Issues

#### Port Binding Problems
```bash
# Check port usage
sudo netstat -tlnp | grep -E "(3000|5432|6379|80|443)"

# Kill processes using required ports
sudo lsof -ti:3000 | xargs kill -9

# Update port mappings if needed
vim deployment/docker-compose.prod.yml
```

#### SSL Certificate Issues
```bash
# Check certificate expiry
openssl x509 -in deployment/ssl/cert.pem -text -noout | grep -A 2 "Validity"

# Test SSL configuration
curl -I https://your-domain.com

# Renew certificates (Let's Encrypt)
sudo certbot renew
sudo cp /etc/letsencrypt/live/your-domain.com/* deployment/ssl/
docker-compose -f deployment/docker-compose.prod.yml restart nginx
```

### 3. Load Balancer Issues

#### Nginx Configuration Problems
```bash
# Test nginx configuration
docker-compose -f deployment/docker-compose.prod.yml exec nginx nginx -t

# Check nginx logs
docker-compose -f deployment/docker-compose.prod.yml logs nginx --tail=50

# Reload nginx configuration
docker-compose -f deployment/docker-compose.prod.yml exec nginx nginx -s reload
```

#### Upstream Backend Issues
```bash
# Check backend health
curl -I http://localhost:3000/health

# Test direct backend connection
docker-compose -f deployment/docker-compose.prod.yml exec nginx \
  curl -I http://backend:3000/health

# Update upstream configuration if needed
vim deployment/nginx.conf
```

## Monitoring & Alerting Issues

### 1. Missing Metrics

#### Prometheus Issues
```bash
# Check Prometheus status
curl http://localhost:9090/-/healthy

# Check targets status
curl http://localhost:9090/api/v1/targets | jq '.data.activeTargets[] | select(.health != "up")'

# Restart Prometheus
docker-compose -f deployment/docker-compose.prod.yml restart prometheus
```

#### Application Metrics Missing
```bash
# Check metrics endpoint
curl http://localhost:3000/metrics

# Verify metrics in Prometheus
curl 'http://localhost:9090/api/v1/query?query=up{job="lead-enricher"}'

# Restart application if metrics are stale
docker-compose -f deployment/docker-compose.prod.yml restart backend
```

### 2. Grafana Dashboard Issues

#### Dashboard Not Loading
```bash
# Check Grafana status
curl -I http://localhost:3001/login

# Check Grafana logs
docker-compose -f deployment/docker-compose.prod.yml logs grafana --tail=50

# Reset Grafana admin password
docker-compose -f deployment/docker-compose.prod.yml exec grafana \
  grafana-cli admin reset-admin-password newpassword
```

#### Data Source Connection Issues
```bash
# Test Prometheus connection from Grafana
curl -H "Authorization: Bearer <grafana-token>" \
  "http://localhost:3001/api/datasources/proxy/1/api/v1/query?query=up"

# Update data source configuration if needed
# Access Grafana UI -> Configuration -> Data Sources
```

### 3. Alert Manager Problems

#### Alerts Not Firing
```bash
# Check AlertManager status
curl http://localhost:9093/api/v1/status

# Check alert rules in Prometheus
curl http://localhost:9090/api/v1/rules

# Test alert rule manually
curl 'http://localhost:9090/api/v1/query?query=up{job="lead-enricher"} == 0'
```

#### Notification Issues
```bash
# Check AlertManager configuration
curl http://localhost:9093/api/v1/config

# Test email notification
# Update SMTP settings in AlertManager configuration
# Restart AlertManager
docker-compose -f deployment/docker-compose.prod.yml restart alertmanager
```

## Recovery Procedures

### 1. Service Recovery

#### Single Service Failure
```bash
# Identify failed service
docker-compose -f deployment/docker-compose.prod.yml ps

# Restart specific service
docker-compose -f deployment/docker-compose.prod.yml restart <service>

# Monitor recovery
./scripts/health-check.sh
```

#### Multiple Service Failure
```bash
# Stop all services
docker-compose -f deployment/docker-compose.prod.yml down

# Start services in dependency order
docker-compose -f deployment/docker-compose.prod.yml up -d database
sleep 30
docker-compose -f deployment/docker-compose.prod.yml up -d redis
sleep 10
docker-compose -f deployment/docker-compose.prod.yml up -d backend
sleep 20
docker-compose -f deployment/docker-compose.prod.yml up -d nginx

# Verify all services are healthy
./scripts/health-check.sh
```

### 2. Data Recovery

#### Database Recovery
```bash
# Stop application services
docker-compose -f deployment/docker-compose.prod.yml down

# Start database only
docker-compose -f deployment/docker-compose.prod.yml up -d database

# Restore from backup
./scripts/restore-database.sh --latest-backup

# Start remaining services
docker-compose -f deployment/docker-compose.prod.yml up -d
```

#### Configuration Recovery
```bash
# Restore configuration from backup
./scripts/restore-config.sh --backup-date=today

# Apply configuration
docker-compose -f deployment/docker-compose.prod.yml restart
```

### 3. Full System Recovery

#### Complete System Rebuild
```bash
# 1. Backup current state
./scripts/backup.sh --emergency

# 2. Stop all services
docker-compose -f deployment/docker-compose.prod.yml down -v

# 3. Clean up containers and volumes
docker system prune -a -f
docker volume prune -f

# 4. Redeploy from scratch
./scripts/deploy.sh --environment production --skip-backup

# 5. Restore data from backups
./scripts/restore-database.sh --latest-backup
```

## Escalation Process

### Level 1: Operations Team (0-30 minutes)
- **Contact**: ops@your-domain.com
- **Responsibilities**: 
  - Initial diagnosis and basic troubleshooting
  - Service restarts and basic recovery
  - Monitoring and log analysis
- **Escalation Criteria**: Issue not resolved within 30 minutes

### Level 2: Engineering Team (30-60 minutes)
- **Contact**: engineering@your-domain.com
- **Responsibilities**:
  - Complex troubleshooting
  - Code-level debugging
  - Configuration changes
  - Performance optimization
- **Escalation Criteria**: System-wide failure or security incident

### Level 3: Management & Compliance (1-2 hours)
- **Contact**: management@your-domain.com, compliance@your-domain.com
- **Responsibilities**:
  - Business impact assessment
  - Customer communication
  - Compliance violation handling
  - Resource allocation decisions
- **Escalation Criteria**: Data breach or major compliance violation

### Level 4: Executive Team (2+ hours)
- **Contact**: exec@your-domain.com
- **Responsibilities**:
  - Strategic decisions
  - External communications
  - Legal and regulatory notifications
  - Crisis management

### Emergency Escalation

For immediate critical issues:
1. **Call**: +1-555-ON-CALL (24/7 hotline)
2. **Email**: emergency@your-domain.com
3. **Slack**: #emergency-response channel

### Documentation Requirements

For all incidents:
1. **Initial Report**: Document within 15 minutes
2. **Hourly Updates**: Progress reports every hour
3. **Resolution Report**: Full post-mortem within 24 hours
4. **Lessons Learned**: Process improvements within 48 hours

---

**Version**: 1.0  
**Last Updated**: $(date)  
**Next Review**: $(date -d "+1 month")  
**Emergency Contact**: +1-555-ON-CALL

This document should be accessible to all operations team members and reviewed monthly for accuracy and completeness.