# Lead Enricher Actor - Operational Runbook

## Overview

This runbook provides step-by-step procedures for operating and maintaining the Lead Enricher Actor in production. It covers daily operations, incident response, and maintenance procedures.

## System Architecture

### Components
- **Apify Actor**: Main processing engine
- **Proxy Manager**: Intelligent proxy rotation system  
- **Google Places API**: Business data enrichment
- **Yelp Business API**: Additional business information
- **Dataset Storage**: Apify dataset for results
- **Monitoring System**: Health checks and performance metrics

### Key Metrics
- **Success Rate**: Target >80%
- **Processing Time**: Target <10s per lead
- **Cost per Lead**: Target <$0.05
- **Memory Usage**: Target <3.5GB
- **Confidence Score**: Target >0.75

## Daily Operations

### Morning Checklist (Every Day - 9:00 AM)

1. **Check System Health**
   ```bash
   # Run health checks
   curl -H "Authorization: Bearer REMOVED_APIFY_TOKEN" \
     "https://api.apify.com/v2/acts/lead-enricher-actor"
   ```

2. **Review Overnight Runs**
   ```bash
   # Check runs from last 24 hours
   npx apify runs list --limit 20 --format table
   
   # Look for failed runs
   npx apify runs list --status FAILED --limit 10
   ```

3. **Performance Dashboard Review**
   - Open performance dashboard: `monitoring/performance-dashboard.html`
   - Check key metrics:
     - [ ] Success rate >80%
     - [ ] Processing time <10s/lead
     - [ ] Memory usage <3.5GB
     - [ ] Cost trending normal
   
4. **Log Analysis**
   ```bash
   # Check for errors in recent runs
   npx apify run download $(npx apify runs list --limit 1 --format json | jq -r '.data[0].id')
   grep -E "ERROR|WARN" run.log | tail -10
   ```

5. **Cost Monitoring**
   ```bash
   # Check daily cost trends
   npx apify account info
   # Review proxy costs and usage patterns
   ```

### Actions Required Based on Findings

| Finding | Action Required | Priority |
|---------|----------------|----------|
| Success rate <70% | Investigate errors, check API keys | HIGH |
| Processing time >15s/lead | Check proxy health, optimize batching | MEDIUM |
| Memory usage >3.5GB | Review memory leaks, restart if needed | HIGH |
| Cost increase >20% | Review proxy usage, optimize requests | MEDIUM |
| Failed runs >3 | Analyze failures, may need hotfix | HIGH |

## Weekly Operations

### Weekly Review (Every Monday - 10:00 AM)

1. **Performance Trend Analysis**
   - Review weekly performance metrics
   - Compare against previous week
   - Identify any degradation patterns

2. **Cost Analysis**
   ```bash
   # Generate cost report for previous week
   # (Custom script or Apify API calls)
   ```

3. **Quality Metrics Review**
   - Average confidence scores
   - Manual review queue size
   - Data accuracy feedback from users

4. **Capacity Planning**
   - Review usage patterns
   - Plan for expected load changes
   - Assess need for scaling

### Weekly Maintenance Tasks

1. **Update Dependencies** (if needed)
   ```bash
   npm outdated
   # Review and update non-breaking changes
   ```

2. **Clean Up Old Data**
   ```bash
   # Clean up datasets older than 30 days
   npx apify datasets list --limit 100 | # Filter and delete old datasets
   ```

3. **Backup Configuration**
   ```bash
   # Backup apify.json and environment variables
   cp apify.json backups/apify-$(date +%Y%m%d).json
   ```

## Monthly Operations

### Monthly Deep Review (First Monday of Month)

1. **Comprehensive Performance Review**
   - Generate monthly performance report
   - Compare against SLA targets
   - Identify optimization opportunities

2. **Security Review**
   - Review API key usage
   - Check for any security advisories
   - Update secrets if needed

3. **Disaster Recovery Test**
   - Test backup and recovery procedures
   - Validate monitoring and alerting
   - Update runbooks based on findings

