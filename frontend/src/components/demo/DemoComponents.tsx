/**
 * Demo Components for Testing Healthcare UI
 * Simplified components to test the healthcare UI system
 */

import { useState } from 'react';
import { 
  CheckCircle2, 
  AlertTriangle, 
  Info, 
  Clock,
  FileText,
  TrendingUp,
  Download,
  Eye
} from 'lucide-react';
import { cn } from '@/utils';

// Simple stat card for demonstration
interface StatCardProps {
  label: string;
  value: string | number;
  iconColor: string;
  trend?: {
    value: number;
    isPositive: boolean;
  };
}

export function StatCard({ label, value, iconColor, trend }: StatCardProps) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm">
      <div className="flex items-center gap-4">
        <div className={cn('w-12 h-12 rounded-lg flex items-center justify-center', iconColor)}>
          <FileText className="w-6 h-6" />
        </div>
        
        <div className="flex-1">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-600 font-medium">{label}</p>
            {trend && (
              <div className={cn(
                'flex items-center text-xs font-medium',
                trend.isPositive ? 'text-green-600' : 'text-red-600'
              )}>
                <TrendingUp className={cn(
                  'w-3 h-3 mr-1',
                  !trend.isPositive && 'rotate-180'
                )} />
                {trend.value}%
              </div>
            )}
          </div>
          <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
        </div>
      </div>
    </div>
  );
}

// Simple progress bar
interface ProgressBarProps {
  value: number;
  max: number;
  label?: string;
}

export function ProgressBar({ value, max, label }: ProgressBarProps) {
  const percentage = Math.min(Math.max((value / max) * 100, 0), 100);
  
  return (
    <div className="w-full">
      {label && (
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-gray-700">{label}</span>
          <span className="text-sm text-gray-500">{value} / {max}</span>
        </div>
      )}
      
      <div className="w-full bg-gray-200 rounded-full h-2">
        <div
          className="bg-blue-600 h-2 rounded-full transition-all duration-300 ease-out"
          style={{ width: `${percentage}%` }}
          role="progressbar"
          aria-valuenow={value}
          aria-valuemin={0}
          aria-valuemax={max}
        />
      </div>
    </div>
  );
}

// Status indicator
interface StatusIndicatorProps {
  status: 'success' | 'warning' | 'error' | 'info';
  label: string;
}

export function StatusIndicator({ status, label }: StatusIndicatorProps) {
  const getIcon = () => {
    switch (status) {
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-green-500" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
      case 'error':
        return <AlertTriangle className="w-4 h-4 text-red-500" />;
      default:
        return <Info className="w-4 h-4 text-blue-500" />;
    }
  };

  const getColorClass = () => {
    switch (status) {
      case 'success':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'warning':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'error':
        return 'bg-red-100 text-red-800 border-red-200';
      default:
        return 'bg-blue-100 text-blue-800 border-blue-200';
    }
  };

  return (
    <div className={cn(
      'inline-flex items-center gap-2 px-3 py-1 rounded-md text-sm font-medium border',
      getColorClass()
    )}>
      {getIcon()}
      {label}
    </div>
  );
}

// Demo dashboard
export function SimpleDashboard() {
  const [selectedTab, setSelectedTab] = useState('overview');

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Healthcare Lead Enricher
          </h1>
          <p className="text-gray-600">
            Professional lead enrichment with Google Places and Yelp integration
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard
            label="Total Jobs"
            value="12"
            iconColor="text-blue-600 bg-blue-50"
            trend={{ value: 12, isPositive: true }}
          />
          <StatCard
            label="Active Jobs"
            value="3"
            iconColor="text-orange-600 bg-orange-50"
          />
          <StatCard
            label="Completed Jobs"
            value="9"
            iconColor="text-green-600 bg-green-50"
            trend={{ value: 8, isPositive: true }}
          />
          <StatCard
            label="Success Rate"
            value="94%"
            iconColor="text-purple-600 bg-purple-50"
            trend={{ value: 2.3, isPositive: true }}
          />
        </div>

        {/* Navigation Tabs */}
        <div className="bg-white border border-gray-200 rounded-lg">
          <div className="border-b border-gray-200">
            <nav className="flex space-x-8 px-6">
              {[
                { id: 'overview', label: 'Overview' },
                { id: 'jobs', label: 'Jobs' },
                { id: 'review', label: 'Review' },
                { id: 'export', label: 'Export' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSelectedTab(tab.id)}
                  className={cn(
                    'py-4 px-1 border-b-2 font-medium text-sm transition-colors',
                    selectedTab === tab.id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="p-6">
            {selectedTab === 'overview' && <OverviewTab />}
            {selectedTab === 'jobs' && <JobsTab />}
            {selectedTab === 'review' && <ReviewTab />}
            {selectedTab === 'export' && <ExportTab />}
          </div>
        </div>
      </div>
    </div>
  );
}

// Tab Content Components
function OverviewTab() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h3>
          <div className="space-y-4">
            {[
              { name: 'healthcare_leads_batch_1.csv', status: 'completed', progress: 100 },
              { name: 'medical_practices_california.csv', status: 'in_progress', progress: 73 },
              { name: 'dental_clinics_texas.csv', status: 'pending', progress: 0 }
            ].map((job, index) => (
              <div key={`job-${index}-${job.name}`} className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-medium text-gray-900">{job.name}</h4>
                  <StatusIndicator 
                    status={job.status === 'completed' ? 'success' : job.status === 'in_progress' ? 'warning' : 'info'} 
                    label={job.status.replace('_', ' ')}
                  />
                </div>
                <ProgressBar value={job.progress} max={100} />
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-lg font-semibold text-gray-900 mb-4">System Status</h3>
          <div className="space-y-3">
            {[
              { label: 'API Server', status: 'success' },
              { label: 'Database', status: 'success' },
              { label: 'Scraping Service', status: 'warning' },
              { label: 'Rate Limiting', status: 'success' }
            ].map((item, index) => (
              <div key={`status-${index}-${item.label}`} className="flex items-center justify-between">
                <span className="text-sm text-gray-600">{item.label}</span>
                <StatusIndicator status={item.status as 'success' | 'warning' | 'error' | 'info'} label={item.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function JobsTab() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-900">Job History</h3>
        <button className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors">
          New Upload
        </button>
      </div>
      
      <div className="text-center py-12">
        <Clock className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h4 className="text-lg font-semibold text-gray-900 mb-2">Job Management</h4>
        <p className="text-gray-600">Detailed job monitoring would appear here</p>
      </div>
    </div>
  );
}

function ReviewTab() {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-900">Manual Review</h3>
      
      <div className="text-center py-12">
        <Eye className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h4 className="text-lg font-semibold text-gray-900 mb-2">Review Interface</h4>
        <p className="text-gray-600">Manual review for uncertain matches would appear here</p>
      </div>
    </div>
  );
}

function ExportTab() {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-900">Export Data</h3>
      
      <div className="text-center py-12">
        <Download className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <h4 className="text-lg font-semibold text-gray-900 mb-2">Export Manager</h4>
        <p className="text-gray-600">Advanced export functionality would appear here</p>
      </div>
    </div>
  );
}

export default SimpleDashboard;