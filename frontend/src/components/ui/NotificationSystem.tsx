/**
 * Professional Notification System
 * Healthcare-appropriate toast notifications and user feedback
 */

import { useState, useEffect, createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  AlertCircle,
  Info,
  X,
  AlertTriangle,
  Loader,
  Zap
} from 'lucide-react';
import { cn } from '@/utils';

export type NotificationType = 
  | 'success' 
  | 'error' 
  | 'warning' 
  | 'info' 
  | 'loading' 
  | 'healthcare' 
  | 'security'
  | 'performance';

export interface NotificationAction {
  label: string;
  action: () => void;
  variant?: 'primary' | 'secondary';
}

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message?: string;
  duration?: number; // in milliseconds, 0 for persistent
  dismissible?: boolean;
  actions?: NotificationAction[];
  metadata?: {
    jobId?: number;
    leadId?: number;
    platform?: string;
    errorCode?: string;
    timestamp?: Date;
    category?: 'system' | 'job' | 'user' | 'scraping' | 'validation';
  };
  position?: NotificationPosition;
}

export type NotificationPosition = 
  | 'top-left' 
  | 'top-right' 
  | 'bottom-left' 
  | 'bottom-right' 
  | 'top-center' 
  | 'bottom-center';

interface NotificationContextValue {
  notifications: Notification[];
  addNotification: (notification: Omit<Notification, 'id'>) => string;
  removeNotification: (id: string) => void;
  clearAll: () => void;
  updateNotification: (id: string, updates: Partial<Notification>) => void;
}

interface NotificationProviderProps {
  children: ReactNode;
  defaultPosition?: NotificationPosition;
  maxNotifications?: number;
}

interface ToastProps {
  notification: Notification;
  onDismiss: (id: string) => void;
  className?: string;
}

interface NotificationContainerProps {
  notifications: Notification[];
  position: NotificationPosition;
  onDismiss: (id: string) => void;
}

// Context
const NotificationContext = createContext<NotificationContextValue | null>(null);

// Hook for using notifications
export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
}

// Helper hooks for specific notification types
export function useHealthcareNotifications() {
  const { addNotification } = useNotifications();

  const notifyScrapingBlocked = (platform: string, jobId: number) => {
    return addNotification({
      type: 'warning',
      title: 'Scraping Rate Limited',
      message: `${platform} has temporarily blocked requests. Will retry automatically.`,
      duration: 8000,
      metadata: { platform, jobId, category: 'scraping' },
      actions: [
        {
          label: 'View Job',
          action: () => console.log(`Navigate to job ${jobId}`)
        }
      ]
    });
  };

  const notifyDataValidationIssue = (leadId: number, issue: string) => {
    return addNotification({
      type: 'healthcare',
      title: 'Data Validation Alert',
      message: `Lead ${leadId}: ${issue}`,
      duration: 6000,
      metadata: { leadId, category: 'validation' },
      actions: [
        {
          label: 'Review Lead',
          action: () => console.log(`Review lead ${leadId}`)
        }
      ]
    });
  };

  const notifyComplianceAlert = (message: string) => {
    return addNotification({
      type: 'security',
      title: 'Compliance Alert',
      message,
      duration: 0, // Persistent
      metadata: { category: 'system' }
    });
  };

  const notifyJobComplete = (jobId: number, successCount: number, totalCount: number) => {
    const successRate = Math.round((successCount / totalCount) * 100);
    return addNotification({
      type: 'success',
      title: 'Job Completed Successfully',
      message: `${successCount}/${totalCount} leads enriched (${successRate}% success rate)`,
      duration: 10000,
      metadata: { jobId, category: 'job' },
      actions: [
        {
          label: 'View Results',
          action: () => console.log(`View job ${jobId} results`)
        },
        {
          label: 'Export Data',
          action: () => console.log(`Export job ${jobId}`)
        }
      ]
    });
  };

  const notifySystemHealth = (component: string, status: 'healthy' | 'warning' | 'error') => {
    const typeMap = { healthy: 'success', warning: 'warning', error: 'error' } as const;
    return addNotification({
      type: typeMap[status],
      title: `System ${status === 'healthy' ? 'Healthy' : 'Alert'}`,
      message: `${component} is ${status}`,
      duration: status === 'healthy' ? 3000 : 8000,
      metadata: { category: 'system' }
    });
  };

  return {
    notifyScrapingBlocked,
    notifyDataValidationIssue,
    notifyComplianceAlert,
    notifyJobComplete,
    notifySystemHealth
  };
}

