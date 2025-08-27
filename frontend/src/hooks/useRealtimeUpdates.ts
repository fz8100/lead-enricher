/**
 * WebSocket Hooks for Real-time Updates
 * Handles real-time job progress and status updates
 */

import { useEffect, useState, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { toast } from 'react-hot-toast';
import { 
  WebSocketEvent, 
  ProgressUpdateEvent, 
  ErrorNotificationEvent, 
  JobStatusEvent,
  JobProgressResponse 
} from '../types';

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

// Hook for job progress updates
export function useJobProgress(jobId?: number) {
  const { socket, connected } = useWebSocket();
  const [progress, setProgress] = useState<JobProgressResponse['progress'] | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!socket || !connected || !jobId) return;

    setIsLoading(true);

    const handleProgressUpdate = (event: ProgressUpdateEvent) => {
      if (event.jobId === jobId) {
        setProgress(event.data);
        setIsLoading(false);
      }
    };

    const handleJobStatus = (event: JobStatusEvent) => {
      if (event.jobId === jobId) {
        if (event.status === 'COMPLETED' || event.status === 'FAILED') {
          setIsLoading(false);
        }
      }
    };

    socket.on('progress_update', handleProgressUpdate);
    socket.on('job_status', handleJobStatus);

    // Subscribe to updates for this specific job
    socket.emit('subscribe_job', jobId);

    return () => {
      socket.off('progress_update', handleProgressUpdate);
      socket.off('job_status', handleJobStatus);
      socket.emit('unsubscribe_job', jobId);
    };
  }, [socket, connected, jobId]);

  return { progress, isLoading };
}

// Hook for error notifications
export function useErrorNotifications() {
  const { socket, connected } = useWebSocket();

  useEffect(() => {
    if (!socket || !connected) return;

    const handleError = (event: ErrorNotificationEvent) => {
      const { data } = event;
      const platform = data.platform ? ` (${data.platform})` : '';
      
      switch (data.errorType) {
        case 'scraping_blocked':
          toast.error(`Scraping blocked${platform}: ${data.message}`, {
            duration: 5000,
            icon: '🚫'
          });
          break;
        case 'no_match_found':
          toast.warning(`No match found${platform}: ${data.message}`, {
            duration: 3000,
            icon: '❓'
          });
          break;
        case 'validation_failed':
          toast.error(`Validation failed${platform}: ${data.message}`, {
            duration: 4000,
            icon: '⚠️'
          });
          break;
        default:
          toast.error(`Error${platform}: ${data.message}`, {
            duration: 4000
          });
      }
    };

    socket.on('error_notification', handleError);

    return () => {
      socket.off('error_notification', handleError);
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
        case 'COMPLETED':
          toast.success(`Job ${jobId} completed successfully!`, {
            duration: 5000,
            icon: '✅'
          });
          break;
        case 'FAILED':
          toast.error(`Job ${jobId} failed: ${message || 'Unknown error'}`, {
            duration: 8000,
            icon: '❌'
          });
          break;
        case 'PAUSED':
          toast.warning(`Job ${jobId} has been paused`, {
            duration: 3000,
            icon: '⏸️'
          });
          break;
        case 'IN_PROGRESS':
          toast.success(`Job ${jobId} started processing`, {
            duration: 3000,
            icon: '🚀'
          });
          break;
      }
    };

    socket.on('job_status', handleJobStatus);

    return () => {
      socket.off('job_status', handleJobStatus);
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
      setHealth(prev => ({ 
        ...data, 
        lastUpdate: new Date() 
      }));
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

// Hook for batch progress updates (for multiple jobs)
export function useBatchProgress(jobIds: number[]) {
  const { socket, connected } = useWebSocket();
  const [progressMap, setProgressMap] = useState<Record<number, JobProgressResponse['progress']>>({});

  useEffect(() => {
    if (!socket || !connected || jobIds.length === 0) return;

    const handleProgressUpdate = (event: ProgressUpdateEvent) => {
      if (jobIds.includes(event.jobId)) {
        setProgressMap(prev => ({
          ...prev,
          [event.jobId]: event.data
        }));
      }
    };

    socket.on('progress_update', handleProgressUpdate);

    // Subscribe to all job updates
    jobIds.forEach(jobId => {
      socket.emit('subscribe_job', jobId);
    });

    return () => {
      socket.off('progress_update', handleProgressUpdate);
      jobIds.forEach(jobId => {
        socket.emit('unsubscribe_job', jobId);
      });
    };
  }, [socket, connected, jobIds]);

  return progressMap;
}