## Incident Response Procedures

### Severity Levels

- **SEV1 (Critical)**: Complete service outage, data corruption
- **SEV2 (High)**: Significant performance degradation, high error rates
- **SEV3 (Medium)**: Minor performance issues, isolated failures
- **SEV4 (Low)**: Cosmetic issues, non-critical bugs

### SEV1 - Critical Incidents

**Response Time**: Immediate (within 15 minutes)

#### Initial Response
1. **Acknowledge Alert**
   - Update incident status
   - Notify stakeholders
   
2. **Quick Assessment**
   ```bash
   # Check if actor is responsive
   npx apify runs list --limit 1
   
   # Check system status
   curl -I "https://api.apify.com/v2/acts/lead-enricher-actor"
   ```

3. **Immediate Actions**
   ```bash
   # If actor is completely down
   npx apify runs list --status RUNNING | xargs -I {} npx apify run stop {}
   
   # Deploy last known good version
   npx apify push --build-tag stable-backup
   ```

#### Investigation
1. **Gather Information**
   ```bash
   # Collect recent run logs
   npx apify runs list --limit 5 --format json > incident-runs.json
   
   # Download error logs
   for run_id in $(jq -r '.data[].id' incident-runs.json); do
     npx apify run download $run_id
   done
   ```

2. **Root Cause Analysis**
   - Check recent deployments
   - Review environmental changes
   - Analyze error patterns
   - Check external dependencies

#### Resolution
1. **Apply Fix**
   - Implement immediate fix
   - Test in staging environment
   - Deploy to production

2. **Verification**
   ```bash
   # Test with sample data
   npx apify call lead-enricher-actor --input '{
     "leads": [{"organization_name": "Test Corp", "city": "New York", "state": "NY"}],
     "enableTesting": true
   }'
   ```

3. **Post-Incident**
   - Update stakeholders
   - Schedule post-mortem
   - Update documentation

### SEV2 - High Priority Incidents

**Response Time**: Within 1 hour

#### Common SEV2 Scenarios
- Success rate drops below 70%
- Processing time >20 seconds per lead
- Memory usage consistently >90%
- API rate limiting issues

#### Response Procedure
1. **Assessment**
   ```bash
   # Check recent performance metrics
   npx apify runs list --limit 10 --format table
   
   # Look for patterns in failures
   npx apify runs list --status FAILED --limit 20
   ```

2. **Mitigation**
   ```bash
   # Reduce load temporarily
   # Update environment variables to reduce batch size
   # Switch to datacenter proxies only
   ```

3. **Investigation**
   - Analyze performance trends
   - Check proxy health
   - Verify API quotas and limits
   - Review recent code changes

### SEV3/SEV4 - Lower Priority Issues

**Response Time**: Within 4-8 hours

- Document issue in tracking system
- Investigate during business hours
- Plan fix for next release cycle

## Maintenance Procedures

### Scheduled Maintenance

#### Pre-Maintenance Checklist
- [ ] Notify users of maintenance window
- [ ] Backup current configuration
- [ ] Prepare rollback plan
- [ ] Test changes in staging
- [ ] Schedule during low-usage period

#### During Maintenance
1. **Start Maintenance**
   ```bash
   # Stop all running actors
   npx apify runs list --status RUNNING | xargs -I {} npx apify run stop {}
   
   # Update status page
   echo "Maintenance in progress"
   ```

2. **Apply Changes**
   ```bash
   # Deploy new version
   npx apify push --build-tag maintenance-$(date +%Y%m%d)
   
   # Update configuration
   # Test basic functionality
   ```

3. **Validation**
   ```bash
   # Run health checks
   npm run test:health
   
   # Test with sample data
   npm run test:smoke
   ```

#### Post-Maintenance
- [ ] Resume normal operations
- [ ] Monitor performance closely
- [ ] Update documentation
- [ ] Notify users of completion

### Emergency Maintenance

