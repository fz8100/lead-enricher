# Proxy Management & Anti-Detection System

This directory contains a comprehensive proxy management and anti-detection system designed for the Apify Lead Enricher Actor. The system provides intelligent proxy rotation, cost optimization, session management, and real-time health monitoring.

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    Proxy Management System                  │
├─────────────────────────────────────────────────────────────┤
│ ┌─────────────────┐  ┌─────────────────┐  ┌──────────────┐ │
│ │ ProxyManager    │  │ SessionManager  │  │ CostTracker  │ │
│ │ • DC → Res      │  │ • Cookie Persist│  │ • Budget Mon │ │
│ │ • Intelligent   │  │ • Session Pool  │  │ • Cost Pred  │ │
│ │ • Auto Failover │  │ • User Agents   │  │ • Alerts     │ │
│ └─────────────────┘  └─────────────────┘  └──────────────┘ │
├─────────────────────────────────────────────────────────────┤
│ ┌─────────────────┐  ┌─────────────────┐  ┌──────────────┐ │
│ │ DetectionPtrns  │  │ HealthMonitor   │  │ ApifyIntegr  │ │
│ │ • Block Detect  │  │ • Real-time Mon │  │ • Group Mgmt │ │
│ │ • Pattern Match │  │ • Auto Recovery │  │ • Failover   │ │
│ │ • Auto Actions  │  │ • Alerts        │  │ • Cost Opt   │ │
│ └─────────────────┘  └─────────────────┘  └──────────────┘ │
├─────────────────────────────────────────────────────────────┤
│ ┌─────────────────────────────────────────────────────────┐ │
│ │              AntiDetectionBridge                        │ │
│ │         • Integrates with Backend Service               │ │
│ │         • Maintains Backend Compatibility               │ │
│ │         • Real-time Health & Cost Monitoring           │ │
│ └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

## 🚀 Key Features

### 1. Intelligent Proxy Management
- **Datacenter → Residential Escalation**: Automatically escalates from cheaper datacenter proxies to residential when needed
- **Cost Optimization**: Monitors spending and prevents budget overruns
- **Health Monitoring**: Real-time proxy performance tracking
- **Auto-Recovery**: Automatic proxy rotation and recovery mechanisms

### 2. Advanced Anti-Detection
- **Pattern Detection**: Identifies 30+ blocking patterns (CAPTCHA, rate limits, geo-blocks, etc.)
- **Smart Actions**: Automatic response to detected patterns (retry, switch proxy, delay, escalate)
- **Healthcare Compliance**: Specialized patterns for healthcare data scraping
- **Session Persistence**: Maintains cookies and user sessions across requests

### 3. Cost Management
- **Budget Tracking**: Real-time cost monitoring with configurable thresholds
- **Cost Prediction**: Forecasts total spending based on current usage
- **Alert System**: Warnings before reaching budget limits
- **Efficiency Metrics**: Tracks cost per successful request

### 4. Session Management
- **Cookie Persistence**: Maintains session state across requests
- **User Agent Rotation**: Realistic browser fingerprints
- **Session Pools**: Multiple concurrent sessions per platform
- **Auto-Rotation**: Intelligent session lifecycle management

## 📁 File Structure

```
proxy/
├── index.ts                      # Main exports
├── README.md                     # This documentation
├── proxy-manager.ts              # Core proxy management
├── detection-patterns.ts         # Anti-detection patterns
├── session-manager.ts            # Session & cookie management
├── cost-tracker.ts               # Cost monitoring & optimization
├── anti-detection-bridge.ts      # Backend service integration
├── apify-proxy-integration.ts    # Apify proxy group integration
└── proxy-health-monitor.ts       # Real-time health monitoring
```

## 🔧 Usage Examples

### Basic Setup

