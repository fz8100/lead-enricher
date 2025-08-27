# Healthcare Lead Enricher - Backup & Recovery Procedures

## Overview

This document outlines comprehensive backup and recovery procedures for the Healthcare Lead Enricher system, designed to meet healthcare industry compliance requirements including 7-year data retention, disaster recovery, and business continuity planning.

## Table of Contents

1. [Backup Strategy](#backup-strategy)
2. [Backup Components](#backup-components)
3. [Automated Backup Procedures](#automated-backup-procedures)
4. [Manual Backup Procedures](#manual-backup-procedures)
5. [Recovery Procedures](#recovery-procedures)
6. [Disaster Recovery](#disaster-recovery)
7. [Healthcare Compliance](#healthcare-compliance)
8. [Testing & Validation](#testing--validation)
9. [Monitoring & Alerting](#monitoring--alerting)

## Backup Strategy

### Backup Principles

1. **3-2-1 Rule**: 3 copies of data, 2 different media types, 1 offsite
2. **Healthcare Compliance**: 7-year retention for healthcare data
3. **Encryption**: All backups encrypted at rest and in transit
4. **Automation**: Fully automated with manual override capability
5. **Testing**: Regular restore testing to ensure backup integrity

### Backup Types

#### Full Backups
- **Frequency**: Daily at 2:00 AM UTC
- **Components**: Complete system state including database, configuration, logs
- **Retention**: 30 days local, 7 years cloud (healthcare data)
- **Size**: ~2-5 GB (varies with data volume)

#### Incremental Backups
- **Frequency**: Every 4 hours
- **Components**: Changed files and database transactions
- **Retention**: 7 days local
- **Size**: ~100-500 MB (varies with activity)

#### Transaction Log Backups
- **Frequency**: Every 15 minutes
- **Components**: Database transaction logs only
- **Retention**: 24 hours
- **Size**: ~10-50 MB

## Backup Components

### 1. Database Backups

#### PostgreSQL Database
- **Method**: pg_dump with custom format
- **Compression**: gzip level 9
- **Encryption**: AES-256
- **Consistency**: Point-in-time consistent backups

#### Backup Content
```sql
-- Tables included in backup
- jobs (job definitions and status)
- job_results (processed lead data)
- configurations (system settings)
- audit_logs (compliance audit trail)
- user_sessions (user activity data)
```

#### Backup Command
```bash
pg_dump \
  --host=$DB_HOST \
  --port=$DB_PORT \
  --username=$DB_USER \
  --dbname=$DB_NAME \
  --format=custom \
  --compress=9 \
  --verbose \
  --file="database_backup_$(date +%Y%m%d_%H%M%S).backup"
```

### 2. Configuration Backups

#### Files Included
- Environment configuration files (`.env.production`)
- Application configuration (`backend/config/`)
- Nginx configuration (`deployment/nginx.conf`)
- Docker Compose files (`deployment/docker-compose.prod.yml`)
- SSL certificates and keys
- Monitoring configuration

#### Exclusions
- API keys and secrets (stored separately in secrets manager)
- Temporary files and caches
- Log files (backed up separately)

### 3. Application Logs

#### Log Types
- **Application Logs**: Combined application output
- **Audit Logs**: Healthcare compliance audit trail (7-year retention)
- **Security Logs**: Security events and access logs
- **Performance Logs**: Performance metrics and timing data

#### Log Backup Structure
```
logs/
├── application/
│   ├── combined_YYYY-MM-DD.log.gz
│   └── error_YYYY-MM-DD.log.gz
├── audit/
│   ├── audit_YYYY-MM-DD.log.gz (encrypted)
│   └── compliance_YYYY-MM-DD.log.gz (encrypted)
└── security/
    └── security_YYYY-MM-DD.log.gz
```

### 4. User Data & Uploads

#### Included Content
- Uploaded CSV files (original and processed)
- Export files and reports
- Temporary processing files
- User-generated content

#### File Organization
```
uploads/
├── jobs/
│   ├── YYYY/MM/DD/
│   │   ├── job_ID_input.csv
│   │   └── job_ID_output.csv
└── exports/
    └── YYYY/MM/DD/
        └── export_ID_TIMESTAMP.csv
```

## Automated Backup Procedures

### 1. Backup Service Configuration

The backup service runs as a Docker container with the following schedule:

```yaml
backup:
  image: lead-enricher-backup:latest
  environment:
    - BACKUP_SCHEDULE=0 2 * * *  # Daily at 2 AM UTC
    - DATABASE_URL=${DATABASE_URL}
    - AWS_S3_BUCKET=${BACKUP_S3_BUCKET}
    - ENCRYPTION_KEY=${BACKUP_ENCRYPTION_KEY}
    - HEALTHCARE_RETENTION_DAYS=2555  # 7 years
  volumes:
    - postgres_backups:/backups
    - backend_logs:/logs:ro
    - backend_uploads:/uploads:ro
```

### 2. Backup Script Execution

#### Automatic Execution
```bash
# Daily backup (runs automatically)
0 2 * * * /opt/lead-enricher/scripts/backup.sh

# Weekly full system backup
0 3 * * 0 /opt/lead-enricher/scripts/backup.sh --full-system

# Monthly compliance backup
0 4 1 * * /opt/lead-enricher/scripts/backup.sh --compliance-mode
```

#### Script Features
- Pre-backup validation
- Consistent point-in-time snapshots
- Compression and encryption
- Cloud upload (S3)
- Integrity verification
- Healthcare compliance checks
- Detailed logging and reporting

### 3. Cloud Storage Integration

#### AWS S3 Configuration
```bash
# S3 bucket structure
s3://your-backup-bucket/
├── healthcare-backups/
│   ├── 2024/
│   │   ├── 01/  # January
│   │   │   ├── lead_enricher_backup_20240101_020000.tar.gz.enc
│   │   │   └── lead_enricher_backup_20240102_020000.tar.gz.enc
│   │   └── 02/  # February
│   └── compliance-reports/
│       ├── 2024-Q1-compliance-report.json
│       └── 2024-Q2-compliance-report.json
└── system-backups/
    └── monitoring/
        └── grafana-dashboards-backup.json
```

#### Upload Process
1. Create encrypted backup archive locally
2. Generate backup manifest and checksums
3. Upload to S3 with server-side encryption
4. Verify upload integrity
5. Update backup catalog
6. Clean up local temporary files

## Manual Backup Procedures

### 1. Emergency Backup

For immediate backup before maintenance or updates:

```bash
# Run emergency backup
cd /opt/lead-enricher
./scripts/backup.sh --emergency --skip-schedule-check

# Verify backup completion
ls -la /var/backups/lead-enricher/
```

### 2. Selective Backup

Backup specific components:

```bash
# Database only
./scripts/backup.sh --database-only

# Configuration only  
./scripts/backup.sh --config-only

# Logs only
./scripts/backup.sh --logs-only

# User data only
./scripts/backup.sh --uploads-only
```

### 3. Compliance Backup

Special backup for compliance audits:

```bash
# Generate compliance backup with 7-year retention
./scripts/backup.sh \
  --compliance-mode \
  --retention-years=7 \
  --encrypt-healthcare-data \
  --include-audit-trail
```

## Recovery Procedures

### 1. Database Recovery

#### Point-in-Time Recovery
```bash
# Stop application services
docker-compose -f deployment/docker-compose.prod.yml down

# Start database service only
docker-compose -f deployment/docker-compose.prod.yml up -d database

# Wait for database to be ready
sleep 30

# Restore from specific backup
docker-compose -f deployment/docker-compose.prod.yml exec -T database \
  pg_restore \
  --host=localhost \
  --port=5432 \
  --username=postgres \
  --dbname=lead_enricher_prod \
  --clean \
  --if-exists \
  --verbose \
  /backups/database_backup_20240115_020000.backup

# Restart all services
docker-compose -f deployment/docker-compose.prod.yml up -d
```

#### Transaction Log Recovery
```bash
# Restore database to specific timestamp
./scripts/restore-database.sh \
  --timestamp="2024-01-15 14:30:00" \
  --include-transaction-logs
```

### 2. Configuration Recovery

#### Environment Configuration
```bash
# Extract configuration from backup
tar -xzf lead_enricher_backup_20240115_020000.tar.gz config/

# Restore environment files
cp config/env_sanitized.txt .env.production

# Restore application configuration
cp -r config/backend/config/* backend/config/
cp -r config/deployment/* deployment/

# Restart services to apply configuration
docker-compose -f deployment/docker-compose.prod.yml restart
```

#### SSL Certificate Recovery
```bash
# Restore SSL certificates
cp config/ssl/* deployment/ssl/

# Update nginx configuration if needed
docker-compose -f deployment/docker-compose.prod.yml restart nginx
```

### 3. Log Recovery

#### Restore Audit Logs (Healthcare Compliance)
```bash
# Extract and decrypt audit logs
tar -xzf lead_enricher_backup_20240115_020000.tar.gz logs/

# Decrypt healthcare audit logs
openssl enc -aes-256-cbc -d \
  -in logs/audit/audit_2024-01-15.log.gz.enc \
  -out logs/audit/audit_2024-01-15.log.gz \
  -k $AUDIT_LOG_ENCRYPTION_KEY

# Decompress logs
gunzip logs/audit/audit_2024-01-15.log.gz

# Restore to application log directory
cp logs/audit/* /opt/lead-enricher/backend/logs/
```

### 4. User Data Recovery

#### Restore Uploaded Files
```bash
# Extract user uploads
tar -xzf lead_enricher_backup_20240115_020000.tar.gz uploads/

# Restore to application directory
cp -r uploads/* /opt/lead-enricher/backend/temp/

# Set correct permissions
chown -R 1000:1000 /opt/lead-enricher/backend/temp/
```

## Disaster Recovery

### 1. Complete System Recovery

#### Recovery Time Objective (RTO)
- **Target RTO**: 4 hours
- **Maximum RTO**: 8 hours

#### Recovery Point Objective (RPO)
- **Target RPO**: 15 minutes (transaction log backups)
- **Maximum RPO**: 4 hours (incremental backups)

#### Full System Recovery Steps

1. **Infrastructure Preparation**:
   ```bash
   # Set up new server/VM
   # Install Docker and Docker Compose
   # Configure network and security
   ```

2. **Application Deployment**:
   ```bash
   # Clone repository
   git clone https://github.com/your-org/lead-enricher.git
   cd lead-enricher
   
   # Restore configuration
   ./scripts/restore-config.sh --backup-date=2024-01-15
   ```

3. **Database Recovery**:
   ```bash
   # Start database service
   docker-compose -f deployment/docker-compose.prod.yml up -d database
   
   # Restore database from backup
   ./scripts/restore-database.sh --full-restore --backup-date=2024-01-15
   ```

4. **Application Services**:
   ```bash
   # Start all services
   docker-compose -f deployment/docker-compose.prod.yml up -d
   
   # Verify system health
   ./scripts/health-check.sh
   ```

### 2. Geographic Disaster Recovery

#### Multi-Region Setup
- **Primary Region**: us-east-1
- **DR Region**: us-west-2
- **Backup Replication**: Cross-region S3 replication

#### Failover Procedure
```bash
# Update DNS to point to DR region
aws route53 change-resource-record-sets \
  --hosted-zone-id Z123456789 \
  --change-batch file://failover-dns.json

# Activate DR environment
./scripts/activate-dr-site.sh --region=us-west-2

# Verify DR system health
./scripts/health-check.sh --url=https://dr.your-domain.com
```

## Healthcare Compliance

### 1. Data Retention Requirements

#### Healthcare Data (7 Years)
- Patient/provider lead information
- Business associate agreements
- Audit logs and access records
- Compliance reports and assessments

#### Business Data (3 Years)
- Financial transaction records
- Contract information
- Performance metrics
- System configurations

#### Operational Data (1 Year)
- Application logs (non-audit)
- Performance monitoring data
- Temporary processing files
- System maintenance records

### 2. Backup Encryption

#### Encryption Standards
- **Algorithm**: AES-256-CBC
- **Key Management**: AWS KMS or HashiCorp Vault
- **Key Rotation**: Every 90 days
- **Access Control**: Role-based access with audit trail

#### Encryption Process
```bash
# Encrypt backup archive
openssl enc -aes-256-cbc \
  -salt \
  -in lead_enricher_backup.tar.gz \
  -out lead_enricher_backup.tar.gz.enc \
  -k $BACKUP_ENCRYPTION_KEY

# Generate checksum for integrity verification
sha256sum lead_enricher_backup.tar.gz.enc > backup_checksum.txt
```

### 3. Audit Trail Backup

#### Audit Log Components
- User authentication and authorization events
- Data access and modification logs
- System configuration changes
- Backup and restore operations
- Security events and violations

#### Compliance Verification
```bash
# Generate backup compliance report
./scripts/generate-compliance-report.sh \
  --backup-period="2024-01-01 to 2024-12-31" \
  --include-retention-analysis \
  --verify-encryption
```

## Testing & Validation

### 1. Backup Testing Schedule

#### Daily Tests
- Verify backup completion
- Check backup file integrity
- Validate cloud upload success
- Monitor backup sizes and timing

#### Weekly Tests
- Restore test database from backup
- Verify configuration recovery
- Test log file accessibility
- Validate encryption/decryption

#### Monthly Tests
- Complete system recovery drill
- Cross-region backup verification
- Healthcare compliance audit
- Disaster recovery procedure testing

#### Quarterly Tests
- Full disaster recovery simulation
- Business continuity testing
- Staff training and procedures review
- External compliance assessment

### 2. Backup Verification

#### Automated Verification
```bash
# Daily backup verification script
#!/bin/bash
BACKUP_FILE="lead_enricher_backup_$(date +%Y%m%d)_020000.tar.gz.enc"

# Verify backup file exists
if [ ! -f "/var/backups/lead-enricher/$BACKUP_FILE" ]; then
  echo "ERROR: Backup file not found"
  exit 1
fi

# Verify file size is reasonable
SIZE=$(stat -f%z "$BACKUP_FILE" 2>/dev/null || stat -c%s "$BACKUP_FILE")
if [ $SIZE -lt 100000000 ]; then  # 100MB minimum
  echo "WARNING: Backup file size seems too small"
fi

# Test decryption
openssl enc -aes-256-cbc -d \
  -in "$BACKUP_FILE" \
  -out /tmp/test_backup.tar.gz \
  -k $BACKUP_ENCRYPTION_KEY

# Verify archive integrity
tar -tzf /tmp/test_backup.tar.gz > /dev/null
if [ $? -eq 0 ]; then
  echo "SUCCESS: Backup verification completed"
else
  echo "ERROR: Backup archive is corrupted"
  exit 1
fi

# Cleanup
rm -f /tmp/test_backup.tar.gz
```

#### Manual Testing
```bash
# Test database restore
./scripts/test-database-restore.sh --backup-date=yesterday

# Test configuration restore
./scripts/test-config-restore.sh --validate-only

# Test user data recovery
./scripts/test-upload-restore.sh --sample-size=10
```

### 3. Recovery Testing

#### Test Environment Setup
```bash
# Create isolated test environment
docker network create lead-enricher-test

# Deploy test instance from backup
./scripts/deploy-test-environment.sh \
  --backup-source="s3://your-backup-bucket/healthcare-backups/2024/01/" \
  --test-network="lead-enricher-test"

# Run comprehensive tests
./scripts/run-recovery-tests.sh --environment=test
```

## Monitoring & Alerting

### 1. Backup Monitoring

#### Key Metrics
- Backup success/failure rates
- Backup duration and file sizes
- Cloud upload success rates
- Storage utilization trends

#### Grafana Dashboard
- **URL**: https://your-domain.com/grafana/d/backup-monitoring
- **Panels**: 
  - Backup success rate (24h/7d/30d)
  - Backup file size trends
  - Recovery test results
  - Storage consumption

### 2. Backup Alerts

#### Critical Alerts
```yaml
# Backup failure alert
- alert: BackupFailed
  expr: backup_success_rate_24h < 1
  for: 30m
  severity: critical
  summary: "Backup process has failed"
  action: "Investigate backup logs immediately"

# Healthcare data backup failure
- alert: HealthcareBackupFailed
  expr: healthcare_backup_success < 1
  for: 15m
  severity: critical
  summary: "Healthcare compliance backup failed"
  action: "Immediate compliance team notification required"
```

#### Warning Alerts
```yaml
# Backup size anomaly
- alert: BackupSizeAnomaly
  expr: abs(backup_size_bytes - backup_size_bytes_avg_7d) > (backup_size_bytes_avg_7d * 0.3)
  for: 1h
  severity: warning
  summary: "Backup size significantly different from average"
  action: "Investigate data volume changes"

# Cloud upload delay
- alert: CloudUploadDelay
  expr: cloud_upload_duration_seconds > 3600
  for: 30m
  severity: warning
  summary: "Cloud backup upload taking longer than expected"
  action: "Check network connectivity and S3 performance"
```

### 3. Recovery Monitoring

#### Recovery Metrics
- Recovery time for different scenarios
- Recovery success rates
- Data integrity verification results
- Business continuity impact measurements

#### Recovery Alerting
```yaml
# Recovery test failure
- alert: RecoveryTestFailed
  expr: recovery_test_success_rate_7d < 0.9
  for: 1h
  severity: high
  summary: "Recovery tests are failing more than expected"
  action: "Review backup integrity and recovery procedures"
```

## Contact Information

### Backup & Recovery Team
- **Primary**: backup-team@your-domain.com
- **Emergency**: +1-555-BACKUP (24/7)
- **Compliance**: compliance@your-domain.com

### Escalation Procedures
1. **Level 1**: Operations Team (0-30 minutes)
2. **Level 2**: Infrastructure Team (30-60 minutes)
3. **Level 3**: Management & Compliance (1-2 hours)
4. **Level 4**: Executive Team & Legal (2+ hours)

---

**Version**: 1.0  
**Last Updated**: $(date)  
**Next Review**: $(date -d "+3 months")  
**Compliance Validated**: $(date)

This document must be reviewed quarterly and updated following any major system changes or compliance requirements updates.