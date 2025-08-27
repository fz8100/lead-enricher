import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Play, Pause, Download, Trash2, RefreshCw } from 'lucide-react';
import { useJob, useJobs } from '@/hooks/useJobs';
import { useJobProgress as useJobProgressRealtime } from '@/hooks/useRealtimeUpdates';
// import { JobStatus } from '@/types';
type JobStatus = 'pending' | 'running' | 'completed' | 'failed' | 'paused';
import clsx from 'clsx';
import { format } from 'date-fns';

// ========================================
// JOB DETAILS PAGE COMPONENT
// ========================================
export default function JobDetails(): JSX.Element {
  const { id } = useParams<{ id: string }>();
  const jobId = parseInt(id || '0', 10);
  
  const { data: job, isLoading, error, refetch } = useJob(String(jobId));
  const { pause, resume, delete: deleteJob, isPausing, isResuming, isDeleting } = { 
    pause: () => {}, resume: () => {}, delete: () => {}, isPausing: false, isResuming: false, isDeleting: false 
  };
  const { export: exportJob, isExporting } = { export: () => {}, isExporting: false };
  
  // Subscribe to real-time updates
  const realtimeProgress = useJobProgressRealtime(jobId);

  if (isLoading) {
    return <JobDetailsSkeleton />;
  }

  if (error || !job) {
    return <ErrorState message={error?.message || 'Job not found'} />;
  }

  const progressPercentage = progress?.progressPercentage || 0;
  const canPause = job.status === JobStatus.IN_PROGRESS;
  const canResume = job.status === JobStatus.PAUSED;
  const canDelete = job.status !== JobStatus.IN_PROGRESS;
  const canExport = job.status === JobStatus.COMPLETED;

  const handleExport = () => {
    exportJob(jobId, {
      includeOriginalData: true,
      includeEnrichmentData: true,
      includeConfidenceScores: true,
    });
  };

  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <Link
            to="/dashboard"
            className="mr-4 p-2 text-gray-400 hover:text-gray-600 transition-colors"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-3xl font-bold text-gray-900">Job Details</h1>
        </div>
        
        <div className="bg-white rounded-lg border border-gray-200 p-6">
          <div className="flex justify-between items-start">
            <div>
              <h2 className="text-xl font-semibold text-gray-900 mb-2">
                {job.filename}
              </h2>
              <p className="text-gray-600">Job ID: {job.id}</p>
              <p className="text-gray-600">
                Created: {format(new Date(job.createdAt), 'MMM d, yyyy HH:mm')}
              </p>
            </div>
            
            <div className="flex items-center space-x-3">
              {/* Control buttons */}
              {canPause && (
                <button
                  onClick={() => pauseJob(jobId)}
                  disabled={isPausing}
                  className="flex items-center px-3 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 disabled:opacity-50 transition-colors"
                >
                  <Pause className="h-4 w-4 mr-2" />
                  {isPausing ? 'Pausing...' : 'Pause'}
                </button>
              )}
              
              {canResume && (
                <button
                  onClick={() => resumeJob(jobId)}
                  disabled={isResuming}
                  className="flex items-center px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
                >
                  <Play className="h-4 w-4 mr-2" />
                  {isResuming ? 'Resuming...' : 'Resume'}
                </button>
              )}
              
              {canExport && (
                <button
                  onClick={handleExport}
                  disabled={isExporting}
                  className="flex items-center px-3 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors"
                >
                  <Download className="h-4 w-4 mr-2" />
                  {isExporting ? `Exporting... ${exportProgress}%` : 'Export'}
                </button>
              )}
              
              {canDelete && (
                <button
                  onClick={() => deleteJob(jobId)}
                  disabled={isDeleting}
                  className="flex items-center px-3 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  {isDeleting ? 'Deleting...' : 'Delete'}
                </button>
              )}
              
              <button
                onClick={() => refetch()}
                className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Progress section */}
      <div className="grid md:grid-cols-3 gap-6 mb-8">
        <StatsCard
          title="Status"
          value={job.status}
          color={getStatusColor(job.status)}
        />
        <StatsCard
          title="Progress"
          value={`${job.processedRecords} / ${job.totalRecords}`}
          color="blue"
        />
        <StatsCard
          title="Success Rate"
          value={job.totalRecords > 0 ? `${Math.round((job.successfulMatches / job.totalRecords) * 100)}%` : '0%'}
          color="green"
        />
      </div>

      {/* Progress bar */}
      {job.status === JobStatus.IN_PROGRESS && (
        <div className="bg-white rounded-lg border border-gray-200 p-6 mb-8">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Processing Progress</h3>
            <span className="text-gray-600">{progressPercentage}%</span>
          </div>
          
          <div className="w-full bg-gray-200 rounded-full h-4 mb-4">
            <div
              className="bg-primary-500 h-4 rounded-full transition-all duration-300"
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
          
          {progress?.currentLead && (
            <p className="text-sm text-gray-600">
              Currently processing: {progress.currentLead.name || progress.currentLead.organizationName}
            </p>
          )}
        </div>
      )}

      {/* Results summary */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Results Summary</h3>
        
        <div className="grid md:grid-cols-4 gap-6">
          <div className="text-center">
            <div className="text-2xl font-bold text-blue-600">{job.totalRecords}</div>
            <div className="text-sm text-gray-600">Total Leads</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-green-600">{job.successfulMatches}</div>
            <div className="text-sm text-gray-600">Successful Matches</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-red-600">{job.failedMatches}</div>
            <div className="text-sm text-gray-600">Failed Matches</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-600">{job.processedRecords}</div>
            <div className="text-sm text-gray-600">Processed</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ========================================
// STATS CARD COMPONENT
// ========================================
interface StatsCardProps {
  title: string;
  value: string;
  color: 'blue' | 'green' | 'yellow' | 'red' | 'gray';
}

function StatsCard({ title, value, color }: StatsCardProps): JSX.Element {
  const colorClasses = {
    blue: 'text-blue-600',
    green: 'text-green-600',
    yellow: 'text-yellow-600',
    red: 'text-red-600',
    gray: 'text-gray-600',
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6 text-center">
      <div className={clsx('text-2xl font-bold mb-2', colorClasses[color])}>
        {value}
      </div>
      <div className="text-sm text-gray-600">{title}</div>
    </div>
  );
}

// ========================================
// HELPER FUNCTIONS
// ========================================
function getStatusColor(status: JobStatus): 'blue' | 'green' | 'yellow' | 'red' | 'gray' {
  switch (status) {
    case JobStatus.PENDING:
      return 'gray';
    case JobStatus.IN_PROGRESS:
      return 'yellow';
    case JobStatus.PAUSED:
      return 'gray';
    case JobStatus.COMPLETED:
      return 'green';
    case JobStatus.FAILED:
      return 'red';
    default:
      return 'gray';
  }
}

// ========================================
// LOADING SKELETON
// ========================================
function JobDetailsSkeleton(): JSX.Element {
  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
      <div className="animate-pulse">
        <div className="flex items-center mb-8">
          <div className="h-6 w-6 bg-gray-300 rounded mr-4" />
          <div className="h-8 bg-gray-300 rounded w-1/4" />
        </div>
        
        <div className="bg-white rounded-lg border border-gray-200 p-6 mb-8">
          <div className="h-6 bg-gray-300 rounded w-1/3 mb-2" />
          <div className="h-4 bg-gray-200 rounded w-1/6 mb-2" />
          <div className="h-4 bg-gray-200 rounded w-1/4" />
        </div>
        
        <div className="grid md:grid-cols-3 gap-6 mb-8">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white rounded-lg border border-gray-200 p-6">
              <div className="h-8 bg-gray-300 rounded mb-2" />
              <div className="h-4 bg-gray-200 rounded" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ========================================
// ERROR STATE COMPONENT
// ========================================
interface ErrorStateProps {
  message: string;
}

function ErrorState({ message }: ErrorStateProps): JSX.Element {
  return (
    <div className="max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
      <div className="text-center py-12">
        <div className="text-red-400 text-6xl mb-4">⚠️</div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">Error loading job details</h3>
        <p className="text-gray-600">{message}</p>
        <Link
          to="/dashboard"
          className="mt-4 inline-flex items-center px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}