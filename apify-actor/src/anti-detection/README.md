# Advanced Anti-Detection & Proxy Optimization System

A comprehensive anti-detection system for the Apify lead enricher actor that implements sophisticated evasion techniques, intelligent proxy management, and human behavior simulation.

## 🚀 Features

### 🎭 Browser Fingerprint Randomization
- **Dynamic User Agent Rotation**: Realistic browser distributions (Chrome, Firefox, Safari, Edge)
- **Viewport & Screen Randomization**: Common resolutions with natural variations
- **WebGL Fingerprinting**: Randomized GPU vendor/renderer combinations
- **Canvas & Audio Fingerprinting**: Unique fingerprints with controlled noise
- **Font & Plugin Simulation**: Browser-appropriate font and plugin lists
- **Hardware Characteristics**: Randomized CPU cores, memory, and device capabilities

### 🤖 Human Behavior Simulation
- **Mouse Movement Patterns**: Smooth, jerky, precise, and natural movement styles
- **Typing Behavior**: Realistic dwell times, flight times, and typing speeds
- **Scroll Patterns**: Controlled, quick, methodical scrolling behaviors
- **Reading Pauses**: Natural attention span and engagement simulation
- **Interaction Timing**: Human-like delays between page interactions
- **Fatigue Modeling**: Progressive degradation of timing accuracy over sessions

### 🌐 Intelligent Proxy Management
- **Free Datacenter Priority**: Starts with free proxies to minimize costs
- **Automatic Escalation**: Escalates to residential when datacenter fails
- **Health Monitoring**: Real-time proxy performance tracking
- **Cost Optimization**: Budget-aware proxy selection and rotation
- **Session Persistence**: Maintains sessions across requests for consistency
- **Geographic Targeting**: Country-specific proxy selection

### 🔍 Advanced Detection Patterns
- **CAPTCHA Recognition**: reCAPTCHA v2/v3, hCaptcha, Cloudflare detection
- **Rate Limit Detection**: HTTP 429, platform-specific rate limiting
- **Bot Detection**: Headless Chrome, Selenium, generic bot patterns
- **Geo-blocking**: Geographic restriction and bypass recommendations
- **Security Checks**: DDoS protection, maintenance mode detection
- **Pattern Learning**: Adaptive detection based on response analysis

## 📁 Architecture

```
/anti-detection/
├── index.ts                          # Main orchestrator
├── fingerprint-randomizer.ts         # Browser fingerprinting system
├── behavioral-simulator.ts           # Human behavior patterns
├── proxy-optimizer.ts               # Proxy management & optimization
├── advanced-detection-patterns.ts    # Detection pattern recognition
└── README.md                         # Documentation
```

## 🛠 Usage

### Basic Setup

```typescript
import { createAntiDetectionSystem, AntiDetectionConfig } from './anti-detection';

const config: AntiDetectionConfig = {
  totalBudget: 10.0, // $10 USD budget
  useFreDatacenterFirst: true,
  enableFingerprintRandomization: true,
  enableBehavioralSimulation: true,
  enableAdvancedDetection: true,
  customDetectionPatterns: [],
  fingerprintRotationInterval: 60, // 60 minutes
  behaviorProfileAdaptation: true,
  platformSettings: {
    google: {
      maxRetries: 3,
      retryDelay: 5000,
      respectRateLimit: true
    },
    yelp: {
      maxRetries: 3,
      retryDelay: 3000,
      respectRateLimit: true
    }
  },
  enableCaptchaSolving: false,
  enableGeoBypass: true,
  enableSessionPersistence: true
};

const antiDetectionSystem = createAntiDetectionSystem(config);
```

### Protected Request Execution

```typescript
// Execute a fully protected scraping request
const result = await antiDetectionSystem.executeProtectedRequest(
  'https://www.google.com/search?q=healthcare+business',
  'google',
  {
    country: 'US',
    searchQuery: 'healthcare business',
    priority: 'high'
  }
);

if (result.success) {
  console.log('Request successful with human-likeness score:', result.metadata.humanLikenessScore);
  console.log('Cost:', `$${result.metadata.costUSD.toFixed(6)}`);
  console.log('Recommended next action:', result.metadata.recommendedNextAction);
} else {
  console.log('Request failed:', result.error?.message);
  console.log('Retryable:', result.error?.retryable);
}
```

### Session Management

```typescript
// Get session details
const sessionDetails = antiDetectionSystem.getSessionDetails('session_id');

// Force session rotation
await antiDetectionSystem.forceSessionRotation();

// End specific session
antiDetectionSystem.endSession('session_id');
```

### Statistics and Monitoring

```typescript
// Get comprehensive system statistics
const stats = antiDetectionSystem.getSystemStats();

console.log('Active sessions:', stats.sessions.active);
console.log('Budget used:', `$${stats.budget.used.toFixed(4)}`);
console.log('Detection rate:', `${(stats.detection.detectionRate * 100).toFixed(2)}%`);
console.log('Average human likeness:', stats.behavior.avgHumanLikeness);
```

## 🔧 Configuration Options

### Core Settings
- `totalBudget`: Maximum USD budget for proxy costs
- `useFreDatacenterFirst`: Prioritize free datacenter proxies
- `enableFingerprintRandomization`: Enable browser fingerprint rotation
- `enableBehavioralSimulation`: Enable human behavior patterns
- `enableAdvancedDetection`: Enable detection pattern analysis

### Fingerprinting
- `fingerprintRotationInterval`: Minutes between fingerprint rotations
- Browser distributions, screen resolutions, hardware characteristics

