/**
 * Simple test for healthcare matching without complex dependencies
 */

import { normalizeHealthcareName, isHealthcareBusiness, generateNameVariations } from './src/utils/healthcare-patterns';

async function testHealthcarePatterns() {
  console.log('=== Testing Healthcare Pattern Recognition ===\n');

  // Test healthcare business detection
  const testNames = [
    'Dr. John Smith DDS',
    'Smith Dental Practice',
    'Rodriguez Orthopedic Clinic',
    'Austin Regional Medical Center',
    'Chen Eye Care Center',
    'Family Medicine Associates',
    'Dallas Medical Center',
    'Johnson & Associates Law Firm', // Non-healthcare
    'ABC Construction Company',       // Non-healthcare
  ];

  console.log('1. Healthcare Business Detection:');
  testNames.forEach(name => {
    const isHealthcare = isHealthcareBusiness(name);
    console.log(`   ${name}: ${isHealthcare ? '✓ HEALTHCARE' : '✗ Not Healthcare'}`);
  });

  console.log('\n2. Healthcare Name Normalization:');
  const nameTests = [
    'Dr. John Smith, MD',
    'Smith Dental Practice LLC',
    'Rodriguez Ortho Associates',
    'Austin Regional Medical Ctr'
  ];

  nameTests.forEach(name => {
    const normalized = normalizeHealthcareName(name);
    console.log(`   Original: ${name}`);
    console.log(`   Normalized: ${normalized}\n`);
  });

  console.log('3. Name Variations Generation:');
  const variationTests = [
    'Dr. Michael Johnson DDS',
    'Smith Medical Associates'
  ];

  variationTests.forEach(name => {
    const variations = generateNameVariations(name);
    console.log(`   Original: ${name}`);
    console.log(`   Variations: ${variations.slice(0, 5).join(', ')}${variations.length > 5 ? '...' : ''}`);
    console.log(`   Total: ${variations.length} variations\n`);
  });

  console.log('4. Enhanced Name Matching Simulation:');
  const matchPairs = [
    ['Dr. John Smith DDS', 'Smith Dental Practice'],
    ['Rodriguez Orthopedic Clinic', 'Dr. Maria Rodriguez Orthopedics'],
    ['Austin Regional Medical Center', 'Austin Regional Medical Ctr'],
    ['Chen Eye Care Center', 'David Chen Vision Center']
  ];

  matchPairs.forEach(([name1, name2], index) => {
    console.log(`   Pair ${index + 1}:`);
    console.log(`     Apollo: ${name1}`);
    console.log(`     Listing: ${name2}`);
    
    const isHealthcare1 = isHealthcareBusiness(name1);
    const isHealthcare2 = isHealthcareBusiness(name2);
    const normalized1 = normalizeHealthcareName(name1);
    const normalized2 = normalizeHealthcareName(name2);
    
    // Simple similarity calculation
    const similarity = calculateBasicSimilarity(normalized1, normalized2);
    
    console.log(`     Healthcare Context: ${isHealthcare1 && isHealthcare2 ? '✓' : '✗'}`);
    console.log(`     Normalized Similarity: ${(similarity * 100).toFixed(1)}%`);
    console.log(`     Estimated Match Score: ${estimateMatchScore(name1, name2, similarity, isHealthcare1 && isHealthcare2)}/25\n`);
  });

  console.log('=== Healthcare Pattern Recognition Test Complete ===');
}

function calculateBasicSimilarity(str1: string, str2: string): number {
  if (!str1 || !str2) return 0;
  if (str1 === str2) return 1;
  
  const words1 = str1.toLowerCase().split(/\s+/);
  const words2 = str2.toLowerCase().split(/\s+/);
  
  const commonWords = words1.filter(word => words2.includes(word) && word.length > 2);
  const totalUniqueWords = new Set([...words1, ...words2]).size;
  
  return commonWords.length / Math.max(words1.length, words2.length);
}

function estimateMatchScore(name1: string, name2: string, similarity: number, healthcareContext: boolean): number {
  let score = similarity * 15; // Base score from similarity
  
  // Healthcare context bonus
  if (healthcareContext) score += 3;
  
  // Doctor name detection bonus
  const hasDoctorPattern = /\bdr\.?|\bmd\b|\bdds\b|\bdo\b/i;
  if (hasDoctorPattern.test(name1) && hasDoctorPattern.test(name2)) {
    score += 5;
  }
  
  // Specialty matching bonus
  const specialties = ['dental', 'medical', 'orthopedic', 'eye', 'vision', 'cardiology'];
  const hasSpecialty1 = specialties.some(s => name1.toLowerCase().includes(s));
  const hasSpecialty2 = specialties.some(s => name2.toLowerCase().includes(s));
  
  if (hasSpecialty1 && hasSpecialty2) score += 4;
  
  return Math.min(25, Math.round(score));
}

testHealthcarePatterns().catch(console.error);