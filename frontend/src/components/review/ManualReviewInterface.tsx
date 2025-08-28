/**
 * Manual Review Interface for Uncertain Matches
 * Professional interface for reviewing matches with <70% confidence
 */

import { useState, useEffect, useMemo } from 'react';
import {
  Check,
  X,
  Edit3,
  ChevronLeft,
  ChevronRight,
  Filter,
  Search,
  Star,
  MapPin,
  Phone,
  Globe,
  Building,
  AlertCircle,
  Info,
  ThumbsUp,
  ThumbsDown,
  CheckCircle2,
  Layers
} from 'lucide-react';
import { cn } from '@/utils';

// Define types locally since they're missing from @/types
type ApolloLeadData = any;
type Enrichment = any;
type MatchFactors = any;
type Platform = any;
type ConfidenceLevel = 'high' | 'medium' | 'low' | 'manual_review';

interface ReviewItem {
  id: number;
  leadId: number;
  originalData: ApolloLeadData;
  googleEnrichment?: Enrichment;
  yelpEnrichment?: Enrichment;
  overallConfidence: number;
  matchFactors: MatchFactors;
  requiresReview: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'edited';
  createdAt: string;
}

interface ReviewInterfaceProps {
  jobId?: number;
  className?: string;
  onComplete?: (results: ReviewResults) => void;
}

interface ReviewResults {
  approved: number[];
  rejected: number[];
  edited: Array<{ id: number; changes: Partial<ApolloLeadData> }>;
}

interface FilterOptions {
  confidenceRange: [number, number];
  platform: 'all' | 'google' | 'yelp' | 'both';
  industry: string[];
  status: 'pending' | 'all';
  search: string;
}

interface MatchComparisonProps {
  original: ApolloLeadData;
  enrichment: Enrichment;
  platform: Platform;
  matchFactors: MatchFactors;
}

interface ConfidenceScoreProps {
  score: number;
  breakdown: MatchFactors;
  showDetails: boolean;
  onToggleDetails: () => void;
}

