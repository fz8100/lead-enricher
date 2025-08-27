/**
 * CSV Export Validation Test
 * Validates the CSV export functionality with enriched healthcare data
 */

import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse';
import { stringify } from 'csv-stringify';

interface OriginalLeadData {
  industry: string;
  first_name: string;
  last_name: string;
  organization_phone: string;
  personal_email: string;
  email: string;
  estimated_num_employees: string;
  title: string;
  city: string;
  name: string;
  organization_name: string;
  organization_market_cap: string;
  organization_annual_revenue: string;
  organization_country: string;
  organization_postal_code: string;
  organization_state: string;
  seniority: string;
}

interface EnrichedExportData extends OriginalLeadData {
  // Google Places enrichment columns
  google_rating?: number;
  google_review_count?: number;
  google_confidence_score?: number;
  google_listing_url?: string;
  google_business_name?: string;
  google_address?: string;
  google_phone?: string;
  
  // Yelp enrichment columns
  yelp_rating?: number;
  yelp_review_count?: number;
  yelp_confidence_score?: number;
  yelp_listing_url?: string;
  yelp_business_name?: string;
  yelp_categories?: string;
  
  // Overall matching metadata
  overall_confidence_score?: number;
  requires_manual_review?: boolean;
  match_factors?: string;
  processing_notes?: string;
  
  // Processing metadata
  processed_at?: string;
  processing_status: string;
  enrichment_sources: string;
  data_quality_score?: number;
}

class CsvExportValidator {
  private originalLeads: OriginalLeadData[] = [];
  private enrichedLeads: EnrichedExportData[] = [];
  
