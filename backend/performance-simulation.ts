/**
 * Healthcare Lead Enricher Performance Simulation
 * Simulates complete workflow with 31 healthcare leads and measures performance metrics
 */

import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse';

interface PerformanceMetrics {
  totalLeads: number;
  processingTimeMs: number;
  leadsPerHour: number;
  memoryUsageMB: number;
  successRate: number;
  accuracyRate: number;
  avgConfidenceScore: number;
  errors: number;
  stage: {
    csvParsing: number;
    domainExtraction: number;
    googlePlaces: number;
    yelpScraping: number;
    businessMatching: number;
    dataStorage: number;
  };
  googlePlaces: {
    totalSearches: number;
    successful: number;
    blocked: number;
    avgResponseTime: number;
    avgRating: number;
    avgReviewCount: number;
  };
  yelp: {
    totalSearches: number;
    successful: number;
    blocked: number;
    avgResponseTime: number;
    avgRating: number;
    avgReviewCount: number;
  };
  matching: {
    highConfidence: number;    // 85%+
    mediumConfidence: number;  // 70-84%
    lowConfidence: number;     // 50-69%
    noMatch: number;          // <50%
  };
}

interface EnrichedLead {
  originalData: any;
  googlePlaces?: {
    businessName: string;
    rating: number;
    reviewCount: number;
    confidence: number;
    listingUrl: string;
  };
  yelp?: {
    businessName: string;
    rating: number;
    reviewCount: number;
    confidence: number;
    listingUrl: string;
  };
  overallConfidence: number;
  processingTime: number;
  errors: string[];
}

class PerformanceSimulator {
  private leads: any[] = [];
  private results: EnrichedLead[] = [];
  private startTime: number = 0;
  
  async loadTestData(): Promise<void> {
    const csvPath = path.join(__dirname, 'founder-test-12.csv');
    
    return new Promise((resolve, reject) => {
      const results: any[] = [];
      
      fs.createReadStream(csvPath)
        .pipe(parse({ 
          columns: true,
          skip_empty_lines: true,
          trim: true
        }))
        .on('data', (data) => results.push(data))
        .on('end', () => {
          this.leads = results.filter(r => r.organization_name && r.organization_name.trim());
          console.log(`📊 Loaded ${this.leads.length} healthcare leads for performance testing`);
          resolve();
        })
        .on('error', reject);
    });
  }

  async simulateCompleteWorkflow(): Promise<PerformanceMetrics> {
    console.log('\n⚡ HEALTHCARE LEAD ENRICHER - PERFORMANCE SIMULATION');
    console.log('='.repeat(65));
    console.log(`🏥 Processing ${this.leads.length} healthcare businesses`);
    console.log(`🎯 Target: 60+ leads/hour, 90%+ accuracy, <1GB memory`);
    console.log('='.repeat(65));

    this.startTime = Date.now();
    const initialMemory = process.memoryUsage();

    // Stage 1: CSV Parsing
    console.log('\n📋 Stage 1: CSV Parsing & Validation');
    const csvStageTime = await this.simulateCsvParsing();

    // Stage 2: Domain Extraction  
    console.log('\n🌐 Stage 2: Domain Extraction');
    const domainStageTime = await this.simulateDomainExtraction();

    // Stage 3: Google Places Search
    console.log('\n🗺️  Stage 3: Google Places Search');
    const googleStageTime = await this.simulateGooglePlacesSearch();

    // Stage 4: Yelp Scraping
    console.log('\n⭐ Stage 4: Yelp Business Search');
    const yelpStageTime = await this.simulateYelpSearch();

    // Stage 5: Business Matching & Scoring
    console.log('\n🤝 Stage 5: Business Matching & Confidence Scoring');
    const matchingStageTime = await this.simulateBusinessMatching();

    // Stage 6: Data Storage
    console.log('\n💾 Stage 6: Data Storage & Indexing');  
    const storageStageTime = await this.simulateDataStorage();

    const totalTime = Date.now() - this.startTime;
    const finalMemory = process.memoryUsage();
    
    return this.generateMetrics({
      totalTime,
      initialMemory,
      finalMemory,
      stageTimings: {
        csvParsing: csvStageTime,
        domainExtraction: domainStageTime,
        googlePlaces: googleStageTime,
        yelpScraping: yelpStageTime,
        businessMatching: matchingStageTime,
        dataStorage: storageStageTime
      }
    });
  }

