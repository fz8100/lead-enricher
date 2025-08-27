/**
 * Test script for the scraping pipeline
 */

import { GooglePlacesScraperService } from './src/services/google-scraper.service';
import { YelpBusinessScraperService } from './src/services/yelp-scraper.service';
import { JobProcessorService } from './src/services/job-processor.service';

async function testScraping() {
  console.log('🚀 Testing Core Scraping Engine');
  
  // Test 1: Google Places Scraper
  console.log('\n📍 Testing Google Places Scraper...');
  try {
    const googleScraper = new GooglePlacesScraperService();
    const googleQuery = {
      businessName: 'Smith Dental Practice',
      city: 'Dallas',
      state: 'Texas',
      phoneNumber: '555-123-4567',
      searchType: 'places' as const,
      useAdvancedOperators: true
    };
    
    const googleResult = await googleScraper.searchBusiness(googleQuery);
    console.log('✅ Google scraping result:', {
      success: googleResult.success,
      businessName: googleResult.data?.businessName,
      rating: googleResult.data?.rating,
      reviewCount: googleResult.data?.reviewCount,
      confidence: googleResult.data?.confidence.overallScore,
      error: googleResult.error?.message
    });
  } catch (error) {
    console.error('❌ Google scraping failed:', error);
  }
  
  // Test 2: Yelp Scraper
  console.log('\n⭐ Testing Yelp Scraper...');
  try {
    const yelpScraper = new YelpBusinessScraperService();
    const yelpQuery = {
      businessName: 'Smith Dental Practice',
      city: 'Dallas',
      state: 'Texas',
      category: 'dentist',
      radius: 25
    };
    
    const yelpResult = await yelpScraper.searchBusiness(yelpQuery);
    console.log('✅ Yelp scraping result:', {
      success: yelpResult.success,
      businessName: yelpResult.data?.businessName,
      rating: yelpResult.data?.rating,
      reviewCount: yelpResult.data?.reviewCount,
      confidence: yelpResult.data?.confidence.overallScore,
      error: yelpResult.error?.message
    });
  } catch (error) {
    console.error('❌ Yelp scraping failed:', error);
  }
  
  // Test 3: CSV Processing
  console.log('\n📊 Testing CSV Processing...');
  try {
    const jobProcessor = new JobProcessorService();
    const jobId = await jobProcessor.parseAndStoreCSV(
      'test-healthcare.csv',
      './sample-apollo-healthcare.csv'
    );
    console.log('✅ CSV processed successfully, job ID:', jobId);
    
    // Clean up
    await jobProcessor.cleanup();
  } catch (error) {
    console.error('❌ CSV processing failed:', error);
  }
  
  console.log('\n🎉 Testing completed!');
}

// Run the test
testScraping().catch(console.error);