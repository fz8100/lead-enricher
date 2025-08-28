# Lead Enricher Actor - Troubleshooting Guide

## Quick Reference

### Common Issues Summary
| Issue | Symptoms | Quick Fix |
|-------|----------|-----------|
| Actor not starting | Build fails, timeout errors | Check environment variables, rebuild |
| Low success rate | <70% enrichment success | Verify API keys, check proxy health |
| High processing time | >10s per lead average | Optimize batch size, check proxy performance |
| Memory errors | Out of memory crashes | Increase memory allocation, optimize data handling |
| API rate limiting | 429 errors, throttling | Implement delays, reduce concurrency |
| Proxy issues | Connection failures | Rotate proxies, check proxy health |

## Detailed Troubleshooting

### 1. Actor Build and Deployment Issues

#### Build Fails with TypeScript Errors

**Symptoms:**
```
error TS2688: Cannot find type definition file for 'jest'
error TS2305: Module '"./scrapers/google-places-scraper"' has no exported member 'GooglePlacesScraper'
```

**Diagnosis Steps:**
1. Check TypeScript configuration:
   ```bash
   npx tsc --showConfig
   ```
2. Verify all dependencies installed:
   ```bash
   npm list --missing
   ```
3. Check for circular dependencies:
   ```bash
   npx madge --circular --extensions ts ./src
   ```

**Solutions:**
```bash
# Use minimal TypeScript configuration
npx tsc --project tsconfig.minimal.json

# Reinstall dependencies
rm -rf node_modules package-lock.json
npm install

# Use minimal main file for initial deployment
# Update package.json to use dist/minimal-main.js
```

#### Actor Upload Fails

**Symptoms:**
- Authentication errors
- File upload timeouts
- Build process hangs

**Solutions:**
```bash
# Re-authenticate
npx apify login --token REMOVED_APIFY_TOKEN

# Clear cache and retry
npx apify logout
rm -rf .apify
npx apify login --token REMOVED_APIFY_TOKEN

# Upload with verbose logging
npx apify push --verbose
```

### 2. Runtime Execution Issues

#### Actor Crashes on Startup

**Symptoms:**
```
Error: Missing required environment variables: APIFY_TOKEN
Actor execution failed: ReferenceError: Actor is not defined
```

**Diagnosis:**
```bash
# Check environment variables in Apify console
# Verify Actor.main() is properly called
# Check for syntax errors in main entry point
```

**Solutions:**
1. **Environment Variables:**
   ```bash
   # In Apify Console -> Actor -> Settings -> Environment Variables
   APIFY_TOKEN=REMOVED_APIFY_TOKEN
   GOOGLE_PLACES_API_KEY=your_key_here
   ```

2. **Code Issues:**
   ```typescript
   // Ensure proper Actor import
   import { Actor } from 'apify';
   
   // Verify Actor.main() structure
   Actor.main(async () => {
     // Your code here
   });
   ```

#### Input Validation Failures

**Symptoms:**
- "Invalid input" errors
- Empty dataset results
- Processing stops immediately

**Diagnosis:**
```javascript
// Log input for debugging
console.log('Raw input:', JSON.stringify(rawInput, null, 2));

// Check input structure
if (!input.leads || !Array.isArray(input.leads)) {
  console.error('Invalid leads array:', input);
}
```

**Solutions:**
```json
// Ensure proper input format
{
  "leads": [
    {
      "organization_name": "Required field",
      "city": "Optional but recommended",
      "state": "Optional but recommended",
      "phone": "Optional",
      "website": "Optional"
    }
  ],
  "enableTesting": false,
  "outputFormat": "csv"
}
```

### 3. Performance Issues

#### Slow Processing Times

**Symptoms:**
- Average processing time >10 seconds per lead
- Timeouts on large datasets
- High memory usage

**Diagnosis:**
```bash
# Check processing metrics
npx apify run info <RUN_ID>

# Monitor memory usage
echo "Checking memory usage patterns..."

# Analyze proxy performance
echo "Review proxy response times in logs"
```

**Solutions:**
1. **Optimize Batch Size:**
   ```javascript
   // Reduce batch size for complex leads
   const batchSize = Math.min(input.batchSize || 50, 25);
   
   // Add delays between batches
   await new Promise(resolve => setTimeout(resolve, 1000));
   ```

2. **Improve Proxy Management:**
   ```javascript
   // Use datacenter proxies first
   const proxyManager = new ProxyManager({
     useDatacenterFirst: true,
     escalateToResidential: true,
     maxCostThreshold: 10
   });
   ```

