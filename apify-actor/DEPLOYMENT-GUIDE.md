# Lead Enricher Actor - Production Deployment Guide

## Overview

This guide provides comprehensive instructions for deploying the Lead Enricher Actor to the Apify platform for production use. The actor is designed to enrich healthcare lead data by scraping business information from Google Places and Yelp.

## Prerequisites

### 1. Required Accounts and API Keys

- **Apify Account**: Active Apify account with sufficient compute units
- **Apify API Token**: `REMOVED_APIFY_TOKEN`
- **Google Places API Key**: Required for business validation and geocoding
- **Development Environment**: Node.js 18+ and npm/yarn

### 2. System Requirements

- **Memory**: 4096 MB (recommended)
- **Timeout**: 3600 seconds (1 hour)
- **Proxy Access**: Apify Proxy with RESIDENTIAL and DATACENTER groups
- **Storage**: Dataset and Key-Value Store access

## Pre-Deployment Setup

### 1. Environment Configuration

Create a `.env` file in the actor directory:

```bash
# Required
APIFY_TOKEN=REMOVED_APIFY_TOKEN

# Optional but recommended
GOOGLE_PLACES_API_KEY=your_google_api_key_here
PROXY_GROUP=RESIDENTIAL
MAX_PROXY_COST=10.00
LOG_LEVEL=info
```

### 2. Install Dependencies

```bash
cd apify-actor
npm install
```

### 3. Build the Actor

```bash
# Compile TypeScript
npm run build:production

# Or use the minimal version for initial deployment
npx tsc --project tsconfig.minimal.json
```

### 4. Run Pre-Deployment Tests

```bash
# Run production test suite
npm run test:production

# Run validation scenarios
npm run test:validation

# Run health checks
npm run test:health
```

## Deployment Process

### Step 1: Authenticate with Apify CLI

```bash
# Install Apify CLI globally (if not already installed)
npm install -g apify-cli

# Login with API token
npx apify login --token REMOVED_APIFY_TOKEN
```

### Step 2: Initialize Actor Configuration

Ensure `apify.json` is properly configured:

```json
{
  "actorSpecification": 1,
  "name": "lead-enricher-actor",
  "title": "Lead Enricher Actor",
  "version": "1.0.0",
  "defaultRunOptions": {
    "build": "latest",
    "timeoutSecs": 3600,
    "memoryMbytes": 4096
  },
  "environmentVariables": {
    "APIFY_TOKEN": {
      "description": "Apify API token for dataset storage",
      "isSecret": false
    },
    "GOOGLE_PLACES_API_KEY": {
      "description": "Google Places API key",
      "isSecret": true
    }
  }
}
```

### Step 3: Deploy to Apify Platform

```bash
# Deploy the actor
npx apify push

# Or deploy with specific build tag
npx apify push --build-tag production

# Wait for build to complete
npx apify push --wait-for-finish
```

### Step 4: Configure Environment Variables

In the Apify Console:

1. Navigate to your actor settings
2. Go to "Environment Variables"
3. Add required variables:
   - `GOOGLE_PLACES_API_KEY` (mark as secret)
   - `PROXY_GROUP` = "RESIDENTIAL"
   - `LOG_LEVEL` = "info"
   - `MAX_PROXY_COST` = "10.00"

### Step 5: Set Up Input Schema

Configure the input schema for the actor:

```json
{
  "title": "Lead Enricher Input",
  "type": "object",
  "schemaVersion": 1,
  "properties": {
    "leads": {
      "title": "Lead Data",
      "type": "array",
      "description": "Array of lead objects to enrich",
      "editor": "json",
      "items": {
        "type": "object",
        "properties": {
          "organization_name": {
            "type": "string",
            "title": "Organization Name"
          },
          "city": {
            "type": "string", 
            "title": "City"
          },
          "state": {
            "type": "string",
            "title": "State"
          },
          "phone": {
            "type": "string",
            "title": "Phone Number"
          },
          "website": {
            "type": "string",
            "title": "Website URL"
          }
        }
      }
    },
    "enableTesting": {
      "title": "Enable Testing Mode",
      "type": "boolean",
      "description": "Enable for testing with mock data",
      "default": false
    },
    "outputFormat": {
      "title": "Output Format",
      "type": "string",
      "description": "Export format for results",
      "enum": ["csv", "json"],
      "default": "csv"
    }
  },
  "required": ["leads"]
}
```

## Post-Deployment Configuration

### 1. Set Up Monitoring

#### Configure Webhooks

```bash
# Create webhook for run completion
curl -X POST "https://api.apify.com/v2/webhooks" \
  -H "Authorization: Bearer REMOVED_APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "isAdHoc": false,
    "eventTypes": ["ACTOR.RUN.SUCCEEDED", "ACTOR.RUN.FAILED"],
    "condition": {
      "actorId": "lead-enricher-actor"
    },
    "requestUrl": "https://your-backend.com/webhooks/apify"
  }'
```

#### Set Up Health Monitoring

Deploy the health check service:

```bash
# Run health checks
node dist/monitoring/health-check-service.js

# Schedule regular health checks (using cron or similar)
0 */5 * * * * /usr/bin/node /path/to/health-check-service.js
```

