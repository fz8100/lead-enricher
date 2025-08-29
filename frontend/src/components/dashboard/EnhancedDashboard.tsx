/**
 * Enhanced Dashboard with Real-time Monitoring
 * Professional healthcare UI with comprehensive job monitoring
 */

import React, { useState } from 'react';
import { 
  Activity, 
  FileText, 
  Clock, 
  CheckCircle2, 
  TrendingUp, 
  Database,
  Wifi,
  RefreshCw,
  Eye,
  Download,
  Pause,
  BarChart3
} from 'lucide-react';
import { cn } from '@/utils';
import { 
  useDashboardStats, 
  useSystemHealth, 
  useErrorNotifications,
  useJobStatusNotifications 
} from '@/hooks/useRealtimeUpdates';
import type { JobData } from '@/types/job.types';

interface DashboardProps {
  className?: string;
}

interface StatCardProps {
  label: string;
  value: string | number;
  icon: React.ComponentType<React.ComponentProps<'svg'>>;
  color: string;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  isLoading?: boolean;
}

interface SystemStatusProps {
  health: ReturnType<typeof useSystemHealth>;
  onRefresh: () => void;
}

interface QuickActionsProps {
  onNewUpload: () => void;
  onPauseAll: () => void;
  onExportRecent: () => void;
  onViewReports: () => void;
  hasActiveJobs: boolean;
}

// Stat Card Component
function StatCard({ 
  label, 
  value, 
  icon: Icon, 
  color, 
  trend, 
  isLoading = false 
}: StatCardProps) {
  if (isLoading) {
    return (
      <div className="healthcare-card healthcare-card-body">
        <div className="flex items-center gap-4">
          <div className={cn('w-12 h-12 rounded-lg flex items-center justify-center loading-skeleton', color)} />
          <div className="flex-1">
            <div className="h-4 w-20 loading-skeleton mb-2" />
            <div className="h-8 w-16 loading-skeleton" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="healthcare-card healthcare-card-body">
      <div className="flex items-center gap-4">
        <div className={cn('w-12 h-12 rounded-lg flex items-center justify-center', color)}>
          <Icon className="w-6 h-6" />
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
                {Math.abs(trend.value)}%
              </div>
            )}
          </div>
          <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
        </div>
      </div>
    </div>
  );
}

