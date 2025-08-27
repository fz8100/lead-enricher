/**
 * Test script for enhanced healthcare matching system
 */

import { MatchingService } from './src/services/matching.service';
import { MatchingContext } from './src/types/matching.types';

async function testEnhancedMatching() {
  console.log('=== Testing Enhanced Healthcare Matching System ===\n');

  const matchingService = new MatchingService();

  // Test case 1: Doctor name with exact phone match
  const testCase1: MatchingContext = {
    leadId: 1,
    platform: 'GOOGLE',
    apolloData: {
      organizationName: 'Dr. John Smith DDS',
      organizationPhone: '555-123-4567',
      city: 'Dallas',
      organizationState: 'TX',
      organizationPostalCode: '75201',
      email: 'john@smithdental.com'
    },
    listingData: {
      businessName: 'Smith Dental Practice',
      phoneNumber: '(555) 123-4567',
      address: '123 Main St, Dallas, TX 75201',
      website: 'https://smithdental.com',
      categories: ['Dentist', 'Dental Services']
    },
    startTime: Date.now()
  };

  console.log('Test Case 1: Healthcare Business with Doctor Name Match');
  console.log('Apollo:', testCase1.apolloData.organizationName);
  console.log('Listing:', testCase1.listingData.businessName);
  
  try {
    const result1 = await matchingService.matchLead(testCase1);
    console.log('Results:');
    console.log(`- Total Confidence: ${result1.totalConfidence.toFixed(1)}%`);
    console.log(`- Confidence Level: ${result1.confidenceLevel}`);
    console.log(`- Phone Score: ${result1.phoneScore}`);
    console.log(`- Name Score: ${result1.nameScore}`);
    console.log(`- Address Score: ${result1.addressScore}`);
    console.log(`- Website Score: ${result1.websiteScore}`);
    console.log('- Validation Flags:', result1.validationFlags.slice(0, 5).join(', '));
    console.log('- Healthcare Context:', result1.matchFactors.nameMatch.healthcareContext);
    console.log('- Doctor Name Match:', result1.matchFactors.nameMatch.matchedComponents.doctorName);
    console.log('- Processing Time:', result1.processingTime + 'ms\n');
  } catch (error) {
    console.error('Test Case 1 failed:', error);
  }

  // Test case 2: Medical practice with specialty match
  const testCase2: MatchingContext = {
    leadId: 2,
    platform: 'YELP',
    apolloData: {
      organizationName: 'Rodriguez Orthopedic Clinic',
      organizationPhone: '555-555-1234',
      city: 'Houston',
      organizationState: 'TX',
      organizationPostalCode: '77001',
      email: 'maria@rodriguezortho.com'
    },
    listingData: {
      businessName: 'Dr. Maria Rodriguez Orthopedics',
      phoneNumber: '555-555-1234',
      address: '456 Medical Center Dr, Houston, TX 77001',
      website: 'https://rodriguezortho.com',
      categories: ['Orthopedic Surgeon', 'Medical Specialist']
    },
    startTime: Date.now()
  };

  console.log('Test Case 2: Medical Specialty Practice Match');
  console.log('Apollo:', testCase2.apolloData.organizationName);
  console.log('Listing:', testCase2.listingData.businessName);
  
  try {
    const result2 = await matchingService.matchLead(testCase2);
    console.log('Results:');
    console.log(`- Total Confidence: ${result2.totalConfidence.toFixed(1)}%`);
    console.log(`- Confidence Level: ${result2.confidenceLevel}`);
    console.log(`- Phone Score: ${result2.phoneScore}`);
    console.log(`- Name Score: ${result2.nameScore}`);
    console.log(`- Address Score: ${result2.addressScore}`);
    console.log(`- Website Score: ${result2.websiteScore}`);
    console.log('- Healthcare Context:', result2.matchFactors.nameMatch.healthcareContext);
    console.log('- Specialty Match:', result2.matchFactors.nameMatch.matchedComponents.specialtyMatch);
    console.log('- Processing Time:', result2.processingTime + 'ms\n');
  } catch (error) {
    console.error('Test Case 2 failed:', error);
  }

  // Test case 3: Healthcare facility with address variation
  const testCase3: MatchingContext = {
    leadId: 3,
    platform: 'GOOGLE',
    apolloData: {
      organizationName: 'Austin Regional Medical Center',
      organizationPhone: '555-777-8899',
      city: 'Austin',
      organizationState: 'TX',
      organizationPostalCode: '73344',
      email: 'info@austinmedical.org'
    },
    listingData: {
      businessName: 'Austin Regional Medical Ctr',
      phoneNumber: '(555) 777-8899',
      address: '789 Healthcare Blvd, Austin, TX 73301', // Different ZIP
      website: 'https://austinmedical.org',
      categories: ['Hospital', 'Medical Center']
    },
    startTime: Date.now()
  };

  console.log('Test Case 3: Healthcare Facility with Address Variation');
  console.log('Apollo:', testCase3.apolloData.organizationName);
  console.log('Listing:', testCase3.listingData.businessName);
  
  try {
    const result3 = await matchingService.matchLead(testCase3);
    console.log('Results:');
    console.log(`- Total Confidence: ${result3.totalConfidence.toFixed(1)}%`);
    console.log(`- Confidence Level: ${result3.confidenceLevel}`);
    console.log(`- Phone Score: ${result3.phoneScore}`);
    console.log(`- Name Score: ${result3.nameScore}`);
    console.log(`- Address Score: ${result3.addressScore}`);
    console.log(`- Website Score: ${result3.websiteScore}`);
    console.log('- Distance Miles:', result3.matchFactors.addressMatch.distanceMiles);
    console.log('- ZIP Match:', result3.matchFactors.addressMatch.zipCodeMatch);
    console.log('- City Match:', result3.matchFactors.addressMatch.cityMatch);
    console.log('- Processing Time:', result3.processingTime + 'ms\n');
  } catch (error) {
    console.error('Test Case 3 failed:', error);
  }

  console.log('=== Enhanced Healthcare Matching Test Complete ===');
}

testEnhancedMatching().catch(console.error);