### Behavior Simulation
- `behaviorProfileAdaptation`: Adapt behavior based on detection
- Mouse movement styles, typing patterns, scroll behaviors
- Attention span modeling, interaction timing

### Proxy Management
- Datacenter → residential escalation strategies
- Health monitoring and performance tracking
- Cost optimization and budget management
- Session persistence and rotation

### Detection Patterns
- `customDetectionPatterns`: Add platform-specific patterns
- CAPTCHA, rate limiting, bot detection patterns
- Geo-blocking and security check recognition

## 📊 Behavior Profiles

The system includes 5 distinct behavior profiles:

1. **Focused User**: Consistent timing, high accuracy, moderate engagement
2. **Casual User**: Variable timing, good accuracy, exploration behaviors
3. **Experienced User**: Fast interactions, high accuracy, efficiency-focused
4. **Hurried User**: Quick but inconsistent, lower accuracy, high bounce rate
5. **Detail-Oriented**: Slow and thorough, very high accuracy, deep engagement

## 💰 Cost Optimization

### Free Datacenter Priority
1. **Primary**: Free datacenter proxies (Apify DATACENTER group)
2. **Fallback**: Paid datacenter proxies ($0.0003/request)
3. **Escalation**: Residential proxies ($0.003/request)
4. **Premium**: High-quality residential ($0.008/request)

### Intelligent Escalation
- Failure rate > 50% → Switch proxy group
- Blocking rate > 30% → Escalate to residential
- Budget > 90% used → Return to free datacenter
- Geographic blocks → Country-specific proxies

## 🔍 Detection Capabilities

### CAPTCHA Detection
- Google reCAPTCHA v2/v3
- hCaptcha challenges
- Cloudflare CAPTCHA
- Image-based CAPTCHAs

### Rate Limiting
- HTTP 429 status codes
- Platform-specific rate limits
- Retry-After header parsing
- Backoff strategy recommendations

### Bot Detection
- Headless Chrome signatures
- Selenium WebDriver detection
- Automation framework patterns
- Browser automation indicators

### Geo-blocking
- Country-based restrictions
- Cloudflare geo-blocking
- Regional service limitations
- VPN/proxy detection

## 🚀 Performance Metrics

### Session Tracking
- Request success rates
- Human-likeness scores
- Cost per successful request
- Detection frequency

### Proxy Optimization
- Health monitoring across groups
- Response time tracking
- Cost efficiency calculations
- Automatic failover

### Behavioral Analysis
- Profile distribution tracking
- Interaction pattern learning
- Fatigue modeling effectiveness
- Natural timing variations

## 🔒 Security Features

### Fingerprint Protection
- Randomized browser characteristics
- Natural hardware profiles
- Consistent session fingerprints
- Anti-correlation techniques

### Behavioral Camouflage
- Human timing patterns
- Natural interaction sequences
- Realistic error patterns
- Attention span modeling

### Proxy Rotation
- Health-based rotation
- Detection-triggered switches
- Budget-aware escalation
- Session persistence

## 📈 Advanced Features

### Adaptive Learning
- Detection pattern evolution
- Success rate optimization
- Behavioral adaptation
- Cost efficiency improvement

### Real-time Monitoring
- Live health metrics
- Budget utilization tracking
- Detection rate monitoring
- Performance optimization

### Integration Ready
- Backend API compatibility
- Webhook support for updates
- Export/import capabilities
- Configuration management

## 🛡 Best Practices

1. **Budget Management**: Set realistic budgets and monitor usage
2. **Session Rotation**: Rotate sessions before they become stale
3. **Pattern Updates**: Regularly update detection patterns
4. **Performance Monitoring**: Track success rates and adjust thresholds
5. **Behavioral Consistency**: Maintain consistent behavior within sessions

## 🔄 Maintenance

The system includes automatic maintenance routines:

- **Session Cleanup**: Removes expired/unhealthy sessions every 10 minutes
- **Fingerprint Rotation**: Rotates fingerprints based on configured interval
- **Health Monitoring**: Checks proxy health every 30 seconds
- **Pattern Learning**: Updates detection patterns based on responses

## 📞 Support

For questions about the anti-detection system:

1. Check the inline code documentation
2. Review the example configurations
3. Monitor the system statistics for optimization opportunities
4. Use the detection recommendations for troubleshooting

## 🎯 Production Deployment

### Environment Variables
```bash
# Proxy Budget (USD)
ANTI_DETECTION_BUDGET=10.0

# Feature Flags
ENABLE_FINGERPRINT_RANDOMIZATION=true
ENABLE_BEHAVIORAL_SIMULATION=true
ENABLE_ADVANCED_DETECTION=true

# Timing Configuration
FINGERPRINT_ROTATION_INTERVAL=60
BEHAVIOR_ADAPTATION=true

# Platform Settings
GOOGLE_MAX_RETRIES=3
YELP_MAX_RETRIES=3
```

### Monitoring Setup
```typescript
// Add to your monitoring system
setInterval(() => {
  const stats = antiDetectionSystem.getSystemStats();
  
  // Log key metrics
  console.log('Anti-Detection Metrics:', {
    activeSessions: stats.sessions.active,
    budgetUsed: stats.budget.used,
    detectionRate: stats.detection.detectionRate,
    avgSuccessRate: stats.sessions.avgSuccessRate
  });
  
  // Alert on high detection rates
  if (stats.detection.detectionRate > 0.2) {
    console.warn('High detection rate detected:', stats.detection.detectionRate);
  }
}, 60000); // Every minute
```

---

**Note**: This anti-detection system is designed specifically for legitimate business data enrichment and should be used in compliance with website terms of service and applicable laws.