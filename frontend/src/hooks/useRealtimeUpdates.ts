/**
 * WebSocket Hooks for Real-time Updates
 * Handles real-time job progress and status updates
 */

import { useEffect, useState, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { toast } from 'react-hot-toast';
import type { 
  ProgressUpdateEvent, 
  ErrorNotificationEvent, 
  JobStatusEvent,
  JobProgressResponse,
  ApifyProgressEvent,
  ApifyStatusEvent,
  ApifyErrorEvent
} from '../types';
import type { ProgressUpdate } from '../types/job.types';

interface WebSocketConfig {
  url?: string;
  autoConnect?: boolean;
  reconnectAttempts?: number;
  reconnectDelay?: number;
}

interface RealtimeState {
  connected: boolean;
  connecting: boolean;
  error: string | null;
  lastUpdate: Date | null;
}

// Custom hook for WebSocket connection management
export function useWebSocket(config: WebSocketConfig = {}) {
  const {
    url = process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000',
    autoConnect = true,
    reconnectAttempts = 5,
    reconnectDelay = 1000
  } = config;

  const socketRef = useRef<Socket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectCountRef = useRef(0);

  const [state, setState] = useState<RealtimeState>({
    connected: false,
    connecting: false,
    error: null,
    lastUpdate: null
  });

  const connect = useCallback(() => {
    if (socketRef.current?.connected) return;

    setState(prev => ({ ...prev, connecting: true, error: null }));

    try {
      socketRef.current = io(url, {
        transports: ['websocket', 'polling'],
        timeout: 20000,
        reconnection: false, // We handle reconnection manually
      });

      socketRef.current.on('connect', () => {
        console.log('WebSocket connected');
        reconnectCountRef.current = 0;
        setState(prev => ({ 
          ...prev, 
          connected: true, 
          connecting: false, 
          error: null,
          lastUpdate: new Date()
        }));
        toast.success('Real-time updates connected', { duration: 2000 });
      });

      socketRef.current.on('disconnect', (reason) => {
        console.log('WebSocket disconnected:', reason);
        setState(prev => ({ 
          ...prev, 
          connected: false, 
          connecting: false,
          error: `Disconnected: ${reason}`
        }));

        // Attempt to reconnect if not manually disconnected
        if (reason !== 'io client disconnect' && reconnectCountRef.current < reconnectAttempts) {
          const delay = reconnectDelay * Math.pow(2, reconnectCountRef.current);
          console.log(`Attempting to reconnect in ${delay}ms (attempt ${reconnectCountRef.current + 1})`);
          
          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectCountRef.current++;
            connect();
          }, delay);
        } else if (reconnectCountRef.current >= reconnectAttempts) {
          toast.error('Lost connection to server. Please refresh the page.', { 
            duration: 10000 
          });
        }
      });

      socketRef.current.on('connect_error', (error) => {
        console.error('WebSocket connection error:', error);
        setState(prev => ({ 
          ...prev, 
          connected: false, 
          connecting: false, 
          error: error.message 
        }));
      });

    } catch (error) {
      console.error('Failed to create WebSocket connection:', error);
      setState(prev => ({ 
        ...prev, 
        connecting: false, 
        error: 'Failed to initialize connection' 
      }));
    }
  }, [url, reconnectAttempts, reconnectDelay]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    
    setState(prev => ({ 
      ...prev, 
      connected: false, 
      connecting: false 
    }));
  }, []);

  useEffect(() => {
    if (autoConnect) {
      connect();
    }

    return () => {
      disconnect();
    };
  }, [autoConnect, connect, disconnect]);

  return {
    socket: socketRef.current,
    ...state,
    connect,
    disconnect
  };
}

