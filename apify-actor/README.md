# Lead Enricher Apify Actor

High-performance Apify Actor for lead enrichment and business listing scraping from Google Places and Yelp. Processes Apollo CSV data and enriches with ratings, reviews, and comprehensive business information.

## Features

- **Multi-platform Scraping**: Google Places and Yelp integration
- **Intelligent Proxy Management**: Cost-optimized proxy rotation with datacenter/residential escalation
- **Advanced Matching**: Sophisticated business matching with confidence scoring
- **Real-time Processing**: Live progress updates and real-time dataset storage
- **Production Ready**: Comprehensive error handling, logging, and monitoring
- **Type-safe**: Full TypeScript implementation with strict type checking
- **Scalable**: Concurrent processing with intelligent rate limiting

## Architecture

This actor is part of a modular system with specialized components:

- **Core Configuration** (This Actor): Setup, validation, orchestration
- **Proxy Management**: Intelligent proxy rotation and cost optimization
- **Scraping Services**: Google Places and Yelp scrapers
- **Export Services**: Multi-format data export and formatting

## Input Schema

### Required Fields

```json
{
  "leads": [
    {
      "organization_name": "Apollo Healthcare",
      "city": "San Francisco",
      "organization_state": "CA",
      "organization_phone": "+1-555-123-4567",
      "email": "contact@apollohealthcare.com"
    }
  ],
  "jobId": "job_12345_enrichment"
}
```

### Configuration Options

```json
{
  "config": {
    "maxConcurrentRequests": 10,
    "requestDelayMin": 1000,
    "requestDelayMax": 3000,
    "enableResidentialProxies": true,
    "confidenceThresholds": {
      "high": 85,
      "medium": 70,
      "low": 50
    },
    "retrySettings": {
      "maxRetries": 3,
      "backoffMultiplier": 2,
      "initialDelay": 1000
    },
    "enableGooglePlaces": true,
    "enableYelp": true
  }
}
```

## Output Format

The actor outputs enriched data in multiple formats:

### CSV Export
- Original Apollo fields preserved
- Google enrichment columns (rating, reviews, confidence)
- Yelp enrichment columns (rating, reviews, confidence)
- Overall matching confidence and review flags

### JSON Dataset
Structured data with detailed matching factors:

```json
{
  "originalLead": { ... },
  "platforms": [
    {
      "platform": "google",
      "businessData": {
        "name": "Apollo Healthcare",
        "rating": 4.8,
        "reviewCount": 127,
        "address": "123 Healthcare Ave, San Francisco, CA"
      },
      "confidence": 0.92,
      "matchFactors": {
        "nameMatch": { "score": 0.95, "similarity": 0.98 },
        "locationMatch": { "score": 0.89, "distance": 0.2 }
      }
    }
  ],
  "overallConfidence": 0.91,
  "requiresManualReview": false
}
```

## Development

### Prerequisites

- Node.js 18+
- TypeScript 5.5+
- Apify CLI

### Setup

```bash
# Install dependencies
npm install

# Run type checking
npm run type-check

# Run linting
npm run lint

# Run tests
npm run test

# Development server
npm run dev
```

### Build

```bash
# Clean build
npm run clean
npm run build

# Validate code quality
npm run validate
```

### Testing

```bash
# Run all tests
npm test

# Run tests with coverage
npm run test:coverage

# Watch mode
npm run test:watch
```

## Configuration

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `APIFY_TOKEN` | Apify API token for dataset operations | Yes |
| `GOOGLE_PLACES_API_KEY` | Google Places API key | Optional |
| `PROXY_GROUP` | Apify proxy group configuration | Optional |
| `LOG_LEVEL` | Logging level (debug, info, warn, error) | Optional |

### Proxy Configuration

The actor uses intelligent proxy management:

1. **Datacenter First**: Starts with cost-effective datacenter proxies
2. **Smart Escalation**: Automatically switches to residential proxies on blocks
3. **Cost Monitoring**: Tracks proxy usage and prevents cost overruns
4. **Session Persistence**: Maintains sessions for better success rates

## Performance

### Optimization Features

- **Concurrent Processing**: Configurable concurrency levels (1-50 requests)
- **Intelligent Delays**: Dynamic delays based on error rates
- **Request Batching**: Efficient batch processing with progress tracking
- **Resource Management**: Memory-efficient processing for large datasets

### Typical Performance

- **Speed**: 500-1000 leads per hour (depending on configuration)
- **Accuracy**: 85-95% successful matches
- **Cost**: $0.01-0.05 per lead (proxy costs included)

## Error Handling

### Comprehensive Error Management

- **Retry Logic**: Exponential backoff with configurable limits
- **Circuit Breakers**: Automatic failure detection and recovery
- **Graceful Degradation**: Partial results on platform failures
- **Detailed Logging**: Complete audit trail with correlation IDs

### Common Issues

1. **Rate Limiting**: Automatic proxy rotation and delays
2. **CAPTCHA Detection**: Smart session management and user-agent rotation
3. **Network Failures**: Robust retry mechanisms with backoff
4. **Data Quality**: Confidence scoring and manual review flags

## Monitoring

### Real-time Metrics

- Processing progress and speed
- Success/failure rates by platform
- Confidence score distributions
- Proxy usage and costs
- Error breakdowns and trends

### Output Metrics

The actor generates comprehensive statistics:

```json
{
  "summary": {
    "totalLeads": 1000,
    "successfulEnrichments": 847,
    "successRate": 85,
    "requiresManualReview": 123
  },
  "platforms": {
    "google": { "count": 789, "avgRating": 4.3 },
    "yelp": { "count": 634, "avgRating": 4.1 }
  },
  "confidence": {
    "average": 0.78,
    "distribution": {
      "high": 456, "medium": 391, "low": 153
    }
  }
}
```

## Best Practices

### Input Data Quality

1. **Clean Data**: Ensure organization names are properly formatted
2. **Location Data**: Include city and state for better matching
3. **Phone Numbers**: Normalize phone number formats
4. **Batch Size**: Use 100-1000 leads per run for optimal performance

### Configuration Tuning

1. **Concurrency**: Start with 3-5 concurrent requests
2. **Delays**: Use 1-3 second delays between requests
3. **Confidence**: Set thresholds based on your quality requirements
4. **Proxies**: Enable residential proxies for better success rates

## Support

For issues and questions:

1. Check the [Troubleshooting Guide](docs/troubleshooting.md)
2. Review the [API Documentation](docs/api.md)
3. Contact support with correlation ID and error details

## License

ISC License - see LICENSE file for details.

## Version History

- **1.0.0**: Initial production release with full feature set
  - Multi-platform scraping (Google Places, Yelp)
  - Intelligent proxy management
  - Comprehensive error handling
  - Real-time progress tracking
  - Multi-format exports