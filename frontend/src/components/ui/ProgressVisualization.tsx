/**
 * Progress Visualization Components
 * Professional progress bars and stage indicators for healthcare workflows
 */

import React from 'react';
import { cn } from '@/utils';
import { 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Loader, 
  Play, 
  Pause, 
  XCircle,
  TrendingUp
} from 'lucide-react';

export interface ProgressStage {
  id: string;
  label: string;
  description?: string;
  status: 'pending' | 'active' | 'completed' | 'failed' | 'skipped';
  duration?: number; // in seconds
  startTime?: Date;
  endTime?: Date;
  progress?: number; // 0-100 for active stages
  metadata?: Record<string, any>;
}

export interface ProgressBarProps {
  value: number;
  max?: number;
  variant?: 'primary' | 'success' | 'warning' | 'error';
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  label?: string;
  animated?: boolean;
  striped?: boolean;
  className?: string;
}

export interface StageIndicatorProps {
  stages: ProgressStage[];
  currentStageId?: string;
  orientation?: 'horizontal' | 'vertical';
  showProgress?: boolean;
  showTiming?: boolean;
  className?: string;
}

export interface JobProgressProps {
  jobId: number;
  filename: string;
  totalRecords: number;
  processedRecords: number;
  successfulMatches: number;
  failedMatches: number;
  currentStage?: string;
  stages?: ProgressStage[];
  averageConfidence?: number;
  processingRate?: number; // records per minute
  estimatedTimeRemaining?: number; // in minutes
  startTime?: Date;
  status: 'pending' | 'running' | 'paused' | 'completed' | 'failed';
  className?: string;
}

export interface CircularProgressProps {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  variant?: 'primary' | 'success' | 'warning' | 'error';
  showLabel?: boolean;
  label?: string;
  className?: string;
}

// Basic Progress Bar Component
export function ProgressBar({ 
  value, 
  max = 100, 
  variant = 'primary', 
  size = 'md', 
  showLabel = false,
  label,
  animated = false,
  striped = false,
  className 
}: ProgressBarProps) {
  const percentage = Math.min(Math.max((value / max) * 100, 0), 100);
  
  const sizeClasses = {
    sm: 'h-1',
    md: 'h-2',
    lg: 'h-3'
  };

  const variantClasses = {
    primary: 'bg-blue-600',
    success: 'bg-green-500',
    warning: 'bg-yellow-500',
    error: 'bg-red-500'
  };

  return (
    <div className={cn('w-full', className)}>
      {showLabel && (
        <div className="flex items-center justify-between mb-1">
          <span className="text-sm font-medium text-gray-700">
            {label || `${Math.round(percentage)}%`}
          </span>
          <span className="text-sm text-gray-500">
            {value} / {max}
          </span>
        </div>
      )}
      
      <div className={cn(
        'w-full bg-gray-200 rounded-full overflow-hidden',
        sizeClasses[size]
      )}>
        <div
          className={cn(
            'h-full rounded-full transition-all duration-300 ease-out',
            variantClasses[variant],
            animated && 'animate-pulse',
            striped && 'bg-gradient-to-r from-transparent via-white/20 to-transparent bg-[length:20px_20px] animate-[slide_1s_linear_infinite]'
          )}
          style={{ width: `${percentage}%` }}
          role="progressbar"
          aria-valuenow={value}
          aria-valuemin={0}
          aria-valuemax={max}
          aria-label={label}
        />
      </div>
    </div>
  );
}