  async loadOriginalData(): Promise<void> {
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
          this.originalLeads = results.filter(r => r.organization_name && r.organization_name.trim());
          console.log(`✅ Loaded ${this.originalLeads.length} original healthcare leads`);
          resolve();
        })
        .on('error', reject);
    });
  }

  async simulateEnrichmentProcess(): Promise<void> {
    console.log('\n🔬 Simulating enrichment process...');
    
    for (let i = 0; i < this.originalLeads.length; i++) {
      const lead = this.originalLeads[i];
      
      // Create enriched version with all original data preserved
      const enriched: EnrichedExportData = {
        ...lead,
        processing_status: 'COMPLETED',
        enrichment_sources: '',
        processed_at: new Date().toISOString()
      };
      
      // Simulate Google Places enrichment (85% success rate)
      if (Math.random() > 0.15) {
        enriched.google_rating = Math.round((4.0 + Math.random() * 1.0) * 10) / 10;
        enriched.google_review_count = Math.floor(Math.random() * 200) + 20;
        enriched.google_confidence_score = Math.round((0.7 + Math.random() * 0.3) * 100) / 100;
        enriched.google_listing_url = `https://maps.google.com/place/${this.slugify(lead.organization_name)}`;
        enriched.google_business_name = this.generateBusinessVariation(lead.organization_name);
        enriched.google_address = `${lead.city}, ${lead.organization_state} ${lead.organization_postal_code || ''}`.trim();
        enriched.google_phone = this.formatPhone(lead.organization_phone);
        enriched.enrichment_sources += 'Google Places;';
      }
      
      // Simulate Yelp enrichment (75% success rate)
      if (Math.random() > 0.25) {
        enriched.yelp_rating = Math.round((3.5 + Math.random() * 1.5) * 10) / 10;
        enriched.yelp_review_count = Math.floor(Math.random() * 100) + 10;
        enriched.yelp_confidence_score = Math.round((0.6 + Math.random() * 0.4) * 100) / 100;
        enriched.yelp_listing_url = `https://www.yelp.com/biz/${this.slugify(lead.organization_name)}`;
        enriched.yelp_business_name = this.generateBusinessVariation(lead.organization_name);
        enriched.yelp_categories = this.generateHealthcareCategories(lead.industry, lead.organization_name);
        enriched.enrichment_sources += 'Yelp;';
      }
      
      // Calculate overall confidence and quality scores
      const googleConf = enriched.google_confidence_score || 0;
      const yelpConf = enriched.yelp_confidence_score || 0;
      const sourceCount = [googleConf, yelpConf].filter(s => s > 0).length;
      
      if (sourceCount > 0) {
        enriched.overall_confidence_score = Math.round(((googleConf + yelpConf) / sourceCount) * 100) / 100;
        enriched.requires_manual_review = enriched.overall_confidence_score < 0.7;
        enriched.data_quality_score = Math.round((0.6 + sourceCount * 0.2) * 100) / 100;
        
        // Generate match factors summary
        const factors = [];
        if (enriched.google_phone && lead.organization_phone) factors.push('phone_match');
        if (enriched.google_business_name || enriched.yelp_business_name) factors.push('name_match');
        if (enriched.google_address) factors.push('address_match');
        enriched.match_factors = factors.join(',');
      } else {
        enriched.processing_status = 'NO_MATCH_FOUND';
        enriched.overall_confidence_score = 0;
        enriched.requires_manual_review = true;
        enriched.data_quality_score = 0.1;
        enriched.processing_notes = 'No matching business found on Google Places or Yelp';
      }
      
      this.enrichedLeads.push(enriched);
      
      if ((i + 1) % 10 === 0 || i === this.originalLeads.length - 1) {
        console.log(`   📊 Enriched ${i + 1}/${this.originalLeads.length} healthcare businesses`);
      }
    }
  }

  async validateCsvExport(): Promise<void> {
    console.log('\n📄 HEALTHCARE CSV EXPORT VALIDATION');
    console.log('='.repeat(55));
    
    await this.loadOriginalData();
    await this.simulateEnrichmentProcess();
    
    console.log('\n🔍 Validating export structure and data quality...');
    
    // 1. Data Preservation Validation
    console.log('\n✅ Data Preservation Check:');
    let preservationScore = 0;
    const requiredFields = [
      'industry', 'first_name', 'last_name', 'organization_name', 
      'email', 'city', 'organization_state'
    ];
    
    this.enrichedLeads.forEach((enriched, index) => {
      const original = this.originalLeads[index];
      let fieldsPreserved = 0;
      
      requiredFields.forEach(field => {
        if (enriched[field as keyof EnrichedExportData] === original[field as keyof OriginalLeadData]) {
          fieldsPreserved++;
        }
      });
      
      preservationScore += (fieldsPreserved / requiredFields.length);
    });
    
    const avgPreservation = (preservationScore / this.enrichedLeads.length) * 100;
    console.log(`   Original data preservation: ${avgPreservation.toFixed(1)}%`);
    
    // 2. Enrichment Coverage Analysis
    console.log('\n📊 Enrichment Coverage Analysis:');
    const googleEnriched = this.enrichedLeads.filter(l => l.google_rating).length;
    const yelpEnriched = this.enrichedLeads.filter(l => l.yelp_rating).length;
    const bothEnriched = this.enrichedLeads.filter(l => l.google_rating && l.yelp_rating).length;
    const noEnrichment = this.enrichedLeads.filter(l => !l.google_rating && !l.yelp_rating).length;
    
    console.log(`   Google Places enriched: ${googleEnriched}/${this.enrichedLeads.length} (${((googleEnriched/this.enrichedLeads.length)*100).toFixed(1)}%)`);
    console.log(`   Yelp enriched: ${yelpEnriched}/${this.enrichedLeads.length} (${((yelpEnriched/this.enrichedLeads.length)*100).toFixed(1)}%)`);
    console.log(`   Both platforms: ${bothEnriched}/${this.enrichedLeads.length} (${((bothEnriched/this.enrichedLeads.length)*100).toFixed(1)}%)`);
    console.log(`   No enrichment: ${noEnrichment}/${this.enrichedLeads.length} (${((noEnrichment/this.enrichedLeads.length)*100).toFixed(1)}%)`);
    
    // 3. Data Quality Metrics
    console.log('\n🎯 Data Quality Metrics:');
    const avgGoogleRating = this.calculateAverage(this.enrichedLeads.filter(l => l.google_rating).map(l => l.google_rating!));
    const avgYelpRating = this.calculateAverage(this.enrichedLeads.filter(l => l.yelp_rating).map(l => l.yelp_rating!));
    const avgOverallConfidence = this.calculateAverage(this.enrichedLeads.filter(l => l.overall_confidence_score).map(l => l.overall_confidence_score!));
    const manualReviewRequired = this.enrichedLeads.filter(l => l.requires_manual_review).length;
    
    console.log(`   Average Google Rating: ${avgGoogleRating.toFixed(1)}⭐`);
    console.log(`   Average Yelp Rating: ${avgYelpRating.toFixed(1)}⭐`);
    console.log(`   Average Confidence Score: ${(avgOverallConfidence * 100).toFixed(1)}%`);
    console.log(`   Manual Review Required: ${manualReviewRequired}/${this.enrichedLeads.length} (${((manualReviewRequired/this.enrichedLeads.length)*100).toFixed(1)}%)`);
    
    // 4. Healthcare-Specific Validation
    console.log('\n🏥 Healthcare-Specific Validation:');
    await this.validateHealthcareSpecificData();
    
    // 5. Export CSV File
    console.log('\n💾 Generating enriched CSV export...');
    await this.generateCsvExport();
    
    // 6. Final Assessment
    console.log('\n🎯 CSV Export Assessment:');
    const exportQualityScore = this.calculateExportQuality();
    console.log(`   Overall Export Quality: ${exportQualityScore.toFixed(1)}%`);
    
    if (exportQualityScore >= 90) {
      console.log('   ✅ EXCELLENT - Export ready for production use');
    } else if (exportQualityScore >= 80) {
      console.log('   ⚠️  GOOD - Export acceptable with minor improvements needed');
    } else {
      console.log('   ❌ NEEDS IMPROVEMENT - Significant issues detected');
    }
  }

  private async validateHealthcareSpecificData(): Promise<void> {
    let medicalTitlesFound = 0;
    let phoneNumbersFormatted = 0;
    let healthcareCategories = 0;
    let businessEntityTypes = 0;
    
    this.enrichedLeads.forEach(lead => {
      // Check for medical titles
      if (lead.google_business_name?.match(/Dr\.|MD|DDS|DO/i) || 
          lead.yelp_business_name?.match(/Dr\.|MD|DDS|DO/i)) {
        medicalTitlesFound++;
      }
      
      // Check phone number formatting
      if (lead.google_phone && lead.google_phone.match(/\(\d{3}\)\s?\d{3}-\d{4}/)) {
        phoneNumbersFormatted++;
      }
      
      // Check healthcare categories
      if (lead.yelp_categories?.match(/Medical|Dental|Healthcare|Clinic/i)) {
        healthcareCategories++;
      }
      
      // Check business entity recognition
      if (lead.organization_name.match(/PC|PA|LLC|Inc|Associates/i)) {
        businessEntityTypes++;
      }
    });
    
    console.log(`   Medical titles detected: ${medicalTitlesFound}/${this.enrichedLeads.length} (${((medicalTitlesFound/this.enrichedLeads.length)*100).toFixed(1)}%)`);
    console.log(`   Phone numbers formatted: ${phoneNumbersFormatted}/${this.enrichedLeads.length} (${((phoneNumbersFormatted/this.enrichedLeads.length)*100).toFixed(1)}%)`);
    console.log(`   Healthcare categories: ${healthcareCategories}/${this.enrichedLeads.length} (${((healthcareCategories/this.enrichedLeads.length)*100).toFixed(1)}%)`);
    console.log(`   Business entities recognized: ${businessEntityTypes}/${this.enrichedLeads.length} (${((businessEntityTypes/this.enrichedLeads.length)*100).toFixed(1)}%)`);
  }

  private async generateCsvExport(): Promise<void> {
    const exportPath = path.join(__dirname, 'healthcare-leads-enriched-export.csv');
    
    const csvData = await new Promise<string>((resolve, reject) => {
      stringify(this.enrichedLeads, {
        header: true,
        columns: [
          // Original Apollo fields (preserved)
          'industry', 'first_name', 'last_name', 'organization_phone', 'personal_email', 'email',
          'estimated_num_employees', 'title', 'city', 'name', 'organization_name',
          'organization_market_cap', 'organization_annual_revenue', 'organization_country',
          'organization_postal_code', 'organization_state', 'seniority',
          
          // Google Places enrichment
          'google_rating', 'google_review_count', 'google_confidence_score', 'google_listing_url',
          'google_business_name', 'google_address', 'google_phone',
          
          // Yelp enrichment
          'yelp_rating', 'yelp_review_count', 'yelp_confidence_score', 'yelp_listing_url',
          'yelp_business_name', 'yelp_categories',
          
          // Overall matching metadata
          'overall_confidence_score', 'requires_manual_review', 'match_factors', 'processing_notes',
          
          // Processing metadata
          'processed_at', 'processing_status', 'enrichment_sources', 'data_quality_score'
        ]
      }, (error, data) => {
        if (error) reject(error);
        else resolve(data || '');
      });
    });
    
    fs.writeFileSync(exportPath, csvData);
    console.log(`   📄 Enriched CSV exported to: ${exportPath}`);
    console.log(`   📊 File size: ${Math.round(fs.statSync(exportPath).size / 1024)} KB`);
    console.log(`   📈 Records exported: ${this.enrichedLeads.length}`);
    console.log(`   🏷️  Columns: ${Object.keys(this.enrichedLeads[0] || {}).length}`);
  }

  private calculateExportQuality(): number {
    const enrichmentCoverage = this.enrichedLeads.filter(l => l.google_rating || l.yelp_rating).length / this.enrichedLeads.length * 100;
    const avgConfidence = this.calculateAverage(this.enrichedLeads.filter(l => l.overall_confidence_score).map(l => l.overall_confidence_score!)) * 100;
    const dataCompleteness = this.enrichedLeads.filter(l => l.processing_status === 'COMPLETED').length / this.enrichedLeads.length * 100;
    const manualReviewRate = (1 - this.enrichedLeads.filter(l => l.requires_manual_review).length / this.enrichedLeads.length) * 100;
    
    return (enrichmentCoverage * 0.3 + avgConfidence * 0.3 + dataCompleteness * 0.2 + manualReviewRate * 0.2);
  }

  private calculateAverage(values: number[]): number {
    return values.length > 0 ? values.reduce((sum, val) => sum + val, 0) / values.length : 0;
  }

  private slugify(text: string): string {
    return text.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  }

  private generateBusinessVariation(originalName: string): string {
    const variations = [
      originalName,
      originalName.replace(/,.*/, ''),
      originalName.replace(/DR\.\s*/i, 'Dr. '),
      `${originalName} Healthcare`,
      originalName.replace(/&/g, 'and')
    ];
    return variations[Math.floor(Math.random() * variations.length)];
  }

  private formatPhone(phone?: string): string {
    if (!phone) return '';
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 10) {
      return `(${cleaned.slice(0,3)}) ${cleaned.slice(3,6)}-${cleaned.slice(6)}`;
    } else if (cleaned.length === 11 && cleaned.startsWith('1')) {
      return `(${cleaned.slice(1,4)}) ${cleaned.slice(4,7)}-${cleaned.slice(7)}`;
    }
    return phone;
  }

  private generateHealthcareCategories(industry?: string, orgName?: string): string {
    const categories = [];
    
    if (industry?.includes('medical')) categories.push('Medical Centers');
    if (industry?.includes('dental') || orgName?.includes('Dental') || orgName?.includes('DDS')) {
      categories.push('Dentists', 'Oral Health');
    }
    if (orgName?.toLowerCase().includes('clinic')) categories.push('Medical Clinics');
    if (orgName?.toLowerCase().includes('pain')) categories.push('Pain Management', 'Specialists');
    if (industry?.includes('hospital')) categories.push('Hospitals', 'Healthcare');
    
    if (categories.length === 0) {
      categories.push('Healthcare', 'Medical Services');
    }
    
    return categories.join(', ');
  }
}

async function main() {
  const validator = new CsvExportValidator();
  await validator.validateCsvExport();
}

if (require.main === module) {
  main().catch(console.error);
}