// Hook for job progress updates (enhanced for Apify)
export function useJobProgress(jobId?: number) {
  const { socket, connected } = useWebSocket();
  const [progress, setProgress] = useState<JobProgressResponse | null>(null);
  const [apifyProgress, setApifyProgress] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!socket || !connected || !jobId) return;

    setIsLoading(true);

    const handleProgressUpdate = (event: ProgressUpdateEvent) => {
      if (event.jobId === jobId.toString()) {
        const progressData = event.data as unknown as ProgressUpdate;
        const calculatedProgress = progressData.totalRecords > 0 
          ? Math.round((progressData.processedRecords / progressData.totalRecords) * 100) 
          : 0;
        setProgress({
          jobId: progressData.jobId.toString(),
          status: 'running' as const,
          progress: calculatedProgress,
          processedRecords: progressData.processedRecords,
          totalRecords: progressData.totalRecords,
          currentPhase: 'processing',
          ...(progressData.estimatedTimeRemaining !== undefined && {
            estimatedTimeRemaining: progressData.estimatedTimeRemaining
          })
        });
        setIsLoading(false);
      }
    };

    const handleJobStatus = (event: JobStatusEvent) => {
      if (event.jobId === jobId.toString()) {
        if (event.status === 'completed' || event.status === 'failed') {
          setIsLoading(false);
        }
      }
    };

    const handleApifyProgress = (event: ApifyProgressEvent) => {
      if (event.jobId === jobId.toString()) {
        setApifyProgress(event.data);
        setIsLoading(false);
      }
    };

    const handleApifyStatus = (event: ApifyStatusEvent) => {
      if (event.jobId === jobId.toString()) {
        setApifyProgress((prev: any) => ({
          ...prev,
          status: event.data.newStatus,
          phase: event.data.phase,
          message: event.data.message
        }));
        
        if (event.data.newStatus === 'SUCCEEDED' || event.data.newStatus === 'FAILED') {
          setIsLoading(false);
        }
      }
    };

    socket.on('progress_update', handleProgressUpdate);
    socket.on('job_status', handleJobStatus);
    socket.on('apify_progress', handleApifyProgress);
    socket.on('apify_status_change', handleApifyStatus);

    // Subscribe to updates for this specific job
    socket.emit('subscribe_job', jobId);
    socket.emit('subscribe_apify_job', jobId);

    return () => {
      socket.off('progress_update', handleProgressUpdate);
      socket.off('job_status', handleJobStatus);
      socket.off('apify_progress', handleApifyProgress);
      socket.off('apify_status_change', handleApifyStatus);
      socket.emit('unsubscribe_job', jobId);
      socket.emit('unsubscribe_apify_job', jobId);
    };
  }, [socket, connected, jobId]);

  return { progress, apifyProgress, isLoading };
}

// Hook for error notifications
export function useErrorNotifications() {
  const { socket, connected } = useWebSocket();

  useEffect(() => {
    if (!socket || !connected) return;

    const handleError = (event: ErrorNotificationEvent) => {
      const { data } = event;
      const { error } = data;
      const errorMessage = error?.message || 'Unknown error';
      
      toast.error(`Error: ${errorMessage}`, {
        duration: 4000
      });
    };

    const handleApifyError = (event: ApifyErrorEvent) => {
      const { data } = event;
      const errorMessage = `Apify Run Error: ${data.error.message}`;
      
      switch (data.error.type) {
        case 'ACTOR_RUN_FAILED':
          toast.error(`Apify Actor Failed: ${data.error.message}`, {
            duration: 8000,
            icon: '🚫'
          });
          break;
        case 'TIMEOUT':
          toast.error(`Apify Run Timed Out: ${data.error.message}`, {
            duration: 6000,
            icon: '⏱️'
          });
          break;
        case 'OUT_OF_MEMORY':
          toast.error(`Apify Run Out of Memory: ${data.error.message}`, {
            duration: 7000,
            icon: '💾'
          });
          break;
        default:
          toast.error(errorMessage, {
            duration: 5000,
            icon: '❌'
          });
      }
    };

    socket.on('error_notification', handleError);
    socket.on('apify_error', handleApifyError);

    return () => {
      socket.off('error_notification', handleError);
      socket.off('apify_error', handleApifyError);
    };
  }, [socket, connected]);
}

// Hook for real-time dashboard stats
export function useDashboardStats() {
  const { socket, connected } = useWebSocket();
  const [stats, setStats] = useState({
    totalJobs: 0,
    activeJobs: 0,
    completedJobs: 0,
    successRate: 0,
    systemHealth: 'healthy' as 'healthy' | 'warning' | 'error'
  });

  useEffect(() => {
    if (!socket || !connected) return;

    const handleStatsUpdate = (data: typeof stats) => {
      setStats(data);
    };

    socket.on('dashboard_stats', handleStatsUpdate);
    socket.emit('subscribe_dashboard');

    return () => {
      socket.off('dashboard_stats', handleStatsUpdate);
      socket.emit('unsubscribe_dashboard');
    };
  }, [socket, connected]);

  return stats;
}

