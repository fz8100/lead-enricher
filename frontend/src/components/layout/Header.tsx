import { Activity, FileSpreadsheet } from 'lucide-react';
import { cn } from '@/utils';
import type { BaseComponentProps } from '@/types';

interface HeaderProps extends BaseComponentProps {
  title?: string;
}

export function Header({ title = 'Lead Enricher', className }: HeaderProps) {
  return (
    <header className={cn(
      'bg-white border-b border-gray-200 sticky top-0 z-50',
      className
    )}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center py-4">
          {/* Logo and Title */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center">
              <FileSpreadsheet className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">{title}</h1>
              <p className="text-sm text-gray-500">Healthcare Lead Enrichment Tool</p>
            </div>
          </div>

          {/* Status Indicator */}
          <div className="flex items-center gap-4">
            {/* API Status */}
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-success-500 rounded-full animate-pulse" />
              <span className="text-sm text-gray-600 hidden sm:inline">System Online</span>
            </div>

            {/* Activity Indicator */}
            <button
              type="button"
              className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
              title="Activity Monitor"
            >
              <Activity className="w-5 h-5 text-gray-600" />
            </button>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex gap-6 pb-4">
          <button 
            type="button"
            className="text-sm font-medium text-primary-600 border-b-2 border-primary-600 pb-2"
          >
            Dashboard
          </button>
          <button 
            type="button"
            className="text-sm font-medium text-gray-500 hover:text-gray-700 pb-2 border-b-2 border-transparent hover:border-gray-300 transition-colors"
          >
            Jobs History
          </button>
          <button 
            type="button"
            className="text-sm font-medium text-gray-500 hover:text-gray-700 pb-2 border-b-2 border-transparent hover:border-gray-300 transition-colors"
          >
            Settings
          </button>
        </nav>
      </div>
    </header>
  );
}