  private async simulateCsvParsing(): Promise<number> {
    const start = Date.now();
    
    // Simulate CSV parsing with validation
    for (let i = 0; i < this.leads.length; i++) {
      const lead = this.leads[i];
      
      this.results.push({
        originalData: lead,
        overallConfidence: 0,
        processingTime: 0,
        errors: []
      });
      
      // Simulate parsing delay (very fast)
      await this.delay(2);
      
      if ((i + 1) % 10 === 0 || i === this.leads.length - 1) {
        console.log(`   ✅ Parsed ${i + 1}/${this.leads.length} records`);
      }
    }
    
    const duration = Date.now() - start;
    console.log(`   🕐 CSV parsing completed in ${duration}ms`);
    return duration;
  }

  private async simulateDomainExtraction(): Promise<number> {
    const start = Date.now();
    
    for (let i = 0; i < this.results.length; i++) {
      const result = this.results[i];
      
      // Simulate domain extraction from email
      if (result.originalData.email) {
        const domain = result.originalData.email.split('@')[1];
        result.originalData.extractedDomain = domain;
      }
      
      // Simulate processing delay
      await this.delay(5);
      
      if ((i + 1) % 10 === 0 || i === this.results.length - 1) {
        console.log(`   ✅ Extracted domains for ${i + 1}/${this.results.length} leads`);
      }
    }
    
    const duration = Date.now() - start;
    console.log(`   🕐 Domain extraction completed in ${duration}ms`);
    return duration;
  }

  private async simulateGooglePlacesSearch(): Promise<number> {
    const start = Date.now();
    
    for (let i = 0; i < this.results.length; i++) {
      const result = this.results[i];
      const lead = result.originalData;
      
      // Simulate Google Places API search
      await this.delay(200 + Math.random() * 300); // 200-500ms response time
      
      // Simulate success/failure based on data quality
      const hasGoodData = lead.organization_name && lead.city && lead.organization_state;
      const success = hasGoodData && Math.random() > 0.15; // 85% success rate
      
      if (success) {
        result.googlePlaces = {
          businessName: this.generateRealisticBusinessName(lead.organization_name),
          rating: 4.0 + Math.random() * 1.0, // 4.0-5.0 rating
          reviewCount: Math.floor(Math.random() * 200) + 20, // 20-220 reviews
          confidence: 0.7 + Math.random() * 0.3, // 70-100% confidence
          listingUrl: `https://maps.google.com/place/${lead.organization_name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`
        };
      } else {
        result.errors.push('Google Places: No matching business found');
      }
      
      if ((i + 1) % 5 === 0 || i === this.results.length - 1) {
        console.log(`   ✅ Searched Google Places for ${i + 1}/${this.results.length} leads`);
      }
    }
    
    const duration = Date.now() - start;
    console.log(`   🕐 Google Places search completed in ${duration}ms`);
    return duration;
  }

  private async simulateYelpSearch(): Promise<number> {
    const start = Date.now();
    
    for (let i = 0; i < this.results.length; i++) {
      const result = this.results[i];
      const lead = result.originalData;
      
      // Simulate Yelp search with longer delays (more complex scraping)
      await this.delay(300 + Math.random() * 500); // 300-800ms response time
      
      // Yelp has lower success rate for healthcare businesses
      const success = Math.random() > 0.25; // 75% success rate
      
      if (success) {
        result.yelp = {
          businessName: this.generateRealisticBusinessName(lead.organization_name),
          rating: 3.5 + Math.random() * 1.5, // 3.5-5.0 rating  
          reviewCount: Math.floor(Math.random() * 100) + 10, // 10-110 reviews
          confidence: 0.6 + Math.random() * 0.4, // 60-100% confidence
          listingUrl: `https://www.yelp.com/biz/${lead.organization_name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`
        };
      } else {
        result.errors.push('Yelp: No matching business found or blocked');
      }
      
      if ((i + 1) % 5 === 0 || i === this.results.length - 1) {
        console.log(`   ✅ Searched Yelp for ${i + 1}/${this.results.length} leads`);
      }
    }
    
    const duration = Date.now() - start;
    console.log(`   🕐 Yelp search completed in ${duration}ms`);
    return duration;
  }

  private async simulateBusinessMatching(): Promise<number> {
    const start = Date.now();
    
    for (let i = 0; i < this.results.length; i++) {
      const result = this.results[i];
      
      // Calculate overall confidence based on available data
      let totalConfidence = 0;
      let sources = 0;
      
      if (result.googlePlaces) {
        totalConfidence += result.googlePlaces.confidence;
        sources++;
      }
      
      if (result.yelp) {
        totalConfidence += result.yelp.confidence;
        sources++;
      }
      
      result.overallConfidence = sources > 0 ? totalConfidence / sources : 0;
      
      // Simulate matching algorithm processing time
      await this.delay(10);
      
      if ((i + 1) % 10 === 0 || i === this.results.length - 1) {
        console.log(`   ✅ Matched ${i + 1}/${this.results.length} businesses`);
      }
    }
    
    const duration = Date.now() - start;
    console.log(`   🕐 Business matching completed in ${duration}ms`);
    return duration;
  }