// Toast Component
function Toast({ notification, onDismiss, className }: ToastProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  useEffect(() => {
    // Entrance animation
    const timer = setTimeout(() => setIsVisible(true), 10);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (notification.duration && notification.duration > 0) {
      const timer = setTimeout(() => {
        handleDismiss();
      }, notification.duration);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [notification.duration]);

  const handleDismiss = () => {
    if (isRemoving) return;
    
    setIsRemoving(true);
    setIsVisible(false);
    setTimeout(() => onDismiss(notification.id), 300);
  };

  const getIcon = () => {
    switch (notification.type) {
      case 'success':
        return <CheckCircle2 className="w-5 h-5 text-green-500" />;
      case 'error':
        return <AlertCircle className="w-5 h-5 text-red-500" />;
      case 'warning':
        return <AlertTriangle className="w-5 h-5 text-yellow-500" />;
      case 'info':
        return <Info className="w-5 h-5 text-blue-500" />;
      case 'loading':
        return <Loader className="w-5 h-5 text-blue-500 animate-spin" />;
      case 'healthcare':
        return <CheckCircle2 className="w-5 h-5 text-green-600" />;
      case 'security':
        return <AlertTriangle className="w-5 h-5 text-red-600" />;
      case 'performance':
        return <Zap className="w-5 h-5 text-purple-500" />;
      default:
        return <Info className="w-5 h-5 text-gray-500" />;
    }
  };

  const getBackgroundColor = () => {
    switch (notification.type) {
      case 'success':
        return 'bg-white border-l-4 border-l-green-500 shadow-lg';
      case 'error':
        return 'bg-white border-l-4 border-l-red-500 shadow-lg';
      case 'warning':
        return 'bg-white border-l-4 border-l-yellow-500 shadow-lg';
      case 'info':
        return 'bg-white border-l-4 border-l-blue-500 shadow-lg';
      case 'loading':
        return 'bg-white border-l-4 border-l-blue-500 shadow-lg';
      case 'healthcare':
        return 'bg-green-50 border-l-4 border-l-green-600 shadow-lg';
      case 'security':
        return 'bg-red-50 border-l-4 border-l-red-600 shadow-lg';
      case 'performance':
        return 'bg-purple-50 border-l-4 border-l-purple-500 shadow-lg';
      default:
        return 'bg-white border border-gray-200 shadow-lg';
    }
  };

  return (
    <div
      className={cn(
        'max-w-md w-full rounded-lg p-4 transition-all duration-300 transform',
        getBackgroundColor(),
        isVisible && !isRemoving 
          ? 'translate-x-0 opacity-100 scale-100' 
          : 'translate-x-full opacity-0 scale-95',
        className
      )}
      role="alert"
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 mt-0.5">
          {getIcon()}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <h4 className="text-sm font-semibold text-gray-900 mb-1">
                {notification.title}
              </h4>
              
              {notification.message && (
                <p className="text-sm text-gray-700 mb-3">
                  {notification.message}
                </p>
              )}

              {notification.actions && notification.actions.length > 0 && (
                <div className="flex gap-2 mt-3">
                  {notification.actions.map((action, index) => (
                    <button
                      key={index}
                      onClick={action.action}
                      className={cn(
                        'text-xs font-medium px-3 py-1 rounded transition-colors',
                        action.variant === 'secondary'
                          ? 'text-gray-600 hover:text-gray-800 border border-gray-300 hover:border-gray-400'
                          : 'text-blue-600 hover:text-blue-800 border border-blue-200 hover:border-blue-300'
                      )}
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              )}

              {notification.metadata?.timestamp && (
                <div className="text-xs text-gray-500 mt-2">
                  {notification.metadata.timestamp.toLocaleTimeString()}
                </div>
              )}
            </div>

            {notification.dismissible !== false && (
              <button
                onClick={handleDismiss}
                className="flex-shrink-0 text-gray-400 hover:text-gray-600 transition-colors ml-2"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Notification Container
function NotificationContainer({ notifications, position, onDismiss }: NotificationContainerProps) {
  const getPositionClasses = () => {
    switch (position) {
      case 'top-left':
        return 'top-4 left-4';
      case 'top-right':
        return 'top-4 right-4';
      case 'bottom-left':
        return 'bottom-4 left-4';
      case 'bottom-right':
        return 'bottom-4 right-4';
      case 'top-center':
        return 'top-4 left-1/2 transform -translate-x-1/2';
      case 'bottom-center':
        return 'bottom-4 left-1/2 transform -translate-x-1/2';
      default:
        return 'top-4 right-4';
    }
  };

  if (notifications.length === 0) return null;

  return createPortal(
    <div
      className={cn(
        'fixed z-50 flex flex-col gap-2',
        getPositionClasses(),
        position.includes('bottom') ? 'flex-col-reverse' : 'flex-col'
      )}
      aria-live="polite"
      aria-label="Notifications"
    >
      {notifications.map((notification) => (
        <Toast
          key={notification.id}
          notification={notification}
          onDismiss={onDismiss}
        />
      ))}
    </div>,
    document.body
  );
}

// Notification Provider
export function NotificationProvider({
  children,
  defaultPosition = 'top-right',
  maxNotifications = 5
}: NotificationProviderProps) {
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const addNotification = (notificationData: Omit<Notification, 'id'>): string => {
    const id = `notification-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    const notification: Notification = {
      id,
      dismissible: true,
      duration: 5000,
      position: defaultPosition,
      ...notificationData,
      metadata: {
        timestamp: new Date(),
        ...notificationData.metadata
      }
    };

    setNotifications(prev => {
      const updated = [notification, ...prev];
      return updated.slice(0, maxNotifications);
    });

    return id;
  };

  const removeNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const clearAll = () => {
    setNotifications([]);
  };

  const updateNotification = (id: string, updates: Partial<Notification>) => {
    setNotifications(prev =>
      prev.map(notification =>
        notification.id === id
          ? { ...notification, ...updates }
          : notification
      )
    );
  };

  // Group notifications by position
  const notificationsByPosition = notifications.reduce((acc, notification) => {
    const position = notification.position || defaultPosition;
    if (!acc[position]) {
      acc[position] = [];
    }
    acc[position].push(notification);
    return acc;
  }, {} as Record<NotificationPosition, Notification[]>);

  const contextValue: NotificationContextValue = {
    notifications,
    addNotification,
    removeNotification,
    clearAll,
    updateNotification
  };

  return (
    <NotificationContext.Provider value={contextValue}>
      {children}
      
      {Object.entries(notificationsByPosition).map(([position, positionNotifications]) => (
        <NotificationContainer
          key={position}
          notifications={positionNotifications}
          position={position as NotificationPosition}
          onDismiss={removeNotification}
        />
      ))}
    </NotificationContext.Provider>
  );
}

// Quick notification helper functions
export const notify = {
  success: (title: string, message?: string, options?: Partial<Notification>) => {
    const { addNotification } = useNotifications();
    return addNotification({
      type: 'success',
      title,
      message: message ?? '',
      ...options
    });
  },

  error: (title: string, message?: string, options?: Partial<Notification>) => {
    const { addNotification } = useNotifications();
    return addNotification({
      type: 'error',
      title,
      message: message ?? '',
      duration: 8000,
      ...options
    });
  },

  warning: (title: string, message?: string, options?: Partial<Notification>) => {
    const { addNotification } = useNotifications();
    return addNotification({
      type: 'warning',
      title,
      message: message ?? '',
      duration: 6000,
      ...options
    });
  },

  info: (title: string, message?: string, options?: Partial<Notification>) => {
    const { addNotification } = useNotifications();
    return addNotification({
      type: 'info',
      title,
      message: message ?? '',
      ...options
    });
  },

  loading: (title: string, message?: string, options?: Partial<Notification>) => {
    const { addNotification } = useNotifications();
    return addNotification({
      type: 'loading',
      title,
      message: message || '',
      duration: 0,
      dismissible: false,
      ...options
    });
  }
};

export default {
  NotificationProvider,
  useNotifications,
  useHealthcareNotifications,
  notify
};