# Production Configuration Guide

## Environment Setup

### 1. Required Environment Variables

#### Critical Variables (Must be set)
```bash
# Apify Platform Authentication
APIFY_TOKEN=REMOVED_APIFY_TOKEN

# Google Places API (for business validation)
GOOGLE_PLACES_API_KEY=your_google_api_key_here
```

#### Optional Configuration Variables
```bash
# Proxy Settings
PROXY_GROUP=RESIDENTIAL        # DATACENTER, RESIDENTIAL, or GOOGLE_SERP
PROXY_COUNTRY=US              # Target country for proxies
MAX_PROXY_COST=10.00          # Maximum cost threshold in USD

# Performance Tuning
MAX_CONCURRENCY=3             # Concurrent processing threads
BATCH_SIZE=50                 # Leads per batch
REQUEST_TIMEOUT_MS=30000      # Request timeout in milliseconds

# Quality Control
CONFIDENCE_THRESHOLD=0.70     # Minimum confidence for auto-approval
MANUAL_REVIEW_THRESHOLD=0.50  # Threshold for manual review flag
```

### 2. Apify Platform Configuration

#### Actor Settings
- **Memory**: 4096 MB
- **Timeout**: 3600 seconds (1 hour)
- **Build**: Latest
- **Restart on Failure**: Yes

#### Input Schema
The actor accepts the following input structure:
```json
{
  "leads": [
    {
      "organization_name": "Healthcare Corp",
      "city": "New York",
      "state": "NY",
      "phone": "+1-555-123-4567",
      "website": "https://example.com"
    }
  ],
  "enableTesting": false,
  "outputFormat": "csv"
}
```

### 3. Dataset Configuration

#### Default Dataset Settings
- **Name**: `enriched-leads-{timestamp}`
- **Retention**: 30 days
- **Compression**: Enabled
- **Real-time Updates**: Enabled

#### Dataset Schema
```json
{
  "originalLead": "Object containing original lead data",
  "success": "Boolean indicating enrichment success",
  "confidence": "Number (0-1) indicating match confidence",
  "testData": "Object containing mock enrichment data",
  "processedAt": "ISO timestamp of processing"
}
```

### 4. Export Configuration

#### Supported Formats
- **CSV**: Primary format for Excel compatibility
- **JSON**: Structured data format for API consumption
- **XLSX**: Excel format (future enhancement)

#### Export Features
- Automatic file naming with timestamps
- Compression support (gzip)
- Metadata inclusion
- Error handling and retry logic

### 5. Monitoring & Alerting

#### Health Checks
- **Endpoint**: `/health` (if web server enabled)
- **Interval**: 30 seconds
- **Metrics**: Success rate, response time, error count

#### Cost Monitoring
- **Proxy Cost Tracking**: Real-time cost calculation
- **Budget Alerts**: Alert when approaching cost limits
- **Cost Optimization**: Automatic datacenter → residential escalation

#### Performance Metrics
- **Processing Speed**: Leads per minute
- **Success Rate**: Percentage of successful enrichments
- **Confidence Distribution**: Quality metrics breakdown
- **Error Analysis**: Error categorization and trends

### 6. Security & Compliance

#### Data Protection
- **PII Masking**: Automatic masking of sensitive data in logs
- **Audit Trail**: Complete processing history
- **HIPAA Compliance**: Healthcare data protection measures
- **Data Retention**: Configurable retention policies

#### Access Control
- **API Token Rotation**: Regular token refresh
- **Role-Based Access**: Platform-level permissions
- **Network Security**: Proxy and firewall configuration

### 7. Error Handling & Recovery

#### Retry Policies
- **Network Errors**: 3 retries with exponential backoff
- **Rate Limiting**: Automatic retry with delay
- **Proxy Issues**: Automatic proxy rotation

#### Circuit Breaker Pattern
- **Failure Threshold**: 5 consecutive failures
- **Recovery Timeout**: 30 seconds
- **Health Check**: Automatic service recovery detection

### 8. Performance Optimization

#### Proxy Management
- **Intelligent Escalation**: Datacenter → Residential based on performance
- **Session Persistence**: Maintain cookies and session state
- **Health Monitoring**: Continuous proxy performance tracking

#### Batch Processing
- **Adaptive Batch Size**: Dynamic sizing based on performance
- **Parallel Processing**: Multi-threaded execution
- **Memory Management**: Garbage collection optimization

### 9. Deployment Checklist

#### Pre-Deployment
- [ ] Environment variables configured
- [ ] API keys validated
- [ ] Proxy groups configured
- [ ] Dataset permissions set

#### Post-Deployment
- [ ] Health checks passing
- [ ] Test run completed successfully
- [ ] Monitoring dashboards configured
- [ ] Alert rules activated

#### Production Validation
- [ ] Sample data processed correctly
- [ ] Export files generated
- [ ] Performance metrics within thresholds
- [ ] Cost tracking operational

### 10. Maintenance & Updates

#### Regular Tasks
- **Weekly**: Review performance metrics and error logs
- **Monthly**: Audit proxy costs and optimization opportunities
- **Quarterly**: Update dependencies and security patches

#### Monitoring Tasks
- **Daily**: Check success rates and processing volumes
- **Weekly**: Review cost trends and budget utilization
- **Monthly**: Analyze quality metrics and confidence trends

## Quick Start Commands

### Local Testing
```bash
# Install dependencies
npm install

# Run type checking
npm run type-check

# Run minimal version locally
npm run dev:minimal
```

### Production Deployment
```bash
# Build for production
npm run build:prod

# Deploy to Apify
apify push --wait-for-finish

# Monitor deployment
apify runs list --limit 5
```

### Testing & Validation
```bash
# Run production test suite
npm run test:production

# Validate with sample data
npm run test:sample-data

# Performance benchmarking
npm run benchmark:performance
```