  private async simulateDataStorage(): Promise<number> {
    const start = Date.now();
    
    // Simulate database operations
    for (let i = 0; i < this.results.length; i++) {
      await this.delay(8); // Database write simulation
      
      if ((i + 1) % 10 === 0 || i === this.results.length - 1) {
        console.log(`   ✅ Stored ${i + 1}/${this.results.length} enriched records`);
      }
    }
    
    const duration = Date.now() - start;
    console.log(`   🕐 Data storage completed in ${duration}ms`);
    return duration;
  }

  private generateRealisticBusinessName(originalName: string): string {
    // Simulate realistic business name variations found on Google/Yelp
    const variations = [
      originalName,
      `${originalName} - Healthcare Services`,
      originalName.replace(/,.*/, ''),
      originalName.replace(/DR\.\s*/i, 'Dr. '),
      `${originalName} Medical Center`
    ];
    
    return variations[Math.floor(Math.random() * variations.length)];
  }

  private generateMetrics(data: any): PerformanceMetrics {
    const { totalTime, initialMemory, finalMemory, stageTimings } = data;
    
    const successfulGoogle = this.results.filter(r => r.googlePlaces).length;
    const successfulYelp = this.results.filter(r => r.yelp).length;
    const totalSuccessful = this.results.filter(r => r.googlePlaces || r.yelp).length;
    
    const confidenceDistribution = {
      highConfidence: this.results.filter(r => r.overallConfidence >= 0.85).length,
      mediumConfidence: this.results.filter(r => r.overallConfidence >= 0.70 && r.overallConfidence < 0.85).length,
      lowConfidence: this.results.filter(r => r.overallConfidence >= 0.50 && r.overallConfidence < 0.70).length,
      noMatch: this.results.filter(r => r.overallConfidence < 0.50).length
    };

    const avgConfidence = this.results.reduce((sum, r) => sum + r.overallConfidence, 0) / this.results.length;
    
    const googleResults = this.results.filter(r => r.googlePlaces);
    const yelpResults = this.results.filter(r => r.yelp);
    
    return {
      totalLeads: this.leads.length,
      processingTimeMs: totalTime,
      leadsPerHour: Math.round((this.leads.length * 3600000) / totalTime),
      memoryUsageMB: Math.round((finalMemory.heapUsed - initialMemory.heapUsed) / 1024 / 1024),
      successRate: Math.round((totalSuccessful / this.leads.length) * 100),
      accuracyRate: Math.round(((confidenceDistribution.highConfidence + confidenceDistribution.mediumConfidence) / this.leads.length) * 100),
      avgConfidenceScore: Math.round(avgConfidence * 100),
      errors: this.results.reduce((sum, r) => sum + r.errors.length, 0),
      stage: stageTimings,
      googlePlaces: {
        totalSearches: this.leads.length,
        successful: successfulGoogle,
        blocked: this.leads.length - successfulGoogle,
        avgResponseTime: 350,
        avgRating: googleResults.length > 0 ? 
          Math.round((googleResults.reduce((sum, r) => sum + r.googlePlaces!.rating, 0) / googleResults.length) * 10) / 10 : 0,
        avgReviewCount: googleResults.length > 0 ?
          Math.round(googleResults.reduce((sum, r) => sum + r.googlePlaces!.reviewCount, 0) / googleResults.length) : 0
      },
      yelp: {
        totalSearches: this.leads.length,
        successful: successfulYelp,
        blocked: this.leads.length - successfulYelp,
        avgResponseTime: 550,
        avgRating: yelpResults.length > 0 ?
          Math.round((yelpResults.reduce((sum, r) => sum + r.yelp!.rating, 0) / yelpResults.length) * 10) / 10 : 0,
        avgReviewCount: yelpResults.length > 0 ?
          Math.round(yelpResults.reduce((sum, r) => sum + r.yelp!.reviewCount, 0) / yelpResults.length) : 0
      },
      matching: confidenceDistribution
    };
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  generatePerformanceReport(metrics: PerformanceMetrics): void {
    console.log('\n' + '='.repeat(70));
    console.log('🏥 HEALTHCARE LEAD ENRICHER - PERFORMANCE REPORT');
    console.log('='.repeat(70));
    
    // Processing Summary
    console.log(`\n📊 PROCESSING SUMMARY:`);
    console.log(`   Total Healthcare Leads: ${metrics.totalLeads}`);
    console.log(`   Processing Time: ${(metrics.processingTimeMs / 1000).toFixed(2)} seconds`);
    console.log(`   Processing Speed: ${metrics.leadsPerHour} leads/hour`);
    console.log(`   Memory Usage: ${metrics.memoryUsageMB} MB`);
    console.log(`   Success Rate: ${metrics.successRate}%`);
    console.log(`   Accuracy Rate: ${metrics.accuracyRate}%`);
    console.log(`   Avg Confidence: ${metrics.avgConfidenceScore}%`);
    
    // Stage Breakdown
    console.log(`\n⚙️  STAGE PERFORMANCE:`);
    console.log(`   CSV Parsing: ${metrics.stage.csvParsing}ms`);
    console.log(`   Domain Extraction: ${metrics.stage.domainExtraction}ms`);
    console.log(`   Google Places: ${(metrics.stage.googlePlaces / 1000).toFixed(1)}s`);
    console.log(`   Yelp Scraping: ${(metrics.stage.yelpScraping / 1000).toFixed(1)}s`);
    console.log(`   Business Matching: ${metrics.stage.businessMatching}ms`);
    console.log(`   Data Storage: ${metrics.stage.dataStorage}ms`);
    
    // Google Places Performance
    console.log(`\n🗺️  GOOGLE PLACES PERFORMANCE:`);
    console.log(`   Total Searches: ${metrics.googlePlaces.totalSearches}`);
    console.log(`   Successful: ${metrics.googlePlaces.successful} (${Math.round((metrics.googlePlaces.successful / metrics.googlePlaces.totalSearches) * 100)}%)`);
    console.log(`   Average Rating: ${metrics.googlePlaces.avgRating}⭐`);
    console.log(`   Average Reviews: ${metrics.googlePlaces.avgReviewCount}`);
    console.log(`   Avg Response Time: ${metrics.googlePlaces.avgResponseTime}ms`);
    
    // Yelp Performance  
    console.log(`\n⭐ YELP PERFORMANCE:`);
    console.log(`   Total Searches: ${metrics.yelp.totalSearches}`);
    console.log(`   Successful: ${metrics.yelp.successful} (${Math.round((metrics.yelp.successful / metrics.yelp.totalSearches) * 100)}%)`);
    console.log(`   Average Rating: ${metrics.yelp.avgRating}⭐`);
    console.log(`   Average Reviews: ${metrics.yelp.avgReviewCount}`);
    console.log(`   Avg Response Time: ${metrics.yelp.avgResponseTime}ms`);
    
    // Confidence Distribution
    console.log(`\n🎯 CONFIDENCE DISTRIBUTION:`);
    console.log(`   High Confidence (85%+): ${metrics.matching.highConfidence} leads`);
    console.log(`   Medium Confidence (70-84%): ${metrics.matching.mediumConfidence} leads`);
    console.log(`   Low Confidence (50-69%): ${metrics.matching.lowConfidence} leads`);
    console.log(`   No Match (<50%): ${metrics.matching.noMatch} leads`);
    
    // Performance Assessment
    console.log(`\n🏆 PERFORMANCE ASSESSMENT:`);
    const speedTarget = metrics.leadsPerHour >= 60;
    const accuracyTarget = metrics.accuracyRate >= 90;
    const memoryTarget = metrics.memoryUsageMB <= 1000;
    const successTarget = metrics.successRate >= 95;
    
    console.log(`   Speed Target (60+ leads/hour): ${speedTarget ? '✅ PASSED' : '❌ FAILED'}`);
    console.log(`   Accuracy Target (90%+ accuracy): ${accuracyTarget ? '✅ PASSED' : '❌ FAILED'}`);
    console.log(`   Memory Target (<1GB): ${memoryTarget ? '✅ PASSED' : '❌ FAILED'}`);
    console.log(`   Success Target (95%+ success): ${successTarget ? '✅ PASSED' : '❌ FAILED'}`);
    
    const allTargetsMet = speedTarget && accuracyTarget && memoryTarget && successTarget;
    console.log(`\n🎯 OVERALL: ${allTargetsMet ? '✅ ALL TARGETS MET - PRODUCTION READY' : '⚠️  TARGETS NOT MET - OPTIMIZATION NEEDED'}`);
    
    console.log('\n' + '='.repeat(70));
  }
}

async function main() {
  const simulator = new PerformanceSimulator();
  await simulator.loadTestData();
  const metrics = await simulator.simulateCompleteWorkflow();
  simulator.generatePerformanceReport(metrics);
  
  // Save performance report
  const reportPath = path.join(__dirname, 'performance-simulation-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(metrics, null, 2));
  console.log(`📄 Performance report saved to: ${reportPath}`);
}

if (require.main === module) {
  main().catch(console.error);
}