```typescript
import { 
  ProxyManager, 
  AntiDetectionBridge,
  ProxyHealthMonitor 
} from './proxy';

// Initialize proxy system
const proxyManager = new ProxyManager({
  useDatacenterFirst: true,
  escalateToResidential: true,
  maxCostThreshold: 10, // $10 USD
  sessionPersistence: true,
  groups: ['DATACENTER', 'RESIDENTIAL'],
  country: 'US'
});

// Initialize anti-detection bridge
const bridge = new AntiDetectionBridge({
  proxyConfig: {
    useDatacenterFirst: true,
    escalateToResidential: true,
    maxCostThreshold: 10,
    sessionPersistence: true
  },
  detectionConfig: {
    enableCustomPatterns: true,
    healthcareCompliance: true,
    strictModeEnabled: false
  },
  timingConfig: {
    baseDelay: 2000,
    minDelay: 1000,
    maxDelay: 5000,
    healthcareSlowdown: 1.5,
    respectPeakHours: true
  },
  rateLimitConfig: {
    maxRequestsPerMinute: 30,
    burstAllowance: 1.5,
    adaptiveRateLimiting: true
  }
});
```

### Making Requests

```typescript
// Execute a scraping request
const result = await bridge.executeRequest(
  'https://www.google.com/search?q=healthcare+clinic+miami',
  'google',
  {
    businessName: 'Miami Health Clinic',
    isHealthcare: true,
    priority: 'high',
    retryAttempt: 0
  }
);

if (result.success) {
  console.log('Request successful:', {
    proxyType: result.proxyInfo.type,
    cost: result.proxyInfo.costUSD,
    responseTime: result.responseTime
  });
} else {
  console.error('Request failed:', result.error);
}
```

### Monitoring Health

```typescript
// Get comprehensive health status
const healthStatus = bridge.getHealthStatus();
console.log('System Health:', {
  status: healthStatus.status,
  components: healthStatus.components,
  recommendations: healthStatus.recommendations
});

// Get detailed statistics
const stats = bridge.getComprehensiveStats();
console.log('Proxy Stats:', stats.proxy);
console.log('Cost Metrics:', stats.cost);
console.log('Session Info:', stats.session);
```

## 📊 Monitoring & Alerting

### Cost Monitoring

```typescript
const costTracker = new CostTracker(10); // $10 budget

// Check cost metrics
const metrics = costTracker.getCostMetrics();
if (metrics.isNearThreshold) {
  console.warn('Approaching budget limit:', {
    current: metrics.totalCostUSD,
    projected: metrics.projectedTotalCost
  });
}
```

### Health Monitoring

```typescript
const healthMonitor = new ProxyHealthMonitor({
  enabled: true,
  healthCheckInterval: 30, // seconds
  alertThresholds: {
    criticalSuccessRate: 0.3,
    warningSuccessRate: 0.7,
    criticalResponseTime: 30000,
    warningResponseTime: 10000,
    consecutiveFailures: 5
  }
});

// Get active alerts
const alerts = healthMonitor.getActiveAlerts();
alerts.forEach(alert => {
  console.log(`${alert.level.toUpperCase()}: ${alert.message}`);
});
```

## 🔍 Detection Patterns

The system includes comprehensive detection patterns for:

### Rate Limiting
- HTTP 429 responses
- Generic rate limiting messages
- Platform-specific limits (Google, Yelp)

### Blocking Detection
- CAPTCHA challenges
- IP blocking
- Geo-blocking
- Bot detection

### Healthcare Compliance
- HIPAA warnings
- Medical license requirements
- Privacy compliance

### Network Issues
- Connection timeouts
- Proxy errors
- Server errors

## 💡 Configuration Options

### Proxy Configuration

```typescript
interface ProxyManagerConfig {
  useDatacenterFirst: boolean;           // Start with cheaper proxies
  escalateToResidential: boolean;        // Auto-escalate when needed
  maxCostThreshold: number;              // Budget limit (USD)
  sessionPersistence: boolean;           // Maintain sessions
  groups?: string[];                     // Proxy groups to use
  country?: string;                      // Geographic targeting
  maxConcurrentSessions?: number;        // Session pool size
  proxyRotationInterval?: number;        // Rotation frequency (minutes)
  healthCheckInterval?: number;          // Health check frequency (seconds)
}
```