// Hook for job status changes with notifications
export function useJobStatusNotifications() {
  const { socket, connected } = useWebSocket();

  useEffect(() => {
    if (!socket || !connected) return;

    const handleJobStatus = (event: JobStatusEvent) => {
      const { jobId, status, message } = event;
      
      switch (status) {
        case 'completed':
          toast.success(`Job ${jobId} completed successfully!`, {
            duration: 5000,
            icon: '✅'
          });
          break;
        case 'failed':
          toast.error(`Job ${jobId} failed: ${message || 'Unknown error'}`, {
            duration: 8000,
            icon: '❌'
          });
          break;
        case 'paused':
          toast(`Job ${jobId} has been paused`, {
            duration: 3000,
            icon: '⏸️'
          });
          break;
        case 'running':
          toast.success(`Job ${jobId} started processing`, {
            duration: 3000,
            icon: '🚀'
          });
          break;
      }
    };

    const handleApifyStatus = (event: ApifyStatusEvent) => {
      const { jobId, data } = event;
      const { newStatus, message } = data;
      
      switch (newStatus) {
        case 'RUNNING':
          toast.success(`Apify Actor started for Job ${jobId}`, {
            duration: 4000,
            icon: '🤖'
          });
          break;
        case 'SUCCEEDED':
          toast.success(`Apify Actor completed successfully for Job ${jobId}`, {
            duration: 5000,
            icon: '✅'
          });
          break;
        case 'FAILED':
          toast.error(`Apify Actor failed for Job ${jobId}: ${message || 'Unknown error'}`, {
            duration: 8000,
            icon: '❌'
          });
          break;
        case 'TIMED-OUT':
          toast.error(`Apify Actor timed out for Job ${jobId}`, {
            duration: 7000,
            icon: '⏱️'
          });
          break;
        case 'ABORTED':
          toast(`Apify Actor aborted for Job ${jobId}`, {
            duration: 4000,
            icon: '⏹️'
          });
          break;
      }
    };

    socket.on('job_status', handleJobStatus);
    socket.on('apify_status_change', handleApifyStatus);

    return () => {
      socket.off('job_status', handleJobStatus);
      socket.off('apify_status_change', handleApifyStatus);
    };
  }, [socket, connected]);
}

// Hook for monitoring system health
export function useSystemHealth() {
  const { socket, connected } = useWebSocket();
  const [health, setHealth] = useState({
    api: 'unknown' as 'online' | 'offline' | 'unknown',
    database: 'unknown' as 'online' | 'offline' | 'unknown',
    scraping: 'unknown' as 'normal' | 'limited' | 'blocked' | 'unknown',
    rateLimit: 'unknown' as 'normal' | 'warning' | 'critical' | 'unknown',
    lastUpdate: null as Date | null
  });

  useEffect(() => {
    if (!socket || !connected) return;

    const handleHealthUpdate = (data: Omit<typeof health, 'lastUpdate'>) => {
      setHealth({ 
        ...data, 
        lastUpdate: new Date() 
      });
    };

    socket.on('system_health', handleHealthUpdate);
    socket.emit('subscribe_health');

    // Request initial health status
    socket.emit('get_health_status');

    return () => {
      socket.off('system_health', handleHealthUpdate);
      socket.emit('unsubscribe_health');
    };
  }, [socket, connected]);

  return health;
}

// Hook for Apify run monitoring notifications
export function useApifyNotifications() {
  const { socket, connected } = useWebSocket();

  useEffect(() => {
    if (!socket || !connected) return;

    const handleApifyProgress = (event: ApifyProgressEvent) => {
      const { data } = event;
      
      // Show progress milestones
      if (data.processedRecords && data.totalRecords) {
        const progress = Math.round((data.processedRecords / data.totalRecords) * 100);
        
        if (progress % 25 === 0 && progress > 0) {
          toast(`Apify Progress: ${progress}% complete (${data.processedRecords}/${data.totalRecords} records)`, {
            duration: 3000,
            icon: '📊'
          });
        }
      }
    };

    socket.on('apify_progress', handleApifyProgress);

    return () => {
      socket.off('apify_progress', handleApifyProgress);
    };
  }, [socket, connected]);
}

