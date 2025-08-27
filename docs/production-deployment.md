# Healthcare Lead Enricher - Production Deployment Guide

## Overview

This document provides comprehensive guidance for deploying the Healthcare Lead Enricher system in a production environment. The system is designed to meet healthcare industry compliance requirements including HIPAA guidelines, data retention policies, and audit trail requirements.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Environment Setup](#environment-setup)
3. [Configuration](#configuration)
4. [Deployment Process](#deployment-process)
5. [Monitoring & Alerting](#monitoring--alerting)
6. [Backup & Recovery](#backup--recovery)
7. [Healthcare Compliance](#healthcare-compliance)
8. [Security Considerations](#security-considerations)
9. [Troubleshooting](#troubleshooting)
10. [Maintenance](#maintenance)

## Prerequisites

### System Requirements

- **Operating System**: Ubuntu 20.04 LTS or CentOS 8+ (recommended)
- **CPU**: Minimum 4 cores, 8 cores recommended for production
- **RAM**: Minimum 8GB, 16GB recommended for production
- **Storage**: Minimum 100GB SSD, 500GB recommended for production
- **Network**: Stable internet connection with minimum 100 Mbps

### Required Software

- Docker Engine 20.10+
- Docker Compose 2.0+
- PostgreSQL 15+ (for standalone deployment)
- Redis 7+ (for caching and sessions)
- Nginx 1.20+ (for reverse proxy)
- Node.js 18+ (for development/testing)
- SSL certificate for HTTPS

### Third-Party Services

- **Google Places API**: For business information enrichment
- **Yelp API**: For additional business data
- **AWS S3**: For backup storage (optional but recommended)
- **SMTP Server**: For alerting and notifications

## Environment Setup

### 1. Server Preparation

```bash
# Update system packages
sudo apt update && sudo apt upgrade -y

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Create application directory
sudo mkdir -p /opt/lead-enricher
sudo chown $USER:$USER /opt/lead-enricher
```

### 2. Clone Repository

```bash
cd /opt/lead-enricher
git clone https://github.com/your-org/lead-enricher.git .
```

### 3. SSL Certificate Setup

```bash
# Create SSL directory
mkdir -p deployment/ssl

# Option 1: Let's Encrypt (recommended for production)
sudo apt install certbot
sudo certbot certonly --standalone -d your-domain.com
sudo cp /etc/letsencrypt/live/your-domain.com/fullchain.pem deployment/ssl/cert.pem
sudo cp /etc/letsencrypt/live/your-domain.com/privkey.pem deployment/ssl/key.pem

# Option 2: Self-signed certificate (for testing)
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout deployment/ssl/key.pem \
  -out deployment/ssl/cert.pem
```

## Configuration

### 1. Environment Variables

Create and configure the production environment file:

```bash
cp .env.production.example .env.production
```

**Required Variables:**

```bash
# Application Settings
NODE_ENV=production
PORT=3000
FRONTEND_URL=https://your-domain.com

# Database Configuration
DATABASE_URL=postgresql://username:password@localhost:5432/lead_enricher_prod
POSTGRES_PASSWORD=your-secure-postgres-password

# Security
SESSION_SECRET=your-super-secure-session-secret-key-minimum-32-chars
ENCRYPTION_KEY=your-encryption-key-for-sensitive-data-32-chars
JWT_SECRET=your-jwt-secret-key

# API Keys
GOOGLE_PLACES_API_KEY=your-google-places-api-key
YELP_API_KEY=your-yelp-api-key

# Redis Configuration
REDIS_PASSWORD=your-redis-password

# Monitoring
GRAFANA_PASSWORD=your-grafana-password

# Backup & Storage
AWS_ACCESS_KEY_ID=your-aws-access-key
AWS_SECRET_ACCESS_KEY=your-aws-secret-key
BACKUP_S3_BUCKET=your-backup-bucket-name
BACKUP_ENCRYPTION_KEY=your-backup-encryption-key

# Alerting
ALERT_EMAIL=alerts@your-domain.com
SMTP_HOST=your-smtp-server
SMTP_PORT=587
SMTP_USER=your-smtp-username
SMTP_PASS=your-smtp-password
```

### 2. Update Configuration Files

Update the following files with your domain and settings:

- `deployment/nginx.conf`: Replace `your-domain.com` with your actual domain
- `deployment/docker-compose.prod.yml`: Update environment variables
- `backend/config/production.ts`: Verify configuration settings

### 3. Healthcare Compliance Configuration

Ensure healthcare compliance settings are properly configured:

```bash
# Healthcare-specific environment variables
ENABLE_AUDIT_LOGGING=true
DATA_RETENTION_DAYS=2555  # 7 years for healthcare compliance
ENABLE_COMPLIANCE_REPORTING=true
AUDIT_LOG_ENCRYPTION=true
HEALTHCARE_COMPLIANCE_MODE=true
```

## Deployment Process

### 1. Automated Deployment

The recommended deployment method uses the automated deployment script:

```bash
# Make deployment script executable
chmod +x scripts/deploy.sh

# Run full deployment
./scripts/deploy.sh --environment production

# Run with options
./scripts/deploy.sh \
  --environment production \
  --health-url https://your-domain.com \
  --compose-file deployment/docker-compose.prod.yml
```

### 2. Manual Deployment Steps

If you need to deploy manually:

```bash
# 1. Load environment variables
export $(grep -v '^#' .env.production | xargs)

# 2. Build images
docker-compose -f deployment/docker-compose.prod.yml build

# 3. Pull external images
docker-compose -f deployment/docker-compose.prod.yml pull

# 4. Start services
docker-compose -f deployment/docker-compose.prod.yml up -d

# 5. Run database migrations
docker-compose -f deployment/docker-compose.prod.yml exec backend npx prisma migrate deploy

# 6. Verify deployment
./scripts/health-check.sh --url https://your-domain.com
```

### 3. Deployment Verification

After deployment, verify all components are working:

```bash
# Check all containers are running
docker-compose -f deployment/docker-compose.prod.yml ps

# Run comprehensive health check
./scripts/health-check.sh --url https://your-domain.com

# Check logs for any errors
docker-compose -f deployment/docker-compose.prod.yml logs --tail=50

# Test API endpoints
curl -k https://your-domain.com/health
curl -k https://your-domain.com/api/config
```

## Monitoring & Alerting

### 1. Access Monitoring Dashboard

- **Grafana**: https://your-domain.com/grafana/
  - Username: `admin`
  - Password: Set in `GRAFANA_PASSWORD` environment variable

- **Prometheus**: https://your-domain.com/prometheus/
  - Access restricted to internal networks only

### 2. Key Metrics to Monitor

**Application Metrics:**
- Processing speed (leads/hour)
- Error rates
- API response times
- Queue sizes
- Success rates

**System Metrics:**
- CPU usage
- Memory usage
- Disk usage
- Network I/O
- Database performance

**Healthcare Compliance Metrics:**
- Audit log completeness
- Data retention compliance
- Access control violations
- Backup success rates

### 3. Alert Configuration

Alerts are automatically configured for:
- Processing speed below 50 leads/hour
- Error rate exceeds 10%
- API response time > 500ms
- Memory usage > 80%
- Disk usage > 85%
- Database connection failures

## Backup & Recovery

### 1. Automated Backups

Backups are automatically scheduled via the backup service:

```bash
# Manual backup execution
./scripts/backup.sh

# Check backup status
docker-compose -f deployment/docker-compose.prod.yml logs backup

# List available backups
ls -la /var/backups/lead-enricher/
```

### 2. Backup Components

The backup system includes:
- **Database**: Full PostgreSQL dump with compression
- **Configuration**: All configuration files and environment settings
- **Logs**: Application and system logs
- **Uploads**: User-uploaded files and temporary data

### 3. Recovery Procedures

**Database Recovery:**
```bash
# Stop the application
docker-compose -f deployment/docker-compose.prod.yml down

# Restore database from backup
docker-compose -f deployment/docker-compose.prod.yml up -d database
docker-compose -f deployment/docker-compose.prod.yml exec -T database \
  psql -U postgres -d lead_enricher_prod < backup_file.sql

# Restart application
docker-compose -f deployment/docker-compose.prod.yml up -d
```

**Full System Recovery:**
```bash
# Extract backup archive
tar -xzf lead_enricher_backup_TIMESTAMP.tar.gz

# Restore configuration
cp -r backup/config/* ./

# Restore database and restart services
# Follow database recovery steps above
```

## Healthcare Compliance

### 1. Data Retention Policies

The system implements healthcare industry standard retention policies:

- **Healthcare Lead Data**: 7 years retention
- **Audit Logs**: 7 years retention
- **System Logs**: 90 days retention
- **Temporary Files**: 30 days retention

### 2. Audit Trail

All data access and modifications are logged with:
- User identification
- Timestamp with timezone
- Action performed
- Resource accessed
- IP address and user agent
- Result of the action

### 3. Compliance Reporting

Generate compliance reports:

```bash
# Generate monthly compliance report
curl -X POST "https://your-domain.com/api/compliance/report" \
  -H "Content-Type: application/json" \
  -d '{"startDate": "2024-01-01", "endDate": "2024-01-31"}'
```

### 4. Data Encryption

- **Data at Rest**: Database encryption enabled
- **Data in Transit**: HTTPS with TLS 1.2+
- **Backup Encryption**: AES-256 encryption for backups
- **Log Encryption**: Sensitive log data encrypted

## Security Considerations

### 1. Network Security

- All traffic encrypted with HTTPS
- Firewall configured to allow only necessary ports
- Internal services isolated in Docker network
- Rate limiting enabled on all endpoints

### 2. Authentication & Authorization

- Strong password policies enforced
- Session management with secure cookies
- API key rotation procedures
- Access control lists maintained

### 3. Security Headers

The following security headers are automatically applied:
- `X-Frame-Options: SAMEORIGIN`
- `X-Content-Type-Options: nosniff`
- `X-XSS-Protection: 1; mode=block`
- `Strict-Transport-Security`
- `Content-Security-Policy`

### 4. Regular Security Updates

```bash
# Update system packages monthly
sudo apt update && sudo apt upgrade -y

# Update Docker images
docker-compose -f deployment/docker-compose.prod.yml pull
docker-compose -f deployment/docker-compose.prod.yml up -d

# Review security logs
docker-compose -f deployment/docker-compose.prod.yml logs | grep -i security
```

## Troubleshooting

### 1. Common Issues

**Service Won't Start:**
```bash
# Check Docker daemon
sudo systemctl status docker

# Check logs
docker-compose -f deployment/docker-compose.prod.yml logs

# Check disk space
df -h

# Check memory usage
free -h
```

**Database Connection Issues:**
```bash
# Check database container
docker-compose -f deployment/docker-compose.prod.yml logs database

# Test database connection
docker-compose -f deployment/docker-compose.prod.yml exec database \
  psql -U postgres -d lead_enricher_prod -c "SELECT 1;"

# Check database configuration
echo $DATABASE_URL
```

**High Memory Usage:**
```bash
# Check container memory usage
docker stats

# Restart services if needed
docker-compose -f deployment/docker-compose.prod.yml restart backend

# Check for memory leaks in logs
docker-compose -f deployment/docker-compose.prod.yml logs backend | grep -i memory
```

### 2. Log Locations

- **Application Logs**: `/opt/lead-enricher/backend/logs/`
- **Nginx Logs**: Docker volume `lead-enricher-nginx-logs`
- **System Logs**: `/var/log/syslog`
- **Deployment Logs**: `/tmp/lead_enricher_deploy_*.log`

### 3. Health Check Commands

```bash
# Comprehensive health check
./scripts/health-check.sh

# Check specific service
curl -k https://your-domain.com/health/database

# Check system resources
curl -k https://your-domain.com/health/system

# Check monitoring services
curl -k https://your-domain.com/health/complete
```

## Maintenance

### 1. Regular Maintenance Tasks

**Daily:**
- Monitor system health via Grafana
- Review error logs
- Check backup completion

**Weekly:**
- Review security logs
- Update system packages
- Database maintenance

**Monthly:**
- Generate compliance reports
- Review and rotate API keys
- Update SSL certificates (if needed)
- Security audit

### 2. Scaling Considerations

**Horizontal Scaling:**
- Add multiple backend containers
- Use external Redis for session storage
- Implement database read replicas

**Vertical Scaling:**
- Increase container resource limits
- Optimize database configuration
- Add more memory/CPU to host system

### 3. Performance Optimization

```bash
# Monitor performance metrics
curl -s https://your-domain.com/api/metrics | jq

# Database optimization
docker-compose -f deployment/docker-compose.prod.yml exec database \
  psql -U postgres -d lead_enricher_prod -c "VACUUM ANALYZE;"

# Clear old logs
find /opt/lead-enricher/backend/logs/ -name "*.log" -mtime +30 -delete
```

## Support and Contact Information

For technical support and maintenance:

- **Email**: support@your-domain.com
- **Security Issues**: security@your-domain.com
- **Emergency Contact**: emergency@your-domain.com
- **Documentation**: https://docs.your-domain.com

## Compliance and Legal

This system is designed to comply with:
- Healthcare data management requirements
- SOX compliance for financial data
- General data protection regulations
- Industry-specific audit requirements

For compliance questions, contact: compliance@your-domain.com

---

**Version**: 1.0  
**Last Updated**: $(date)  
**Next Review Date**: $(date -d "+3 months")

This document should be reviewed and updated quarterly or after major system changes.