import { Header } from './Header';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { cn } from '@/utils';
import type { BaseComponentProps } from '@/types';

interface DashboardLayoutProps extends BaseComponentProps {
  title?: string;
  sidebar?: React.ReactNode;
}

export function DashboardLayout({ 
  title, 
  sidebar, 
  children, 
  className 
}: DashboardLayoutProps) {
  return (
    <div className="min-h-screen bg-gray-50">
      <Header title={title ?? 'Lead Enricher Dashboard'} />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {sidebar ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Sidebar */}
            <div className="lg:col-span-3">
              <ErrorBoundary>
                {sidebar}
              </ErrorBoundary>
            </div>
            
            {/* Main Content */}
            <div className="lg:col-span-9">
              <ErrorBoundary>
                <main className={cn('space-y-6', className)}>
                  {children}
                </main>
              </ErrorBoundary>
            </div>
          </div>
        ) : (
          <ErrorBoundary>
            <main className={cn('space-y-6', className)}>
              {children}
            </main>
          </ErrorBoundary>
        )}
      </div>
      
      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 py-6 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center">
            <p className="text-sm text-gray-500">
              © 2024 Lead Enricher. Built for healthcare lead processing.
            </p>
            <div className="flex gap-4 text-sm text-gray-500">
              <span>Version 1.0.0</span>
              <span>•</span>
              <span>Local Instance</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}