### Detection Configuration

```typescript
interface DetectionConfig {
  enableCustomPatterns: boolean;         // Allow custom patterns
  strictModeEnabled: boolean;            // Strict detection mode
  healthcareCompliance: boolean;         // Healthcare-specific patterns
}
```

## 🧪 Testing & Validation

### Health Checks

```typescript
// Perform manual health check
const healthStatus = proxyManager.getHealthStatus();
console.log('Proxy Health:', {
  status: healthStatus.status,
  healthyProxies: healthStatus.healthyProxies,
  totalProxies: healthStatus.totalProxies,
  avgSuccessRate: healthStatus.avgSuccessRate
});
```

### Cost Validation

```typescript
// Validate cost efficiency
const efficiency = costTracker.getCostEfficiency();
console.log('Cost Efficiency:', {
  rating: efficiency.efficiencyRating,
  costPerSuccess: efficiency.costPerSuccessfulRequest,
  wastedCost: efficiency.wastedCost
});
```

## 🚨 Error Handling

The system provides robust error handling with:

- **Automatic Retry**: Failed requests are automatically retried with appropriate delays
- **Proxy Rotation**: Blocked proxies are automatically rotated
- **Cost Protection**: Spending is capped to prevent budget overruns
- **Health Monitoring**: Unhealthy proxies are automatically removed from rotation

## 🔧 Integration with Backend

The `AntiDetectionBridge` provides seamless integration with the existing backend `AntiDetectionService`:

```typescript
// Compatible with existing backend patterns
const scrapingContext: ScrapingContext = {
  platform: 'google',
  operation: 'search',
  businessName: 'Healthcare Clinic',
  isHealthcare: true,
  priority: 'high',
  retryAttempt: 0
};

const response = await bridge.executeRequest(url, platform, context);
```

## 📈 Performance Optimization

### Best Practices

1. **Use Datacenter Proxies First**: Start with cheaper options
2. **Enable Session Persistence**: Maintain cookies and state
3. **Monitor Health Metrics**: React to performance degradation
4. **Set Appropriate Budgets**: Prevent runaway costs
5. **Use Healthcare Patterns**: For healthcare data scraping
6. **Enable Auto-Recovery**: Automatic proxy rotation and healing

### Performance Metrics

- **Success Rate**: Tracks request success percentage
- **Response Time**: Monitors proxy performance
- **Cost Efficiency**: Measures cost per successful request
- **Uptime**: Tracks proxy availability

## 🔒 Security Considerations

- **URL Masking**: Sensitive proxy URLs are masked in logs
- **Session Isolation**: Sessions are isolated between platforms
- **Cookie Management**: Secure cookie handling and expiration
- **Healthcare Compliance**: Specialized patterns for sensitive data

## 📝 Logging & Debugging

The system provides comprehensive logging:

```typescript
// Enable debug logging
log.setLevel(log.LEVELS.DEBUG);

// Monitor proxy allocation
// [DEBUG] ProxyManager: Proxy allocated - group: datacenter, session: abc123
// [INFO]  ProxyManager: Escalated to residential proxies - reason: High proxy blocking rate
// [WARN]  CostTracker: Warning cost threshold reached - 80% of budget used
```

## 🤝 Contributing

When extending the proxy system:

1. **Follow TypeScript Best Practices**: Use proper interfaces and types
2. **Add Comprehensive Logging**: Include debug information
3. **Handle Errors Gracefully**: Provide fallback mechanisms
4. **Update Documentation**: Keep README and comments current
5. **Add Tests**: Include unit and integration tests

## 📚 Related Documentation

- [Apify Proxy Documentation](https://docs.apify.com/proxy)
- [Anti-Detection Best Practices](../../../backend/src/services/anti-detection.service.ts)
- [Healthcare Compliance Guidelines](../../../docs/healthcare-compliance.md)
- [Cost Optimization Strategies](../../../docs/cost-optimization.md)