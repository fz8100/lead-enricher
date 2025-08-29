/**
 * Advanced Anti-Detection System Test Example
 * Demonstrates the complete anti-detection and proxy optimization system
 */

import { Log } from '@apify/log';

const log = new Log();
import {
  createAntiDetectionSystem,
  AntiDetectionConfig,
  DetectionPattern,
} from './index';

/**
 * Test the advanced anti-detection system
 */
async function testAntiDetectionSystem(): Promise<void> {
  log.info('Starting Advanced Anti-Detection System Test');

  // 1. Configure the anti-detection system
  const customPatterns: DetectionPattern[] = [
    {
      id: 'healthcare_hipaa_warning',
      name: 'Healthcare HIPAA Warning',
      type: 'security_check',
      pattern: /hipaa|protected.*health|medical.*privacy/i,
      confidence: 0.9,
      severity: 'critical',
      action: 'abort',
      platforms: ['google', 'yelp'],
      description: 'Healthcare privacy regulation warning detected',
    },
  ];

  const config: AntiDetectionConfig = {
    totalBudget: 5.0, // $5 USD budget for testing
    useFreDatacenterFirst: true,
    enableFingerprintRandomization: true,
    enableBehavioralSimulation: true,
    enableAdvancedDetection: true,
    customDetectionPatterns: customPatterns,
    fingerprintRotationInterval: 30, // 30 minutes for testing
    behaviorProfileAdaptation: true,
    platformSettings: {
      google: {
        maxRetries: 3,
        retryDelay: 5000,
        respectRateLimit: true,
      },
      yelp: {
        maxRetries: 2,
        retryDelay: 3000,
        respectRateLimit: true,
      },
    },
    enableCaptchaSolving: false, // Not implemented in this example
    enableGeoBypass: true,
    enableSessionPersistence: true,
  };

  // 2. Create the anti-detection system
  const antiDetectionSystem = createAntiDetectionSystem(config);

  try {
    // 3. Test Google Places search with anti-detection
    log.info('Testing Google Places search with full anti-detection');

    const googleResult = await antiDetectionSystem.executeProtectedRequest(
      'https://www.google.com/search?q=healthcare+clinics+New+York',
      'google',
      {
        country: 'US',
        searchQuery: 'healthcare clinics New York',
        priority: 'high',
      }
    );

    log.info('Google search result:', {
      success: googleResult.success,
      sessionId: googleResult.sessionId,
      humanLikeness: googleResult.metadata.humanLikenessScore,
      cost: `$${googleResult.metadata.costUSD.toFixed(6)}`,
      proxyType: googleResult.proxyInfo.recommendedProxy?.groupName,
      detectionFound: !!googleResult.detectionResult?.detected,
    });

    // 4. Test Yelp search with the same session
    log.info('Testing Yelp search with session persistence');

    const yelpResult = await antiDetectionSystem.executeProtectedRequest(
      'https://www.yelp.com/search?find_desc=medical+clinics&find_loc=New+York',
      'yelp',
      {
        country: 'US',
        sessionId: googleResult.sessionId, // Reuse session
        searchQuery: 'medical clinics New York',
        priority: 'medium',
      }
    );

    log.info('Yelp search result:', {
      success: yelpResult.success,
      sessionId: yelpResult.sessionId,
      humanLikeness: yelpResult.metadata.humanLikenessScore,
      cost: `$${yelpResult.metadata.costUSD.toFixed(6)}`,
      proxyType: yelpResult.proxyInfo.recommendedProxy?.groupName,
    });

    // 5. Test multiple requests to trigger behavior patterns
    log.info('Testing multiple requests to demonstrate behavioral adaptation');

    const requests = [
      'dentist office Manhattan',
      'pediatric clinic Brooklyn',
      'urgent care Queens',
      'family practice Bronx',
    ];

    for (let i = 0; i < requests.length; i++) {
      const query = requests[i];
      log.info(`Request ${i + 1}/4: ${query}`);

      const result = await antiDetectionSystem.executeProtectedRequest(
        `https://www.google.com/search?q=${encodeURIComponent(query)}`,
        'google',
        {
          country: 'US',
          searchQuery: query,
          priority: i < 2 ? 'high' : 'medium',
        }
      );

      log.info(`Request ${i + 1} completed:`, {
        success: result.success,
        humanLikeness: result.metadata.humanLikenessScore.toFixed(3),
        recommendedAction: result.metadata.recommendedNextAction,
        behaviorDelays: {
          initial: result.behaviorDelays.initialDelay,
          reading: result.behaviorDelays.readingPause,
          between: result.behaviorDelays.betweenInteractions,
        },
      });

      // Small delay between requests
      await new Promise(resolve => setTimeout(resolve, 2000));
    }

    // 6. Test detection handling
    log.info('Testing detection pattern handling');

    // Simulate a request that would trigger detection
    const detectionTestResult =
      await antiDetectionSystem.executeProtectedRequest(
        'https://www.google.com/search?q=automated+queries+test',
        'google',
        {
          country: 'US',
          searchQuery: 'automated queries test',
        }
      );

    if (detectionTestResult.detectionResult?.detected) {
      log.warning('Detection pattern triggered:', {
        pattern: detectionTestResult.detectionResult.pattern?.name,
        confidence: detectionTestResult.detectionResult.confidence,
        action: detectionTestResult.detectionResult.recommendedAction,
      });
    }

    // 7. Get comprehensive system statistics
    log.info('Collecting system statistics');
    const stats = antiDetectionSystem.getSystemStats();

    log.info('System Performance Statistics:', {
      sessions: {
        active: stats.sessions.active,
        total: stats.sessions.total,
        avgSuccessRate: `${(stats.sessions.avgSuccessRate * 100).toFixed(1)}%`,
      },
      budget: {
        used: `$${stats.budget.used.toFixed(4)}`,
        remaining: `$${stats.budget.remaining.toFixed(4)}`,
        efficiency: stats.budget.efficiency.toFixed(2),
      },
      fingerprints: {
        active: stats.fingerprints.activeFingerprints,
        diversity: stats.fingerprints.diversityScore.toFixed(2),
      },
      detection: {
        total: stats.detection.totalDetections,
        rate: `${(stats.detection.detectionRate * 100).toFixed(2)}%`,
        topPatterns: stats.detection.topPatterns.map(
          p => `${p.pattern}: ${p.count}`
        ),
      },
    });

    // 8. Test proxy optimization features
    log.info('Testing proxy optimization');

    // Force session rotation to test proxy switching
    await antiDetectionSystem.forceSessionRotation();
    log.info('Forced session rotation completed');

    // Test with different country
    const internationalResult =
      await antiDetectionSystem.executeProtectedRequest(
        'https://www.google.com/search?q=healthcare+providers',
        'google',
        {
          country: 'CA', // Canada
          searchQuery: 'healthcare providers',
        }
      );

    log.info('International request result:', {
      success: internationalResult.success,
      country: 'CA',
      proxyType: internationalResult.proxyInfo.recommendedProxy?.groupName,
    });

    // 9. Test custom detection pattern
    const customPatternResult =
      await antiDetectionSystem.executeProtectedRequest(
        'https://example.com/hipaa-protected-content',
        'google',
        {
          searchQuery: 'hipaa protected health information',
        }
      );

    if (customPatternResult.detectionResult?.detected) {
      log.warning('Custom HIPAA pattern detected:', {
        pattern: customPatternResult.detectionResult.pattern?.name,
        action: customPatternResult.detectionResult.recommendedAction,
      });
    }

    // 10. Export system configuration
    const exportedConfig = antiDetectionSystem.exportConfiguration();
    log.info('System configuration exported:', {
      patterns: exportedConfig.patterns.length,
      customPatterns: exportedConfig.patterns.filter(p =>
        p.id.startsWith('custom')
      ).length,
    });

    // 11. Test recommendations
    const recommendations = antiDetectionSystem.getDetectionRecommendations(
      'https://www.google.com/search'
    );
    log.info('Detection recommendations:', recommendations);

    log.info('Advanced Anti-Detection System Test Completed Successfully');
  } catch (error) {
    log.error('Anti-Detection System Test Failed:', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  } finally {
    // Clean up
    antiDetectionSystem.destroy();
    log.info('Anti-Detection System destroyed and cleaned up');
  }
}

/**
 * Benchmark the anti-detection system performance
 */
async function benchmarkAntiDetectionSystem(): Promise<void> {
  log.info('Starting Anti-Detection System Benchmark');

  const config: AntiDetectionConfig = {
    totalBudget: 1.0, // $1 for benchmarking
    useFreDatacenterFirst: true,
    enableFingerprintRandomization: true,
    enableBehavioralSimulation: true,
    enableAdvancedDetection: true,
    customDetectionPatterns: [],
    fingerprintRotationInterval: 0, // No automatic rotation for benchmark
    behaviorProfileAdaptation: true,
    platformSettings: {
      google: { maxRetries: 1, retryDelay: 1000, respectRateLimit: false },
      yelp: { maxRetries: 1, retryDelay: 1000, respectRateLimit: false },
    },
    enableCaptchaSolving: false,
    enableGeoBypass: false,
    enableSessionPersistence: false,
  };

  const system = createAntiDetectionSystem(config);
  const benchmarkResults: Array<{
    requestId: number;
    platform: 'google' | 'yelp';
    duration: number;
    success: boolean;
    humanLikeness: number;
    cost: number;
  }> = [];

  try {
    const totalRequests = 20;
    const startTime = Date.now();

    for (let i = 0; i < totalRequests; i++) {
      const platform: 'google' | 'yelp' = i % 2 === 0 ? 'google' : 'yelp';
      const requestStart = Date.now();

      const result = await system.executeProtectedRequest(
        `https://www.${platform}.com/search?q=test+query+${i}`,
        platform,
        {
          searchQuery: `test query ${i}`,
          forceNewFingerprint: i % 5 === 0, // New fingerprint every 5 requests
        }
      );

      const duration = Date.now() - requestStart;

      benchmarkResults.push({
        requestId: i + 1,
        platform,
        duration,
        success: result.success,
        humanLikeness: result.metadata.humanLikenessScore,
        cost: result.metadata.costUSD,
      });

      if (i % 5 === 4) {
        log.info(`Benchmark progress: ${i + 1}/${totalRequests} completed`);
      }
    }

    const totalDuration = Date.now() - startTime;
    const successfulRequests = benchmarkResults.filter(r => r.success).length;
    const avgDuration =
      benchmarkResults.reduce((sum, r) => sum + r.duration, 0) /
      benchmarkResults.length;
    const avgHumanLikeness =
      benchmarkResults.reduce((sum, r) => sum + r.humanLikeness, 0) /
      benchmarkResults.length;
    const totalCost = benchmarkResults.reduce((sum, r) => sum + r.cost, 0);

    log.info('Benchmark Results:', {
      totalRequests,
      successfulRequests,
      successRate: `${((successfulRequests / totalRequests) * 100).toFixed(1)}%`,
      totalDuration: `${totalDuration}ms`,
      avgRequestDuration: `${avgDuration.toFixed(0)}ms`,
      requestsPerSecond: (totalRequests / (totalDuration / 1000)).toFixed(2),
      avgHumanLikeness: avgHumanLikeness.toFixed(3),
      totalCost: `$${totalCost.toFixed(6)}`,
      avgCostPerRequest: `$${(totalCost / totalRequests).toFixed(6)}`,
    });

    // Platform-specific statistics
    const googleResults = benchmarkResults.filter(r => r.platform === 'google');
    const yelpResults = benchmarkResults.filter(r => r.platform === 'yelp');

    log.info('Platform Performance:', {
      google: {
        requests: googleResults.length,
        successRate: `${((googleResults.filter(r => r.success).length / googleResults.length) * 100).toFixed(1)}%`,
        avgDuration: `${googleResults.reduce((sum, r) => sum + r.duration, 0) / googleResults.length}ms`,
        avgHumanLikeness: (
          googleResults.reduce((sum, r) => sum + r.humanLikeness, 0) /
          googleResults.length
        ).toFixed(3),
      },
      yelp: {
        requests: yelpResults.length,
        successRate: `${((yelpResults.filter(r => r.success).length / yelpResults.length) * 100).toFixed(1)}%`,
        avgDuration: `${yelpResults.reduce((sum, r) => sum + r.duration, 0) / yelpResults.length}ms`,
        avgHumanLikeness: (
          yelpResults.reduce((sum, r) => sum + r.humanLikeness, 0) /
          yelpResults.length
        ).toFixed(3),
      },
    });

    const finalStats = system.getSystemStats();
    log.info('Final System Statistics:', finalStats);
  } catch (error) {
    log.error('Benchmark failed:', error);
  } finally {
    system.destroy();
  }
}

/**
 * Demo function to show anti-detection capabilities
 */
async function demoAntiDetectionCapabilities(): Promise<void> {
  log.info('Anti-Detection System Capabilities Demo');

  const system = createAntiDetectionSystem({
    totalBudget: 0.5, // $0.50 for demo
    useFreDatacenterFirst: true,
    enableFingerprintRandomization: true,
    enableBehavioralSimulation: true,
    enableAdvancedDetection: true,
    customDetectionPatterns: [],
    fingerprintRotationInterval: 5, // 5 minutes for demo
    behaviorProfileAdaptation: true,
    platformSettings: {
      google: { maxRetries: 2, retryDelay: 2000, respectRateLimit: true },
      yelp: { maxRetries: 2, retryDelay: 2000, respectRateLimit: true },
    },
    enableCaptchaSolving: false,
    enableGeoBypass: true,
    enableSessionPersistence: true,
  });

  try {
    log.info('🎭 Demo 1: Browser Fingerprint Randomization');
    const fp1 = await system.executeProtectedRequest(
      'https://example.com',
      'google'
    );
    const fp2 = await system.executeProtectedRequest(
      'https://example.com',
      'google',
      { forceNewFingerprint: true }
    );

    log.info('Fingerprint diversity demonstrated:', {
      session1: fp1.sessionId,
      session2: fp2.sessionId,
      differentSessions: fp1.sessionId !== fp2.sessionId,
    });

    log.info('🤖 Demo 2: Human Behavior Simulation');
    const behaviorDemo = await system.executeProtectedRequest(
      'https://example.com/search',
      'google',
      { searchQuery: 'healthcare business data' }
    );

    log.info('Behavioral patterns applied:', {
      initialDelay: behaviorDemo.behaviorDelays.initialDelay,
      readingPause: behaviorDemo.behaviorDelays.readingPause,
      humanLikeness: behaviorDemo.metadata.humanLikenessScore,
      mouseMovements: behaviorDemo.mouseMovements?.length || 0,
      typingPatterns: behaviorDemo.typingPatterns?.length || 0,
    });

    log.info('🌐 Demo 3: Proxy Optimization');
    const proxyDemo = await system.executeProtectedRequest(
      'https://example.com',
      'yelp',
      { country: 'US' }
    );
    log.info('Proxy optimization:', {
      proxyGroup: proxyDemo.proxyInfo.recommendedProxy.groupName,
      costPerRequest: `$${proxyDemo.proxyInfo.costImpact.estimatedCostPerRequest.toFixed(6)}`,
      isWithinBudget: proxyDemo.proxyInfo.costImpact.isWithinBudget,
      expectedSuccessRate: `${(proxyDemo.proxyInfo.performanceMetrics.expectedSuccessRate * 100).toFixed(1)}%`,
    });

    log.info('🔍 Demo 4: Detection Pattern Recognition');
    // Add a custom pattern for demo
    system.addDetectionPattern({
      name: 'Demo Pattern',
      type: 'bot_detection',
      pattern: /demo.*detection/i,
      confidence: 0.8,
      severity: 'medium',
      action: 'delay',
      retryAfter: 2000,
      platforms: ['all'],
      description: 'Demo detection pattern',
    });

    log.info('Custom detection pattern added successfully');

    log.info('📊 Demo 5: System Statistics');
    const demoStats = system.getSystemStats();
    log.info('System capabilities:', {
      activeSessions: demoStats.sessions.active,
      budgetEfficiency: demoStats.budget.efficiency.toFixed(2),
      fingerprintDiversity: demoStats.fingerprints.diversityScore,
      avgHumanLikeness: demoStats.behavior.avgHumanLikeness,
    });

    log.info('Demo completed successfully! 🎉');
  } catch (error) {
    log.error('Demo failed:', error);
  } finally {
    system.destroy();
  }
}

// Export test functions
export {
  testAntiDetectionSystem,
  benchmarkAntiDetectionSystem,
  demoAntiDetectionCapabilities,
};

// Run tests if this file is executed directly
if (require.main === module) {
  (async () => {
    try {
      await testAntiDetectionSystem();
      await benchmarkAntiDetectionSystem();
      await demoAntiDetectionCapabilities();
    } catch (error) {
      log.error('Test execution failed:', error);
      process.exit(1);
    }
  })();
}