// Confidence Score Display Component
function ConfidenceScore({ score, breakdown, showDetails, onToggleDetails }: ConfidenceScoreProps) {
  const getConfidenceLevel = (score: number): ConfidenceLevel => {
    if (score >= 85) return 'high';
    if (score >= 70) return 'medium';
    if (score >= 50) return 'low';
    return 'manual_review';
  };

  const level = getConfidenceLevel(score);
  const colorClass = {
    high: 'confidence-high',
    medium: 'confidence-medium',
    low: 'confidence-low',
    manual_review: 'confidence-review'
  }[level];

  return (
    <div className="healthcare-card healthcare-card-body">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={cn('confidence-score', colorClass)}>
            {score}% confidence
          </div>
          <button
            onClick={onToggleDetails}
            className="text-gray-500 hover:text-gray-700 transition-colors"
            aria-label="Toggle confidence details"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showDetails && (
        <div className="space-y-3 pt-4 border-t border-gray-200">
          <h4 className="text-sm font-semibold text-gray-700 mb-3">Match Factors</h4>
          
          {breakdown.phoneMatch && (
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-600">Phone Number</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-16 h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full',
                      breakdown.phoneMatch.score >= 80 ? 'bg-green-500' :
                      breakdown.phoneMatch.score >= 60 ? 'bg-yellow-500' : 'bg-red-500'
                    )}
                    style={{ width: `${breakdown.phoneMatch.score}%` }}
                  />
                </div>
                <span className="text-xs text-gray-500 font-medium">
                  {breakdown.phoneMatch.score}%
                </span>
              </div>
            </div>
          )}

          {breakdown.nameMatch && (
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Building className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-600">Business Name</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-16 h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full',
                      breakdown.nameMatch.score >= 80 ? 'bg-green-500' :
                      breakdown.nameMatch.score >= 60 ? 'bg-yellow-500' : 'bg-red-500'
                    )}
                    style={{ width: `${breakdown.nameMatch.score}%` }}
                  />
                </div>
                <span className="text-xs text-gray-500 font-medium">
                  {breakdown.nameMatch.score}%
                </span>
              </div>
            </div>
          )}

          {breakdown.addressMatch && (
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-600">Location</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-16 h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full',
                      breakdown.addressMatch.score >= 80 ? 'bg-green-500' :
                      breakdown.addressMatch.score >= 60 ? 'bg-yellow-500' : 'bg-red-500'
                    )}
                    style={{ width: `${breakdown.addressMatch.score}%` }}
                  />
                </div>
                <span className="text-xs text-gray-500 font-medium">
                  {breakdown.addressMatch.score}%
                </span>
              </div>
            </div>
          )}

          {breakdown.websiteMatch && (
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-600">Website</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-16 h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full rounded-full',
                      breakdown.websiteMatch.score >= 80 ? 'bg-green-500' :
                      breakdown.websiteMatch.score >= 60 ? 'bg-yellow-500' : 'bg-red-500'
                    )}
                    style={{ width: `${breakdown.websiteMatch.score}%` }}
                  />
                </div>
                <span className="text-xs text-gray-500 font-medium">
                  {breakdown.websiteMatch.score}%
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Match Comparison Component
function MatchComparison({ original, enrichment, platform, matchFactors }: MatchComparisonProps) {
  const fields = [
    {
      label: 'Business Name',
      original: original.organization_name,
      found: enrichment.businessNameFound,
      match: matchFactors.nameMatch
    },
    {
      label: 'Phone Number',
      original: original.organization_phone,
      found: enrichment.phoneNumber,
      match: matchFactors.phoneMatch
    },
    {
      label: 'Address',
      original: `${original.city}, ${original.organization_state}`,
      found: enrichment.address,
      match: matchFactors.addressMatch
    },
    {
      label: 'Website',
      original: original.email?.split('@')[1],
      found: enrichment.website,
      match: matchFactors.websiteMatch
    }
  ];

  return (
    <div className="healthcare-card">
      <div className="healthcare-card-header">
        <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
          {platform === 'GOOGLE' ? (
            <div className="w-6 h-6 bg-red-500 text-white rounded flex items-center justify-center text-xs font-bold">
              G
            </div>
          ) : (
            <div className="w-6 h-6 bg-red-600 text-white rounded flex items-center justify-center text-xs font-bold">
              Y
            </div>
          )}
          {platform === 'GOOGLE' ? 'Google Places' : 'Yelp'} Match
        </h3>
      </div>

      <div className="healthcare-card-body">
        <div className="space-y-4">
          {fields.map((field, index) => (
            <div key={index} className="grid grid-cols-2 gap-4 py-3 border-b border-gray-100 last:border-0">
              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                  Original ({field.label})
                </p>
                <p className="text-sm text-gray-900 font-medium">
                  {field.original || 'Not provided'}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                  Found ({field.label})
                </p>
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-900 font-medium">
                    {field.found || 'Not found'}
                  </p>
                  {field.match && (
                    <div className={cn(
                      'text-xs font-medium px-2 py-1 rounded',
                      field.match.score >= 80 ? 'bg-green-100 text-green-800' :
                      field.match.score >= 60 ? 'bg-yellow-100 text-yellow-800' :
                      'bg-red-100 text-red-800'
                    )}>
                      {field.match.score}%
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Rating Information */}
        <div className="mt-6 pt-4 border-t border-gray-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Star className="w-5 h-5 text-yellow-400 fill-current" />
              <span className="font-medium text-gray-900">
                {enrichment.rating?.toFixed(1) || 'N/A'} rating
              </span>
            </div>
            <span className="text-sm text-gray-500">
              {enrichment.reviewCount || 0} reviews
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// Review Actions Component
function ReviewActions({ 
  item, 
  onApprove, 
  onReject, 
  onEdit, 
  isLoading 
}: {
  item: ReviewItem;
  onApprove: () => void;
  onReject: () => void;
  onEdit: () => void;
  isLoading?: boolean;
}) {
  return (
    <div className="healthcare-card">
      <div className="healthcare-card-header">
        <h3 className="text-lg font-semibold text-gray-900">Review Actions</h3>
      </div>

      <div className="healthcare-card-body">
        <div className="space-y-3">
          <button
            onClick={onApprove}
            disabled={isLoading}
            className="w-full btn-success flex items-center justify-center gap-2 py-3"
          >
            <ThumbsUp className="w-4 h-4" />
            Approve Match
          </button>

          <button
            onClick={onEdit}
            disabled={isLoading}
            className="w-full btn-outline flex items-center justify-center gap-2 py-3"
          >
            <Edit3 className="w-4 h-4" />
            Edit & Approve
          </button>

          <button
            onClick={onReject}
            disabled={isLoading}
            className="w-full bg-red-600 hover:bg-red-700 text-white border border-red-600 flex items-center justify-center gap-2 py-3 rounded-md transition-colors"
          >
            <ThumbsDown className="w-4 h-4" />
            Reject Match
          </button>
        </div>

        <div className="mt-6 pt-4 border-t border-gray-200">
          <div className="text-center">
            <p className="text-sm text-gray-500 mb-2">
              Confidence: {item.overallConfidence}%
            </p>
            <div className="flex items-center justify-center gap-2 text-xs text-gray-400">
              <AlertCircle className="w-3 h-3" />
              <span>Review required for matches below 70%</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Filter Panel Component
function FilterPanel({ 
  filters, 
  onFiltersChange 
}: { 
  filters: FilterOptions; 
  onFiltersChange: (filters: FilterOptions) => void; 
}) {
  return (
    <div className="healthcare-card">
      <div className="healthcare-card-header">
        <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
          <Filter className="w-5 h-5" />
          Filters
        </h3>
      </div>

      <div className="healthcare-card-body">
        <div className="space-y-4">
          {/* Search */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Search
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
                className="healthcare-input pl-10"
                placeholder="Search by name, phone..."
              />
            </div>
          </div>

          {/* Confidence Range */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Confidence Range
            </label>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="0"
                max="100"
                value={filters.confidenceRange[0]}
                onChange={(e) => onFiltersChange({ 
                  ...filters, 
                  confidenceRange: [parseInt(e.target.value), filters.confidenceRange[1]]
                })}
                className="flex-1"
              />
              <span className="text-sm text-gray-500 w-12 text-center">
                {filters.confidenceRange[0]}%
              </span>
            </div>
          </div>

          {/* Platform Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Platform
            </label>
            <select
              value={filters.platform}
              onChange={(e) => onFiltersChange({ 
                ...filters, 
                platform: e.target.value as FilterOptions['platform']
              })}
              className="healthcare-input"
            >
              <option value="all">All Platforms</option>
              <option value="google">Google Only</option>
              <option value="yelp">Yelp Only</option>
              <option value="both">Both Platforms</option>
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Status
            </label>
            <select
              value={filters.status}
              onChange={(e) => onFiltersChange({ 
                ...filters, 
                status: e.target.value as FilterOptions['status']
              })}
              className="healthcare-input"
            >
              <option value="pending">Pending Review</option>
              <option value="all">All Items</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}

// Main Manual Review Interface Component
export function ManualReviewInterface({ jobId, className, onComplete }: ReviewInterfaceProps) {
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [showConfidenceDetails, setShowConfidenceDetails] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [selectedItems, setSelectedItems] = useState<Set<number>>(new Set());
  
  const [filters, setFilters] = useState<FilterOptions>({
    confidenceRange: [0, 70],
    platform: 'all',
    industry: [],
    status: 'pending',
    search: ''
  });

  // Filter and search items
  const filteredItems = useMemo(() => {
    return reviewItems.filter(item => {
      if (filters.status === 'pending' && item.status !== 'pending') return false;
      if (item.overallConfidence < filters.confidenceRange[0]) return false;
      
      if (filters.search) {
        const search = filters.search.toLowerCase();
        const matchesSearch = 
          item.originalData.organization_name?.toLowerCase().includes(search) ||
          item.originalData.organization_phone?.includes(search) ||
          item.originalData.name?.toLowerCase().includes(search);
        if (!matchesSearch) return false;
      }

      return true;
    });
  }, [reviewItems, filters]);

  const currentItem = filteredItems[currentIndex];

  // Load review items
  useEffect(() => {
    const loadReviewItems = async () => {
      setIsLoading(true);
      try {
        // Mock data - replace with actual API call
        const mockItems: ReviewItem[] = [
          {
            id: 1,
            leadId: 1,
            originalData: {
              organization_name: "Smith Medical Practice",
              organization_phone: "(555) 123-4567",
              city: "Los Angeles",
              organization_state: "CA",
              name: "Dr. John Smith",
              email: "doctor@smithmedical.com"
            },
            googleEnrichment: {
              id: 1,
              leadId: 1,
              platform: 'GOOGLE',
              businessNameFound: "Smith Medical Group",
              rating: 4.2,
              reviewCount: 156,
              confidenceScore: 65,
              scrapedAt: new Date(),
              phoneNumber: "(555) 123-4567",
              address: "123 Medical Ave, Los Angeles, CA 90210"
            },
            overallConfidence: 65,
            matchFactors: {
              phoneMatch: { score: 100, originalPhone: "(555) 123-4567", foundPhone: "(555) 123-4567", normalized: true },
              nameMatch: { score: 75, originalName: "Smith Medical Practice", foundName: "Smith Medical Group", fuzzyMatch: true, healthcarePatterns: true },
              addressMatch: { score: 45, originalAddress: "Los Angeles, CA", foundAddress: "123 Medical Ave, Los Angeles, CA 90210", distanceKm: 2.1 }
            },
            requiresReview: true,
            status: 'pending',
            createdAt: new Date().toISOString()
          }
        ];
        
        setReviewItems(mockItems);
      } catch (error) {
        console.error('Failed to load review items:', error);
      } finally {
        setIsLoading(false);
      }
    };

    if (jobId) {
      loadReviewItems();
    }
  }, [jobId]);

  const handleApprove = async (itemId?: number) => {
    const item = itemId ? reviewItems.find(i => i.id === itemId) : currentItem;
    if (!item) return;

    try {
      // API call to approve the match
      console.log('Approving item:', item.id);
      
      setReviewItems(prev => 
        prev.map(i => i.id === item.id ? { ...i, status: 'approved' as const } : i)
      );

      if (!itemId && currentIndex < filteredItems.length - 1) {
        setCurrentIndex(prev => prev + 1);
      }
    } catch (error) {
      console.error('Failed to approve item:', error);
    }
  };

  const handleReject = async (itemId?: number) => {
    const item = itemId ? reviewItems.find(i => i.id === itemId) : currentItem;
    if (!item) return;

    try {
      // API call to reject the match
      console.log('Rejecting item:', item.id);
      
      setReviewItems(prev => 
        prev.map(i => i.id === item.id ? { ...i, status: 'rejected' as const } : i)
      );

      if (!itemId && currentIndex < filteredItems.length - 1) {
        setCurrentIndex(prev => prev + 1);
      }
    } catch (error) {
      console.error('Failed to reject item:', error);
    }
  };

  const handleEdit = () => {
    if (!currentItem) return;
    // Open edit modal or interface
    console.log('Opening edit interface for item:', currentItem.id);
  };

  const handleBatchApprove = async () => {
    const itemsToApprove = Array.from(selectedItems);
    for (const itemId of itemsToApprove) {
      await handleApprove(itemId);
    }
    setSelectedItems(new Set());
  };

  const handleBatchReject = async () => {
    const itemsToReject = Array.from(selectedItems);
    for (const itemId of itemsToReject) {
      await handleReject(itemId);
    }
    setSelectedItems(new Set());
  };

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
    }
  };

  const handleNext = () => {
    if (currentIndex < filteredItems.length - 1) {
      setCurrentIndex(prev => prev + 1);
    }
  };

  if (isLoading) {
    return (
      <div className={cn('space-y-6', className)}>
        <div className="healthcare-card healthcare-card-body">
          <div className="loading-skeleton h-8 w-64 mb-4" />
          <div className="loading-skeleton h-4 w-96" />
        </div>
      </div>
    );
  }

  if (filteredItems.length === 0) {
    return (
      <div className={cn('space-y-6', className)}>
        <div className="healthcare-card healthcare-card-body text-center py-12">
          <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            All Reviews Complete!
          </h3>
          <p className="text-gray-600 mb-6">
            No items require manual review at this time.
          </p>
          <button
            onClick={() => onComplete?.({ approved: [], rejected: [], edited: [] })}
            className="btn-primary"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('space-y-6', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Manual Review</h1>
          <p className="text-gray-600 mt-1">
            Review uncertain matches below 70% confidence
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setBatchMode(!batchMode)}
              className={cn(
                'btn-outline flex items-center gap-2',
                batchMode && 'bg-blue-50 border-blue-200'
              )}
            >
              <Layers className="w-4 h-4" />
              Batch Mode
            </button>
            
            {batchMode && selectedItems.size > 0 && (
              <>
                <button
                  onClick={handleBatchApprove}
                  className="btn-success flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  Approve ({selectedItems.size})
                </button>
                <button
                  onClick={handleBatchReject}
                  className="bg-red-600 hover:bg-red-700 text-white border border-red-600 flex items-center gap-2 px-4 py-2 rounded-md"
                >
                  <X className="w-4 h-4" />
                  Reject ({selectedItems.size})
                </button>
              </>
            )}
          </div>

          <div className="text-sm text-gray-500">
            {currentIndex + 1} of {filteredItems.length}
          </div>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={handlePrevious}
          disabled={currentIndex === 0}
          className="btn-outline flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </button>

        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600">Item:</span>
          <select
            value={currentIndex}
            onChange={(e) => setCurrentIndex(parseInt(e.target.value))}
            className="healthcare-input w-20"
          >
            {filteredItems.map((_, index) => (
              <option key={index} value={index}>
                {index + 1}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={handleNext}
          disabled={currentIndex === filteredItems.length - 1}
          className="btn-outline flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Main Review Interface */}
      {currentItem && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Left Column - Filters and Navigation (hidden in single item mode) */}
          <div className="lg:col-span-1">
            <FilterPanel
              filters={filters}
              onFiltersChange={setFilters}
            />
          </div>

          {/* Middle Column - Match Comparisons */}
          <div className="lg:col-span-2 space-y-6">
            {currentItem.googleEnrichment && (
              <MatchComparison
                original={currentItem.originalData}
                enrichment={currentItem.googleEnrichment}
                platform="GOOGLE"
                matchFactors={currentItem.matchFactors}
              />
            )}

            {currentItem.yelpEnrichment && (
              <MatchComparison
                original={currentItem.originalData}
                enrichment={currentItem.yelpEnrichment}
                platform="YELP"
                matchFactors={currentItem.matchFactors}
              />
            )}
          </div>

          {/* Right Column - Confidence Score and Actions */}
          <div className="lg:col-span-1 space-y-6">
            <ConfidenceScore
              score={currentItem.overallConfidence}
              breakdown={currentItem.matchFactors}
              showDetails={showConfidenceDetails}
              onToggleDetails={() => setShowConfidenceDetails(!showConfidenceDetails)}
            />

            <ReviewActions
              item={currentItem}
              onApprove={() => handleApprove()}
              onReject={() => handleReject()}
              onEdit={handleEdit}
              isLoading={isLoading}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default ManualReviewInterface;