3. **Optimize Memory Usage:**
   ```javascript
   // Process in smaller chunks
   for (let i = 0; i < leads.length; i += 10) {
     const chunk = leads.slice(i, i + 10);
     await processChunk(chunk);
     
     // Force garbage collection if available
     if (global.gc) global.gc();
   }
   ```

#### High Error Rates

**Symptoms:**
- Success rate <70%
- Many failed enrichments
- Proxy blocking errors

**Diagnosis Steps:**
1. **Check Error Patterns:**
   ```bash
   # Analyze run logs
   npx apify run download <RUN_ID>
   grep "ERROR" log.txt | head -20
   ```

2. **Verify API Access:**
   ```bash
   # Test Google Places API
   curl "https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=test&inputtype=textquery&key=${GOOGLE_PLACES_API_KEY}"
   ```

**Solutions:**
1. **API Key Issues:**
   ```bash
   # Verify API key in Apify console
   # Check API quotas and billing
   # Ensure proper API permissions
   ```

2. **Proxy Management:**
   ```javascript
   // Implement better error handling
   try {
     const result = await scrapeWithRetry(lead, 3);
   } catch (error) {
     if (error.message.includes('blocked')) {
       await proxyManager.rotateProxy();
       return await scrapeWithRetry(lead, 1);
     }
   }
   ```

3. **Rate Limiting:**
   ```javascript
   // Add exponential backoff
   const delay = Math.min(1000 * Math.pow(2, retryCount), 30000);
   await new Promise(resolve => setTimeout(resolve, delay));
   ```

### 4. Data Quality Issues

#### Low Confidence Scores

**Symptoms:**
- Average confidence <0.7
- Many leads requiring manual review
- Inconsistent matching results

**Solutions:**
1. **Improve Matching Logic:**
   ```javascript
   // Enhance name matching
   const normalizedName = organizationName
     .toLowerCase()
     .replace(/[^\w\s]/g, '')
     .trim();
   
   // Add location validation
   if (lead.city && result.city) {
     const locationMatch = calculateLocationSimilarity(lead.city, result.city);
     confidence *= (0.7 + locationMatch * 0.3);
   }
   ```

2. **Better Data Validation:**
   ```javascript
   // Validate phone numbers
   const phoneRegex = /^\+?1?[-.\s]?\(?[0-9]{3}\)?[-.\s]?[0-9]{3}[-.\s]?[0-9]{4}$/;
   if (lead.phone && !phoneRegex.test(lead.phone)) {
     console.warn('Invalid phone format:', lead.phone);
   }
   ```

#### Export File Issues

**Symptoms:**
- Corrupted CSV files
- Missing export files
- Encoding issues