// Enhanced hook for Apify system monitoring
export function useApifySystemHealth() {
  const { socket, connected } = useWebSocket();
  const [apifyHealth, setApifyHealth] = useState({
    api: 'unknown' as 'online' | 'offline' | 'unknown',
    actors: 'unknown' as 'available' | 'limited' | 'unavailable' | 'unknown',
    datasets: 'unknown' as 'accessible' | 'limited' | 'inaccessible' | 'unknown',
    rateLimit: 'unknown' as 'normal' | 'warning' | 'critical' | 'unknown',
    accountUsage: {
      usedUsd: 0,
      limitUsd: 0,
      percentage: 0
    },
    lastUpdate: null as Date | null
  });

  useEffect(() => {
    if (!socket || !connected) return;

    const handleApifyHealthUpdate = (data: Omit<typeof apifyHealth, 'lastUpdate'>) => {
      setApifyHealth({ 
        ...data, 
        lastUpdate: new Date() 
      });
    };

    socket.on('apify_health', handleApifyHealthUpdate);
    socket.emit('subscribe_apify_health');

    // Request initial health status
    socket.emit('get_apify_health_status');

    return () => {
      socket.off('apify_health', handleApifyHealthUpdate);
      socket.emit('unsubscribe_apify_health');
    };
  }, [socket, connected]);

  return apifyHealth;
}

// Hook for Apify-specific progress tracking
export function useApifyProgress(runId?: string) {
  const { socket, connected } = useWebSocket();
  const [apifyStatus, setApifyStatus] = useState<string | null>(null);
  const [apifyProgress, setApifyProgress] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!socket || !connected || !runId) return;

    setIsLoading(true);

    const handleApifyProgress = (event: ApifyProgressEvent) => {
      if (event.data.runId === runId) {
        setApifyProgress(event.data);
        setIsLoading(false);
      }
    };

    const handleApifyStatus = (event: ApifyStatusEvent) => {
      if (event.data.runId === runId) {
        setApifyStatus(event.data.newStatus);
        if (event.data.newStatus === 'SUCCEEDED' || event.data.newStatus === 'FAILED') {
          setIsLoading(false);
        }
      }
    };

    socket.on('apify_progress', handleApifyProgress);
    socket.on('apify_status_change', handleApifyStatus);

    // Subscribe to Apify run updates
    socket.emit('subscribe_apify_run', runId);

    return () => {
      socket.off('apify_progress', handleApifyProgress);
      socket.off('apify_status_change', handleApifyStatus);
      socket.emit('unsubscribe_apify_run', runId);
    };
  }, [socket, connected, runId]);

  return { apifyStatus, apifyProgress, isLoading };
}

// Hook for batch progress updates (for multiple jobs)
export function useBatchProgress(jobIds: number[]) {
  const { socket, connected } = useWebSocket();
  const [progressMap, setProgressMap] = useState<Record<number, JobProgressResponse>>({});

  useEffect(() => {
    if (!socket || !connected || jobIds.length === 0) return;

    const handleProgressUpdate = (event: ProgressUpdateEvent) => {
      const jobIdNum = parseInt(event.jobId);
      if (jobIds.includes(jobIdNum)) {
        setProgressMap(prev => ({
          ...prev,
          [jobIdNum]: event.data as JobProgressResponse
        }));
      }
    };

    const handleApifyProgress = (event: ApifyProgressEvent) => {
      const jobIdNum = parseInt(event.jobId);
      if (jobIds.includes(jobIdNum)) {
        setProgressMap(prev => ({
          ...prev,
          [jobIdNum]: {
            ...prev[jobIdNum],
            apifyStatus: event.data.status,
            apifyPhase: event.data.phase
          } as JobProgressResponse
        }));
      }
    };

    socket.on('progress_update', handleProgressUpdate);
    socket.on('apify_progress', handleApifyProgress);

    // Subscribe to all job updates
    jobIds.forEach(jobId => {
      socket.emit('subscribe_job', jobId);
      socket.emit('subscribe_apify_job', jobId);
    });

    return () => {
      socket.off('progress_update', handleProgressUpdate);
      socket.off('apify_progress', handleApifyProgress);
      jobIds.forEach(jobId => {
        socket.emit('unsubscribe_job', jobId);
        socket.emit('unsubscribe_apify_job', jobId);
      });
    };
  }, [socket, connected, jobIds]);

  return progressMap;
}