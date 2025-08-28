# Apify Actor Deployment Guide

## Pre-deployment Checklist

### ✅ Core Configuration Complete
- [x] `package.json` with all dependencies and scripts
- [x] `apify.json` with actor specification
- [x] `INPUT_SCHEMA.json` with Zod validation
- [x] `Dockerfile` for production deployment
- [x] `tsconfig.json` with strict TypeScript settings

### ✅ Code Quality Setup
- [x] `.eslintrc.js` with comprehensive linting rules
- [x] `.prettierrc.js` for consistent formatting
- [x] `jest.config.js` for testing configuration
- [x] Type-safe imports and strict error handling

### ✅ Production Ready
- [x] Environment variable validation
- [x] Comprehensive error handling with correlation IDs
- [x] Performance monitoring and metrics
- [x] Memory-efficient processing
- [x] Graceful shutdown handling

### 🔄 Remaining Implementation (Other Agents)
- [ ] **AGENT 2**: Proxy Manager implementation
- [ ] **AGENT 3**: Google Places and Yelp scrapers
- [ ] **AGENT 4**: Export formatter and dataset manager
- [ ] **AGENT 5**: Validation utilities

## Deployment Steps

### 1. Pre-deployment Validation
```bash
# Validate TypeScript compilation
npm run type-check

# Run linting
npm run lint

# Format check
npm run format:check

# Run tests
npm run test

# Full validation
npm run validate
```

### 2. Build and Test
```bash
# Clean build
npm run build

# Test build output
node dist/main.js --help
```

### 3. Deploy to Apify Platform
```bash
# Login to Apify
apify login

# Push actor
apify push

# Test deployment
apify run
```

## Environment Configuration

### Required Environment Variables
```env
APIFY_TOKEN=REMOVED_APIFY_TOKEN
```

### Optional Environment Variables
```env
GOOGLE_PLACES_API_KEY=your_google_api_key
PROXY_GROUP=RESIDENTIAL
LOG_LEVEL=info
NODE_ENV=production
```

## Performance Configuration

### Memory Settings
- **Minimum**: 1GB RAM
- **Recommended**: 4GB RAM
- **Large datasets**: 8GB RAM

### Timeout Settings
- **Default**: 60 minutes
- **Large jobs**: 120 minutes
- **Per request**: 30 seconds

### Concurrency Settings
```json
{
  "maxConcurrentRequests": 10,
  "requestDelayMin": 1000,
  "requestDelayMax": 3000
}
```

## Monitoring Setup

### Key Metrics to Monitor
1. **Processing Speed**: Leads per minute
2. **Success Rate**: Percentage of successful enrichments
3. **Proxy Costs**: USD per lead processed
4. **Error Rates**: By platform and error type
5. **Confidence Scores**: Distribution of match confidence

### Alerting Thresholds
- Success rate < 80%
- Error rate > 20%
- Processing speed < 100 leads/hour
- Proxy costs > $0.10 per lead

## Status Summary

### ✅ Completed Components (AGENT 1)

#### 1. Package Configuration
- **package.json**: Complete with all dependencies, scripts, and metadata
- **Dependencies**: Production and development packages configured
- **Scripts**: Build, test, lint, format, and deployment scripts

#### 2. TypeScript Configuration  
- **tsconfig.json**: Strict production settings with path mapping
- **Type definitions**: Comprehensive type system matching backend
- **Shared types**: Backend interface compatibility

#### 3. Code Quality
- **ESLint**: Comprehensive rules for TypeScript and Node.js
- **Prettier**: Consistent code formatting configuration
- **Jest**: Testing framework with coverage requirements

#### 4. Docker Configuration
- **Dockerfile**: Production-optimized multi-stage build
- **Security**: Non-root user and minimal attack surface
- **Performance**: Optimized image size and startup time

#### 5. Apify Configuration
- **apify.json**: Complete actor specification
- **INPUT_SCHEMA.json**: Detailed input validation schema
- **Environment variables**: Proper secret management

#### 6. Main Entry Point
- **main.ts**: Production-ready orchestration with:
  - Comprehensive error handling
  - Correlation ID tracking
  - Performance monitoring
  - Graceful shutdown
  - Type-safe operations

#### 7. Documentation
- **README.md**: Complete usage and development guide
- **DEPLOYMENT.md**: Deployment procedures and checklists
- **Code comments**: Comprehensive inline documentation

### 🔄 Pending Implementation (Other Agents)

#### AGENT 2: Proxy Management
- [ ] `src/proxy/proxy-manager.ts`
- [ ] Intelligent datacenter/residential escalation
- [ ] Cost monitoring and thresholds
- [ ] Session management and rotation

#### AGENT 3: Scraping Services
- [ ] `src/scrapers/google-places-actor.ts`
- [ ] `src/scrapers/yelp-actor.ts`
- [ ] Anti-detection mechanisms
- [ ] Business matching algorithms

#### AGENT 4: Export Services
- [ ] `src/export/dataset-manager.ts`
- [ ] `src/export/export-formatter.ts`
- [ ] Multi-format export (CSV, JSON, XLSX)
- [ ] Real-time dataset updates

#### AGENT 5: Utilities
- [ ] `src/utils/validation.ts`
- [ ] `src/utils/logger.ts`
- [ ] Input validation with Zod schemas
- [ ] Healthcare pattern matching

## Next Steps

1. **AGENT 2** should implement proxy management with the interfaces defined in `src/types/`
2. **AGENT 3** should implement scraping services using the type definitions
3. **AGENT 4** should implement export services with real-time capabilities
4. **AGENT 5** should implement validation and utility functions
5. Integration testing across all components
6. Performance testing with real data
7. Production deployment and monitoring setup

## File Structure Created

```
apify-actor/
├── .dockerignore                 # Docker build exclusions
├── .eslintrc.js                 # ESLint configuration
├── .gitignore                   # Git exclusions
├── .npmrc                       # NPM configuration
├── .prettierrc.js               # Prettier configuration
├── Dockerfile                   # Production container
├── INPUT_SCHEMA.json            # Input validation schema
├── README.md                    # Usage documentation
├── DEPLOYMENT.md                # This deployment guide
├── apify.json                   # Apify actor specification
├── jest.config.js               # Jest testing configuration
├── package.json                 # Package configuration
├── tsconfig.json                # TypeScript configuration
└── src/
    ├── main.ts                  # Main entry point (COMPLETE)
    ├── test-setup.ts            # Jest test setup
    └── types/
        ├── index.ts             # Type exports
        ├── actor.types.ts       # Actor-specific types
        ├── scraping.types.ts    # Scraping interfaces
        └── shared.types.ts      # Backend-compatible types
```

All core configuration and setup is complete. The actor is ready for implementation of the remaining services by specialized agents.