**Solutions:**
1. **CSV Generation:**
   ```javascript
   // Proper CSV escaping
   function escapeCSV(field) {
     if (typeof field !== 'string') return field;
     if (field.includes(',') || field.includes('"') || field.includes('\n')) {
       return `"${field.replace(/"/g, '""')}"`;
     }
     return field;
   }
   ```

2. **File Storage:**
   ```javascript
   // Ensure proper content type
   await Actor.setValue(filename, content, { 
     contentType: 'text/csv; charset=utf-8' 
   });
   ```

### 5. Cost and Resource Management

#### High Proxy Costs

**Symptoms:**
- Proxy costs >$10/hour
- Cost alerts firing
- Budget overruns

**Solutions:**
1. **Cost Optimization:**
   ```javascript
   // Implement cost tracking
   const costTracker = new CostTracker(maxCostThreshold);
   
   // Use datacenter proxies first
   if (costTracker.getCurrentCost() < maxCostThreshold * 0.7) {
     proxyType = 'datacenter';
   }
   ```

2. **Request Optimization:**
   ```javascript
   // Batch similar requests
   const groupedLeads = groupLeadsByLocation(leads);
   for (const [location, locationLeads] of groupedLeads) {
     await processLocationBatch(location, locationLeads);
   }
   ```

#### Memory Leaks

**Symptoms:**
- Memory usage continuously increasing
- Out of memory crashes
- Degraded performance over time

**Solutions:**
1. **Memory Monitoring:**
   ```javascript
   // Monitor memory usage
   setInterval(() => {
     const memUsage = process.memoryUsage();
     console.log(`Memory: ${Math.round(memUsage.heapUsed / 1024 / 1024)}MB`);
   }, 30000);
   ```

2. **Resource Cleanup:**
   ```javascript
   // Clean up large objects
   processedLeads = null;
   tempData = null;
   
   // Force garbage collection
   if (global.gc) {
     global.gc();
   }
   ```

### 6. Integration Issues

#### Webhook Failures

**Symptoms:**
- Webhooks not being delivered
- Backend not receiving notifications
- Incomplete run status updates

**Solutions:**
1. **Webhook Configuration:**
   ```bash
   # Test webhook endpoint
   curl -X POST https://your-backend.com/webhooks/apify \
     -H "Content-Type: application/json" \
     -d '{"test": true}'
   ```

2. **Error Handling:**
   ```javascript
   // Add webhook retry logic
   const webhook = new WebhookClient({
     url: process.env.WEBHOOK_URL,
     retryAttempts: 3,
     retryDelay: 5000
   });
   ```

### 7. Monitoring and Alerting

#### Health Check Failures

**Symptoms:**
- Health checks timing out
- False positive alerts
- Monitoring dashboard not updating

**Solutions:**
1. **Health Check Configuration:**
   ```javascript
   // Adjust timeout values
   const healthChecks = {
     enabled: true,
     interval: 300,
     timeout: 30,
     failureThreshold: 3
   };
   ```

2. **Custom Health Checks:**
   ```javascript
   // Add application-specific checks
   async function customHealthCheck() {
     try {
       // Test critical functionality
       const testResult = await performBasicOperation();
       return { status: true, details: 'All systems operational' };
     } catch (error) {
       return { status: false, details: error.message };
     }
   }
   ```

## Emergency Procedures

### High Priority Incidents

1. **Actor completely down:**
   ```bash
   # Immediate response
   npx apify runs list --limit 5
   npx apify run stop <RUN_ID>  # Stop problematic runs
   
   # Deploy previous stable version
   npx apify push --build-tag stable-backup
   ```

2. **Data quality crisis:**
   ```bash
   # Stop all current runs
   npx apify runs list --status RUNNING --limit 20 | xargs -I {} npx apify run stop {}
   
   # Enable testing mode for validation
   # Update environment variables: ENABLE_TEST_MODE=true
   ```

3. **Cost overrun:**
   ```bash
   # Emergency cost control
   # Reduce memory allocation to minimum
   # Switch to datacenter proxies only
   # Reduce batch size and concurrency
   ```

## Diagnostic Commands

### Quick Diagnostics
```bash
# Check actor status
npx apify runs list --limit 5

# View latest run details
npx apify run info $(npx apify runs list --limit 1 --format json | jq -r '.data[0].id')

# Download logs for analysis
npx apify run download $(npx apify runs list --limit 1 --format json | jq -r '.data[0].id')

# Check actor metrics
curl -H "Authorization: Bearer REMOVED_APIFY_TOKEN" \
  "https://api.apify.com/v2/acts/lead-enricher-actor/runs"
```

### Performance Analysis
```bash
# Memory usage analysis
grep "Memory:" run.log | tail -20

# Processing time analysis
grep "processing-time" run.log | awk '{print $NF}' | sort -n

# Error pattern analysis
grep "ERROR" run.log | cut -d' ' -f4- | sort | uniq -c | sort -nr
```

## Support Escalation

### Level 1: Self-Service
- Check this troubleshooting guide
- Review recent deployment changes
- Check monitoring dashboards
- Verify environment variables

### Level 2: Team Support
- Contact: dev-team@your-company.com
- Include: Run ID, error logs, environment details
- Attach: Screenshot of error, relevant configuration

### Level 3: Critical Issues
- Contact: ops-team@your-company.com
- For: Production outages, data quality issues, security concerns
- Response time: 2 hours during business hours

### Level 4: Vendor Support
- Apify Support: support@apify.com
- For: Platform issues, billing problems, infrastructure issues
- Include: Actor ID, run IDs, detailed problem description

## Prevention Strategies

1. **Regular Maintenance:**
   - Weekly dependency updates
   - Monthly performance reviews
   - Quarterly architectural assessments

2. **Monitoring:**
   - 24/7 health check monitoring
   - Real-time cost tracking
   - Performance trend analysis

3. **Testing:**
   - Daily smoke tests
   - Weekly full test suite
   - Monthly stress testing

4. **Documentation:**
   - Keep runbooks updated
   - Document all incident resolutions
   - Regular troubleshooting guide reviews