### 2. Configure Alerting

Set up alerting rules in your monitoring system:

- **High Error Rate**: Alert when error rate > 15%
- **Low Success Rate**: Alert when success rate < 70%
- **High Processing Time**: Alert when avg time > 10s per lead
- **Memory Usage**: Alert when memory > 3.5GB
- **Cost Threshold**: Alert when cost > $5/hour

### 3. Set Up Performance Dashboard

Deploy the performance dashboard:

1. Upload `monitoring/performance-dashboard.html` to your web server
2. Configure API endpoints to fetch Apify metrics
3. Set up automated report generation

## Testing the Deployment

### 1. Basic Functionality Test

```bash
# Create a test run with sample data
npx apify call lead-enricher-actor --input '{
  "leads": [
    {
      "organization_name": "Test Healthcare Corp",
      "city": "New York",
      "state": "NY",
      "phone": "+1-555-123-4567"
    }
  ],
  "enableTesting": true,
  "outputFormat": "json"
}'
```

### 2. Load Testing

```bash
# Run stress test with larger dataset
npx apify call lead-enricher-actor --input '{
  "leads": [...100_test_leads],
  "enableTesting": false,
  "outputFormat": "csv"
}' --memory 4096
```

### 3. Validate Outputs

Check the following after test runs:

- [ ] Dataset contains enriched lead data
- [ ] Export files are generated correctly
- [ ] Success rates meet expectations (>80%)
- [ ] Processing times are reasonable (<10s per lead)
- [ ] Cost tracking is working
- [ ] Webhooks are triggered properly

## Production Validation Checklist

### Pre-Production
- [ ] All environment variables configured
- [ ] API keys validated and working
- [ ] Proxy configuration tested
- [ ] Memory and timeout limits set appropriately
- [ ] Input schema configured correctly
- [ ] Test runs completed successfully

### Post-Deployment
- [ ] Monitoring dashboards accessible
- [ ] Health checks passing
- [ ] Alert rules configured and tested
- [ ] Webhook notifications working
- [ ] Performance metrics within acceptable ranges
- [ ] Cost tracking operational
- [ ] Export functionality validated
- [ ] Dataset operations working correctly

### Security and Compliance
- [ ] API tokens stored securely
- [ ] Sensitive data properly masked in logs
- [ ] HIPAA compliance measures active (if applicable)
- [ ] Access controls configured
- [ ] Audit logging enabled

## Rollback Procedures

### Emergency Rollback

If issues arise in production:

```bash
# Stop current runs
npx apify call lead-enricher-actor --stop

# Deploy previous version
npx apify push --build-tag previous-stable

# Verify rollback
npx apify runs list --limit 5
```

### Gradual Rollback

For planned rollbacks:

1. Reduce actor memory/timeout to prevent new large runs
2. Let current runs complete naturally
3. Deploy previous version with staging flag
4. Test previous version
5. Switch traffic to previous version
6. Monitor for 24 hours before declaring rollback successful

## Monitoring and Maintenance

### Daily Checks
- Review success rates and performance metrics
- Check for any failed runs or errors
- Monitor cost utilization
- Verify webhook deliveries

### Weekly Reviews
- Analyze performance trends
- Review proxy usage and costs
- Update test scenarios based on production patterns
- Check for security updates

### Monthly Maintenance
- Review and update dependencies
- Analyze quality metrics and confidence scores
- Update documentation based on operational learnings
- Plan capacity adjustments

## Troubleshooting Common Issues

### Build Failures

```bash
# Check build logs
npx apify builds list

# View specific build details
npx apify build info <BUILD_ID>

# Common fixes:
# 1. Check TypeScript compilation errors
# 2. Verify all dependencies are installed
# 3. Ensure Docker configuration is correct
```

### Runtime Errors

```bash
# View run logs
npx apify runs list
npx apify run info <RUN_ID>

# Download logs for analysis
npx apify run download <RUN_ID>
```

### Performance Issues

1. **High processing time**:
   - Check proxy response times
   - Verify API rate limits not exceeded
   - Review batch size configuration

2. **Memory issues**:
   - Increase actor memory allocation
   - Implement batch processing for large datasets
   - Add garbage collection optimization

3. **Cost overruns**:
   - Review proxy usage patterns
   - Optimize request frequency
   - Implement cost alerts and circuit breakers

## Support and Resources

- **Actor Documentation**: [README.md](./README.md)
- **API Documentation**: https://docs.apify.com/api/v2
- **Troubleshooting Guide**: [TROUBLESHOOTING.md](./TROUBLESHOOTING.md)
- **Performance Tuning**: [PERFORMANCE-OPTIMIZATION-REPORT.md](../PERFORMANCE-OPTIMIZATION-REPORT.md)

For urgent issues, contact the development team at: dev-team@your-company.com

## Changelog

### Version 1.0.0 (Initial Production Release)
- Basic lead enrichment functionality
- Google Places and Yelp integration
- Production monitoring and alerting
- Comprehensive test suite
- Performance optimization
- Security and compliance measures