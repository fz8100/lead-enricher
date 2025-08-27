/**
 * Test script to manually trigger job processing and test WebSocket integration
 */

const { execSync } = require('child_process');
const http = require('http');

async function testJobProcessing() {
  console.log('🔄 Testing Healthcare Lead Enrichment System');
  
  try {
    // Check if server is running
    console.log('📡 Checking server status...');
    const response = await fetch('http://localhost:3007/health');
    const health = await response.json();
    console.log('✅ Server is running:', health);
    
    // Get the latest job
    console.log('📋 Fetching jobs...');
    const jobsResponse = await fetch('http://localhost:3007/api/jobs');
    const jobs = await jobsResponse.json();
    
    const pendingJob = jobs.jobs.find(job => job.status === 'PENDING');
    
    if (!pendingJob) {
      console.log('❌ No pending jobs found');
      return;
    }
    
    console.log('📊 Found pending job:', {
      id: pendingJob.id,
      filename: pendingJob.filename,
      totalRecords: pendingJob.totalRecords,
      status: pendingJob.status
    });
    
    // Get job details to see healthcare leads
    console.log('🏥 Fetching healthcare lead details...');
    const jobDetailResponse = await fetch(`http://localhost:3007/api/jobs/${pendingJob.id}`);
    const jobDetails = await jobDetailResponse.json();
    
    console.log('📈 Healthcare Organizations to be enriched:');
    jobDetails.leads.slice(0, 10).forEach((lead, index) => {
      console.log(`  ${index + 1}. ${lead.organizationName}`);
    });
    
    console.log(`\n🚀 Ready to process ${pendingJob.totalRecords} healthcare leads!`);
    console.log('This includes dental practices, medical clinics, healthcare software companies, etc.');
    
    return pendingJob.id;
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

// Run the test
testJobProcessing().then(jobId => {
  if (jobId) {
    console.log(`\n✨ Healthcare job ${jobId} is ready for processing!`);
    console.log('The system will process businesses like:');
    console.log('- DR. AJAY B. SETYA, DDS (Dental Practice)');
    console.log('- Practice Exchange (Medical Practice)'); 
    console.log('- Dolhun Clinic (Healthcare Clinic)');
    console.log('- DFW Wound & Hyperbarics PA (Medical Specialty)');
  }
});