// Circular Progress Component
export function CircularProgress({
  value,
  max = 100,
  size = 120,
  strokeWidth = 8,
  variant = 'primary',
  showLabel = true,
  label,
  className
}: CircularProgressProps) {
  const percentage = Math.min(Math.max((value / max) * 100, 0), 100);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  const variantColors = {
    primary: '#3b82f6',
    success: '#10b981',
    warning: '#f59e0b',
    error: '#ef4444'
  };

  return (
    <div className={cn('relative inline-flex items-center justify-center', className)}>
      <svg
        width={size}
        height={size}
        className="transform -rotate-90"
      >
        {/* Background circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#e5e7eb"
          strokeWidth={strokeWidth}
          fill="transparent"
        />
        
        {/* Progress circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={variantColors[variant]}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          fill="transparent"
          className="transition-all duration-300 ease-out"
        />
      </svg>
      
      {showLabel && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center">
            <div className="text-2xl font-bold text-gray-900">
              {Math.round(percentage)}%
            </div>
            {label && (
              <div className="text-xs text-gray-500 mt-1">
                {label}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Stage Indicator Component
export function StageIndicator({ 
  stages, 
  currentStageId: _currentStageId,
  orientation = 'horizontal',
  showProgress = true,
  showTiming = false,
  className 
}: StageIndicatorProps) {
  const getStageIcon = (stage: ProgressStage) => {
    switch (stage.status) {
      case 'completed':
        return <CheckCircle2 className="w-5 h-5 text-green-500" />;
      case 'failed':
        return <XCircle className="w-5 h-5 text-red-500" />;
      case 'active':
        return <Loader className="w-5 h-5 text-blue-500 animate-spin" />;
      case 'skipped':
        return <AlertCircle className="w-5 h-5 text-gray-400" />;
      default:
        return <Clock className="w-5 h-5 text-gray-400" />;
    }
  };

  const getStageColor = (stage: ProgressStage) => {
    switch (stage.status) {
      case 'completed':
        return 'border-green-500 bg-green-50';
      case 'failed':
        return 'border-red-500 bg-red-50';
      case 'active':
        return 'border-blue-500 bg-blue-50';
      case 'skipped':
        return 'border-gray-300 bg-gray-50';
      default:
        return 'border-gray-300 bg-white';
    }
  };

  const formatDuration = (seconds?: number) => {
    if (!seconds) return '';
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds}s`;
  };

  if (orientation === 'vertical') {
    return (
      <div className={cn('space-y-4', className)}>
        {stages.map((stage, _index) => (
          <div key={stage.id} className="flex items-start gap-4">
            <div className={cn(
              'flex items-center justify-center w-10 h-10 rounded-full border-2 transition-all duration-200',
              getStageColor(stage)
            )}>
              {getStageIcon(stage)}
            </div>
            
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-medium text-gray-900">
                  {stage.label}
                </h4>
                {showTiming && stage.duration && (
                  <span className="text-xs text-gray-500">
                    {formatDuration(stage.duration)}
                  </span>
                )}
              </div>
              
              {stage.description && (
                <p className="text-xs text-gray-500 mt-1">
                  {stage.description}
                </p>
              )}
              
              {showProgress && stage.status === 'active' && stage.progress !== undefined && (
                <div className="mt-2">
                  <ProgressBar
                    value={stage.progress}
                    size="sm"
                    variant="primary"
                    showLabel={false}
                  />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={cn('flex items-center gap-4', className)}>
      {stages.map((stage, index) => (
        <React.Fragment key={stage.id}>
          <div className="flex flex-col items-center gap-2">
            <div className={cn(
              'flex items-center justify-center w-10 h-10 rounded-full border-2 transition-all duration-200',
              getStageColor(stage)
            )}>
              {getStageIcon(stage)}
            </div>
            
            <div className="text-center">
              <p className="text-xs font-medium text-gray-900">
                {stage.label}
              </p>
              {showTiming && stage.duration && (
                <p className="text-xs text-gray-500">
                  {formatDuration(stage.duration)}
                </p>
              )}
            </div>
            
            {showProgress && stage.status === 'active' && stage.progress !== undefined && (
              <div className="w-16">
                <ProgressBar
                  value={stage.progress}
                  size="sm"
                  variant="primary"
                  showLabel={false}
                />
              </div>
            )}
          </div>
          
          {index < stages.length - 1 && (
            <div className="flex-1 h-0.5 bg-gray-200 min-w-8" />
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

// Comprehensive Job Progress Component
export function JobProgress({
  jobId,
  filename,
  totalRecords,
  processedRecords,
  successfulMatches,
  failedMatches,
  currentStage,
  stages,
  averageConfidence,
  processingRate,
  estimatedTimeRemaining,
  startTime,
  status,
  className
}: JobProgressProps) {
  const overallProgress = totalRecords > 0 ? (processedRecords / totalRecords) * 100 : 0;
  const successRate = processedRecords > 0 ? (successfulMatches / processedRecords) * 100 : 0;

  const getStatusIcon = () => {
    switch (status) {
      case 'running':
        return <Play className="w-5 h-5 text-green-500" />;
      case 'paused':
        return <Pause className="w-5 h-5 text-yellow-500" />;
      case 'completed':
        return <CheckCircle2 className="w-5 h-5 text-green-500" />;
      case 'failed':
        return <XCircle className="w-5 h-5 text-red-500" />;
      default:
        return <Clock className="w-5 h-5 text-gray-400" />;
    }
  };

  const formatTimeRemaining = (minutes?: number) => {
    if (!minutes) return 'Calculating...';
    if (minutes < 1) return '< 1 minute';
    if (minutes < 60) return `${Math.round(minutes)} minutes`;
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = Math.round(minutes % 60);
    return `${hours}h ${remainingMinutes}m`;
  };

  const defaultStages: ProgressStage[] = [
    {
      id: 'parsing',
      label: 'Parsing CSV',
      description: 'Reading and validating CSV data',
      status: processedRecords > 0 ? 'completed' : 'pending'
    },
    {
      id: 'enriching',
      label: 'Enriching Data',
      description: 'Scraping Google Places and Yelp',
      status: status === 'running' ? 'active' : processedRecords > 0 ? 'completed' : 'pending',
      ...(status === 'running' && { progress: overallProgress })
    },
    {
      id: 'validation',
      label: 'Validating Matches',
      description: 'Computing confidence scores',
      status: status === 'completed' ? 'completed' : 'pending'
    },
    {
      id: 'export',
      label: 'Preparing Export',
      description: 'Generating enriched CSV',
      status: status === 'completed' ? 'completed' : 'pending'
    }
  ];

  return (
    <div className={cn('healthcare-card', className)}>
      <div className="healthcare-card-header">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {getStatusIcon()}
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                {filename}
              </h3>
              <p className="text-sm text-gray-500">
                Job #{jobId} • {totalRecords} records
              </p>
            </div>
          </div>
          
          <div className="text-right">
            <div className="text-2xl font-bold text-gray-900">
              {Math.round(overallProgress)}%
            </div>
            <div className="text-xs text-gray-500 uppercase tracking-wide">
              {status}
            </div>
          </div>
        </div>
      </div>

      <div className="healthcare-card-body space-y-6">
        {/* Overall Progress */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-700">
              Overall Progress
            </span>
            <span className="text-sm text-gray-500">
              {processedRecords} / {totalRecords}
            </span>
          </div>
          <ProgressBar
            value={processedRecords}
            max={totalRecords}
            variant="primary"
            size="lg"
            animated={status === 'running'}
            striped={status === 'running'}
          />
        </div>

        {/* Stage Progress */}
        {stages && stages.length > 0 ? (
          <StageIndicator
            stages={stages}
            {...(currentStage && { currentStageId: currentStage })}
            showProgress={true}
            showTiming={true}
          />
        ) : (
          <StageIndicator
            stages={defaultStages}
            showProgress={true}
          />
        )}

        {/* Statistics Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="text-center p-3 bg-green-50 rounded-lg">
            <div className="text-lg font-bold text-green-600">
              {successfulMatches}
            </div>
            <div className="text-xs text-green-700">Successful</div>
          </div>
          
          <div className="text-center p-3 bg-red-50 rounded-lg">
            <div className="text-lg font-bold text-red-600">
              {failedMatches}
            </div>
            <div className="text-xs text-red-700">Failed</div>
          </div>
          
          <div className="text-center p-3 bg-blue-50 rounded-lg">
            <div className="text-lg font-bold text-blue-600">
              {Math.round(successRate)}%
            </div>
            <div className="text-xs text-blue-700">Success Rate</div>
          </div>
          
          <div className="text-center p-3 bg-purple-50 rounded-lg">
            <div className="text-lg font-bold text-purple-600">
              {averageConfidence ? Math.round(averageConfidence) : '--'}%
            </div>
            <div className="text-xs text-purple-700">Avg Confidence</div>
          </div>
        </div>

        {/* Performance Metrics */}
        {(processingRate || estimatedTimeRemaining) && (
          <div className="flex items-center justify-between text-sm text-gray-600 pt-4 border-t border-gray-200">
            {processingRate && (
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4" />
                <span>{Math.round(processingRate)} records/min</span>
              </div>
            )}
            
            {estimatedTimeRemaining && status === 'running' && (
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4" />
                <span>{formatTimeRemaining(estimatedTimeRemaining)} remaining</span>
              </div>
            )}
            
            {startTime && (
              <div className="text-xs text-gray-500">
                Started {startTime.toLocaleTimeString()}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default {
  ProgressBar,
  CircularProgress,
  StageIndicator,
  JobProgress
};