For critical security patches or urgent fixes:

1. **Emergency Authorization**
   - Get approval from on-call manager
   - Document business justification

2. **Rapid Deployment**
   ```bash
   # Fast-track deployment
   npm run build:emergency
   npx apify push --force
   ```

3. **Extended Monitoring**
   - Monitor for 2 hours post-deployment
   - Have rollback plan ready

## Monitoring and Alerting

### Key Metrics to Monitor

1. **Operational Metrics**
   - Actor run success/failure rate
   - Processing time per lead
   - Memory and CPU usage
   - Cost per hour/day

2. **Business Metrics**
   - Data quality scores
   - Customer satisfaction
   - Lead processing volume
   - API quota usage

### Alert Thresholds

```yaml
# High Priority Alerts
- Success rate < 70% for 10 minutes
- Processing time > 15s average for 15 minutes
- Memory usage > 3.5GB for 5 minutes
- No successful runs in 30 minutes

# Medium Priority Alerts  
- Success rate < 80% for 30 minutes
- Cost increase > 20% day-over-day
- API quota > 80% utilized
- Proxy blocking rate > 30%

# Low Priority Alerts
- Processing time > 10s average for 1 hour
- Confidence score < 0.7 average for 2 hours
- Memory usage > 2.5GB for 1 hour
```

### Monitoring Tools

1. **Apify Console**
   - Real-time run monitoring
   - Performance metrics
   - Cost tracking

2. **Custom Dashboard**
   - Business metrics
   - Quality scores
   - Trend analysis

3. **External Monitoring**
   - Uptime monitoring
   - API endpoint checks
   - Webhook validation

## Data Management

### Dataset Management

1. **Regular Cleanup**
   ```bash
   # List datasets older than 30 days
   npx apify datasets list --limit 100 | grep "$(date -d '30 days ago' +%Y-%m)"
   
   # Delete old datasets
   # (Implement with caution - ensure data is backed up)
   ```

2. **Data Validation**
   ```bash
   # Check data quality in recent datasets
   npx apify dataset download --format json | jq '.[] | select(.confidence < 0.5)'
   ```

3. **Backup Procedures**
   - Export critical datasets weekly
   - Store backups in separate system
   - Test restore procedures monthly

### Export Management

1. **File Generation**
   - Monitor export file sizes
   - Validate CSV format integrity
   - Check encoding issues

2. **Storage Optimization**
   ```bash
   # Clean up old export files
   npx apify key-value-stores list | # Filter and clean old stores
   ```

## Performance Optimization

### Regular Optimization Tasks

1. **Weekly Performance Review**
   - Analyze processing time trends
   - Review proxy usage patterns
   - Optimize batch sizes based on data

2. **Monthly Optimization**
   - Review and update matching algorithms
   - Optimize memory usage patterns
   - Update proxy rotation strategies

### Capacity Planning

1. **Load Forecasting**
   - Monitor usage trends
   - Plan for seasonal variations
   - Assess scaling needs

2. **Resource Allocation**
   - Memory allocation optimization
   - Proxy budget planning
   - API quota management

## Security Operations

### Daily Security Tasks
- Review access logs
- Monitor for unusual activity
- Check API key usage patterns

### Weekly Security Review
- Review user access permissions
- Check for security updates
- Validate webhook endpoints

### Monthly Security Audit
- Full security configuration review
- Update security documentation
- Test incident response procedures

## Contact Information

### Internal Contacts
- **Primary On-Call**: dev-team@your-company.com
- **Secondary On-Call**: ops-team@your-company.com
- **Business Owner**: product-team@your-company.com

### External Vendors
- **Apify Support**: support@apify.com
- **Google Cloud Support**: (for Maps API issues)
- **Emergency Escalation**: management@your-company.com

## Documentation Updates

This runbook should be updated:
- After every major incident
- Following system changes
- During monthly reviews
- When new team members join

**Last Updated**: [Current Date]
**Next Review**: [Monthly Review Date]