// System Health Status Component
function SystemStatus({ health, onRefresh }: SystemStatusProps) {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'online':
      case 'normal':
        return 'bg-green-500';
      case 'warning':
      case 'limited':
        return 'bg-yellow-500';
      case 'offline':
      case 'blocked':
      case 'critical':
        return 'bg-red-500';
      default:
        return 'bg-gray-400';
    }
  };

  const getStatusText = (key: string, value: string) => {
    const statusMap: Record<string, Record<string, string>> = {
      api: { online: 'Online', offline: 'Offline', unknown: 'Checking...' },
      database: { online: 'Connected', offline: 'Disconnected', unknown: 'Checking...' },
      scraping: { 
        normal: 'Normal', 
        limited: 'Limited', 
        blocked: 'Blocked', 
        unknown: 'Checking...' 
      },
      rateLimit: { 
        normal: 'Normal', 
        warning: 'Warning', 
        critical: 'Critical', 
        unknown: 'Checking...' 
      }
    };
    
    return statusMap[key]?.[value] ?? value;
  };

  return (
    <div className="healthcare-card">
      <div className="healthcare-card-header">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">System Health</h3>
          <button
            onClick={onRefresh}
            className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
            aria-label="Refresh system status"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>
      
      <div className="healthcare-card-body">
        <div className="space-y-4">
          {[
            { key: 'api', label: 'API Server', icon: Database },
            { key: 'database', label: 'Database', icon: Database },
            { key: 'scraping', label: 'Scraping Service', icon: Activity },
            { key: 'rateLimit', label: 'Rate Limiting', icon: Wifi }
          ].map(({ key, label, icon: Icon }) => (
            <div key={key} className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Icon className="w-4 h-4 text-gray-500" />
                <span className="text-sm text-gray-700 font-medium">{label}</span>
              </div>
              <div className="flex items-center gap-2">
                <div 
                  className={cn('w-2 h-2 rounded-full', getStatusColor(health[key as keyof typeof health] as string))}
                  aria-label={`${label} status`}
                />
                <span className="text-xs text-gray-500 capitalize font-medium">
                  {getStatusText(key, health[key as keyof typeof health] as string)}
                </span>
              </div>
            </div>
          ))}
        </div>
        
        {health.lastUpdate && (
          <div className="mt-6 pt-4 border-t border-gray-200">
            <div className="text-center">
              <p className="text-xs text-gray-500 mb-1">Last updated</p>
              <p className="text-xs text-gray-600 font-medium">
                {health.lastUpdate.toLocaleTimeString()}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Quick Actions Component
function QuickActions({ 
  onNewUpload, 
  onPauseAll, 
  onExportRecent, 
  onViewReports, 
  hasActiveJobs 
}: QuickActionsProps) {
  return (
    <div className="healthcare-card">
      <div className="healthcare-card-header">
        <h3 className="text-lg font-semibold text-gray-900">Quick Actions</h3>
      </div>
      
      <div className="healthcare-card-body">
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={onNewUpload}
            className="btn-primary flex items-center justify-center gap-2 py-3"
          >
            <FileText className="w-4 h-4" />
            New Upload
          </button>
          
          <button
            onClick={hasActiveJobs ? onPauseAll : onViewReports}
            className={cn(
              'flex items-center justify-center gap-2 py-3 border rounded-md transition-colors',
              hasActiveJobs 
                ? 'btn-warning' 
                : 'btn-outline'
            )}
          >
            {hasActiveJobs ? (
              <>
                <Pause className="w-4 h-4" />
                Pause All
              </>
            ) : (
              <>
                <BarChart3 className="w-4 h-4" />
                Reports
              </>
            )}
          </button>
          
          <button
            onClick={onExportRecent}
            className="btn-outline flex items-center justify-center gap-2 py-3"
          >
            <Download className="w-4 h-4" />
            Export
          </button>
          
          <button
            onClick={onViewReports}
            className="btn-outline flex items-center justify-center gap-2 py-3"
          >
            <Eye className="w-4 h-4" />
            View All
          </button>
        </div>
      </div>
    </div>
  );
}

// Active Jobs Monitor
function ActiveJobsMonitor() {
  // This would be populated from API data
  const [activeJobs] = useState<JobData[]>([]);

  if (activeJobs.length === 0) {
    return (
      <div className="healthcare-card">
        <div className="healthcare-card-header">
          <h3 className="text-lg font-semibold text-gray-900">Active Jobs</h3>
        </div>
        <div className="healthcare-card-body">
          <div className="text-center py-8">
            <div className="mx-auto w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-4">
              <Clock className="w-6 h-6 text-gray-400" />
            </div>
            <p className="text-gray-600 mb-2">No active jobs</p>
            <p className="text-sm text-gray-500">Jobs will appear here when processing</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="healthcare-card">
      <div className="healthcare-card-header">
        <h3 className="text-lg font-semibold text-gray-900">Active Jobs</h3>
      </div>
      <div className="healthcare-card-body">
        <div className="space-y-4">
          {activeJobs.map((job) => {
            // Type guard to ensure safe access to job properties
            const jobId = typeof job.id === 'number' ? job.id : 0;
            const filename = typeof job.filename === 'string' ? job.filename : 'Unknown';
            const processedRecords = typeof job.processedRecords === 'number' ? job.processedRecords : 0;
            const totalRecords = typeof job.totalRecords === 'number' ? job.totalRecords : 1;
            const status = typeof job.status === 'string' ? job.status : 'unknown';
            const progressPercentage = totalRecords > 0 ? Math.round((processedRecords / totalRecords) * 100) : 0;
            
            return (
              <div key={jobId} className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="font-medium text-gray-900">{filename}</p>
                    <p className="text-sm text-gray-500">
                      {processedRecords} / {totalRecords} processed
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-gray-900">
                      {progressPercentage}%
                    </p>
                    <p className="text-xs text-gray-500">{status}</p>
                  </div>
                </div>
                <div className="progress-bar">
                  <div 
                    className="progress-fill" 
                    style={{ width: `${progressPercentage}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// Performance Metrics Component
function PerformanceMetrics() {
  const metrics = {
    avgProcessingTime: 2.3, // seconds per record
    requestsPerMinute: 45,
    errorRate: 1.2,
    successRate: 94.8
  };

  return (
    <div className="healthcare-card">
      <div className="healthcare-card-header">
        <h3 className="text-lg font-semibold text-gray-900">Performance Metrics</h3>
      </div>
      <div className="healthcare-card-body">
        <div className="grid grid-cols-2 gap-4">
          <div className="text-center">
            <p className="text-2xl font-bold text-blue-600">{metrics.avgProcessingTime}s</p>
            <p className="text-xs text-gray-500">Avg Processing Time</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-green-600">{metrics.requestsPerMinute}</p>
            <p className="text-xs text-gray-500">Requests/Min</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-red-600">{metrics.errorRate}%</p>
            <p className="text-xs text-gray-500">Error Rate</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-green-600">{metrics.successRate}%</p>
            <p className="text-xs text-gray-500">Success Rate</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// Main Enhanced Dashboard Component
export function EnhancedDashboard({ className }: DashboardProps) {
  const dashboardStats = useDashboardStats();
  const systemHealth = useSystemHealth();
  
  // Enable error notifications and job status notifications
  useErrorNotifications();
  useJobStatusNotifications();


  const handleRefreshHealth = async () => {
    // Simulate refresh delay
    // Could add loading state here if needed
  };

  const handleQuickActions = {
    newUpload: () => {
      // Navigate to upload page or open upload modal
      // Opening upload interface - action to be implemented
    },
    pauseAll: () => {
      // Pause all active jobs
      // Pausing all active jobs - action to be implemented
    },
    exportRecent: () => {
      // Open export interface
      // Opening export interface - action to be implemented
    },
    viewReports: () => {
      // Navigate to reports/analytics page
      // Opening reports interface - action to be implemented
    }
  };

  return (
    <div className={cn('space-y-8', className)}>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Healthcare Lead Enricher
        </h1>
        <p className="text-gray-600">
          Professional lead enrichment with Google Places and Yelp integration
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          label="Total Jobs"
          value={dashboardStats.totalJobs}
          icon={FileText}
          color="text-blue-600 bg-blue-50"
          trend={{ value: 12, isPositive: true }}
        />
        <StatCard
          label="Active Jobs"
          value={dashboardStats.activeJobs}
          icon={Clock}
          color="text-orange-600 bg-orange-50"
        />
        <StatCard
          label="Completed Jobs"
          value={dashboardStats.completedJobs}
          icon={CheckCircle2}
          color="text-green-600 bg-green-50"
          trend={{ value: 8, isPositive: true }}
        />
        <StatCard
          label="Success Rate"
          value={`${dashboardStats.successRate}%`}
          icon={TrendingUp}
          color="text-purple-600 bg-purple-50"
          trend={{ value: 2.3, isPositive: true }}
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column - Jobs and Performance */}
        <div className="lg:col-span-2 space-y-8">
          <ActiveJobsMonitor />
          <PerformanceMetrics />
        </div>

        {/* Right Column - System Status and Quick Actions */}
        <div className="space-y-8">
          <SystemStatus 
            health={systemHealth} 
            onRefresh={() => void handleRefreshHealth()} 
          />
          <QuickActions
            onNewUpload={handleQuickActions.newUpload}
            onPauseAll={handleQuickActions.pauseAll}
            onExportRecent={handleQuickActions.exportRecent}
            onViewReports={handleQuickActions.viewReports}
            hasActiveJobs={dashboardStats.activeJobs > 0}
          />
        </div>
      </div>
    </div>
  );
}

export default EnhancedDashboard;