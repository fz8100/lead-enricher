import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Upload, FileText, Clock, CheckCircle2, TrendingUp, Eye } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/utils';
import Navigation from '@/components/layout/Navigation';
import FileUpload from '@/components/FileUpload';
import { jobsApi } from '@/lib/api';
import type { JobData } from '@/types/job.types';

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

// Recent jobs component with real data
function RecentJobs() {
  const [jobs, setJobs] = useState<JobData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchRecentJobs = async () => {
      try {
        setLoading(true);
        const response = await jobsApi.getJobs({ limit: 5 });
        setJobs(response.data || []);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch jobs');
      } finally {
        setLoading(false);
      }
    };

    fetchRecentJobs();
  }, []);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'PENDING':
        return <Clock className="w-4 h-4 text-yellow-500" />;
      case 'IN_PROGRESS':
        return <Clock className="w-4 h-4 text-blue-500 animate-spin" />;
      case 'PAUSED':
        return <Clock className="w-4 h-4 text-orange-500" />;
      case 'COMPLETED':
        return <CheckCircle2 className="w-4 h-4 text-green-500" />;
      case 'FAILED':
        return <FileText className="w-4 h-4 text-red-500" />;
      default:
        return <FileText className="w-4 h-4 text-gray-500" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'PENDING':
        return 'text-yellow-700 bg-yellow-100';
      case 'IN_PROGRESS':
        return 'text-blue-700 bg-blue-100';
      case 'PAUSED':
        return 'text-orange-700 bg-orange-100';
      case 'COMPLETED':
        return 'text-green-700 bg-green-100';
      case 'FAILED':
        return 'text-red-700 bg-red-100';
      default:
        return 'text-gray-700 bg-gray-100';
    }
  };


  return (
    <div className="card p-6">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-semibold text-gray-900">Recent Jobs</h3>
        <Link 
          to="/jobs" 
          className="text-sm text-primary-600 hover:text-primary-700 font-medium"
        >
          View All
        </Link>
      </div>
      
      {loading ? (
        <div className="text-center py-8">
          <Clock className="w-8 h-8 mx-auto text-gray-400 animate-spin mb-2" />
          <p className="text-gray-600">Loading jobs...</p>
        </div>
      ) : error ? (
        <div className="text-center py-8">
          <FileText className="w-8 h-8 mx-auto text-red-400 mb-2" />
          <p className="text-red-600 mb-2">Error loading jobs</p>
          <p className="text-sm text-gray-500">{error}</p>
        </div>
      ) : jobs.length === 0 ? (
        <div className="text-center py-8">
          <div className="mx-auto w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-4">
            <FileText className="w-6 h-6 text-gray-400" />
          </div>
          <p className="text-gray-600 mb-2">No jobs yet</p>
          <p className="text-sm text-gray-500">Upload your first CSV file to get started</p>
        </div>
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => (
            <div key={job.id} className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50">
              <div className="flex items-center gap-3">
                {getStatusIcon(job.status)}
                <div>
                  <h4 className="text-sm font-medium text-gray-900">{job.filename}</h4>
                  <div className="flex items-center gap-4 text-xs text-gray-500">
                    <span>Job #{job.id}</span>
                    <span>{format(new Date(job.createdAt), 'MMM d, h:mm a')}</span>
                    <span>{job.processedRecords} / {job.totalRecords} processed</span>
                  </div>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <span className={cn('px-2 py-1 rounded-full text-xs font-medium', getStatusColor(job.status))}>
                  {job.status}
                </span>
                <Link
                  to={`/jobs/${job.id}`}
                  className="p-1 text-gray-400 hover:text-gray-600"
                  title="View details"
                >
                  <Eye className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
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
    <div className="min-h-screen bg-gray-50">
      <Navigation />
      
      <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Dashboard</h1>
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