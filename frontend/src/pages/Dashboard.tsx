import { useState } from 'react';
import { Upload, FileText, Clock, CheckCircle2, TrendingUp } from 'lucide-react';
import { cn } from '@/utils';
import FileUpload from '@/components/FileUpload';

// Enhanced Upload Area component using the real FileUpload component
function UploadArea() {
  const [uploadedJobId, setUploadedJobId] = useState<number | null>(null);
  
  const handleJobCreated = (jobId: number) => {
    setUploadedJobId(jobId);
    // Could add success toast notification here
    console.log(`Job ${jobId} created successfully`);
  };

  return (
    <div className="card p-8">
      <div className="text-center mb-6">
        <div className="mx-auto w-16 h-16 bg-primary-50 rounded-full flex items-center justify-center mb-4">
          <Upload className="w-8 h-8 text-primary-600" />
        </div>
        <h3 className="text-lg font-semibold text-gray-900 mb-2">
          Upload CSV File
        </h3>
        <p className="text-gray-600 max-w-md mx-auto">
          Drop your healthcare leads CSV file here or click to browse. 
          We'll enrich each lead with Google and Yelp ratings.
        </p>
      </div>
      
      {/* Use the real FileUpload component */}
      <FileUpload onJobCreated={handleJobCreated} />
      
      {/* Show success message when job is created */}
      {uploadedJobId && (
        <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-md">
          <p className="text-sm text-green-700">
            Job #{uploadedJobId} created successfully! Processing will begin automatically.
          </p>
        </div>
      )}
    </div>
  );
}

// Stats cards component
function StatsGrid() {
  const stats = [
    {
      label: 'Total Jobs',
      value: '0',
      icon: FileText,
      color: 'text-primary-600 bg-primary-50',
    },
    {
      label: 'Active Jobs',
      value: '0',
      icon: Clock,
      color: 'text-warning-600 bg-warning-50',
    },
    {
      label: 'Completed Jobs',
      value: '0',
      icon: CheckCircle2,
      color: 'text-success-600 bg-success-50',
    },
    {
      label: 'Success Rate',
      value: '0%',
      icon: TrendingUp,
      color: 'text-secondary-600 bg-secondary-50',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
      {stats.map((stat) => (
        <div key={stat.label} className="card p-6">
          <div className="flex items-center gap-4">
            <div className={cn('w-12 h-12 rounded-lg flex items-center justify-center', stat.color)}>
              <stat.icon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-gray-600">{stat.label}</p>
              <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// Recent jobs component
function RecentJobs() {
  return (
    <div className="card p-6">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold text-gray-900">Recent Jobs</h3>
        <button type="button" className="text-sm text-primary-600 hover:text-primary-700 font-medium">
          View All
        </button>
      </div>
      
      <div className="text-center py-12">
        <div className="mx-auto w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-4">
          <FileText className="w-6 h-6 text-gray-400" />
        </div>
        <p className="text-gray-600 mb-2">No jobs yet</p>
        <p className="text-sm text-gray-500">Upload your first CSV file to get started</p>
      </div>
    </div>
  );
}

// System status sidebar
function SystemStatus() {
  const status = [
    { label: 'API Server', status: 'online', color: 'bg-success-500' },
    { label: 'Database', status: 'online', color: 'bg-success-500' },
    { label: 'VPN Connection', status: 'connected', color: 'bg-success-500' },
    { label: 'Rate Limiting', status: 'normal', color: 'bg-success-500' },
  ];

  return (
    <div className="card p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">System Status</h3>
      
      <div className="space-y-3">
        {status.map((item) => (
          <div key={item.label} className="flex items-center justify-between">
            <span className="text-sm text-gray-600">{item.label}</span>
            <div className="flex items-center gap-2">
              <div className={cn('w-2 h-2 rounded-full', item.color)} />
              <span className="text-xs text-gray-500 capitalize">{item.status}</span>
            </div>
          </div>
        ))}
      </div>
      
      <div className="mt-6 pt-4 border-t border-gray-200">
        <div className="text-center">
          <p className="text-xs text-gray-500 mb-1">Last updated</p>
          <p className="text-xs text-gray-600">Just now</p>
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Healthcare Lead Enricher</h1>
          <p className="text-gray-600">
            Upload CSV files to enrich healthcare leads with Google and Yelp ratings
          </p>
        </div>

        {/* Stats Grid */}
        <StatsGrid />

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-3 space-y-8">
            {/* Upload Area */}
            <UploadArea />

            {/* Recent Jobs */}
            <RecentJobs />
          </div>

          {/* Sidebar */}
          <div className="lg:col-span-1">
            <SystemStatus />
          </div>
        </div>
      </div>
    </div>
  );
}