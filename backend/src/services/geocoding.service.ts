/**
 * Geocoding Service with Google Maps API Integration
 * Provides precise address geocoding with rate limiting and caching
 */

import { Client, AddressType, GeocodeResponse, GeocodeResult, LatLng, AddressComponent } from '@googlemaps/google-maps-services-js';
import NodeCache from 'node-cache';
import { logger } from '../utils/logger';

// Create a union type that includes common address component types
type GeocodingAddressComponentType = AddressType | 'street_number' | 'route' | 'locality' | 'administrative_area_level_1' | 'administrative_area_level_2' | 'country' | 'postal_code';

export interface GeocodingConfig {
  apiKey: string;
  rateLimitPerSecond: number;
  cacheTTL: number; // Time to live in seconds
  maxCacheSize: number;
  timeout: number;
  retryAttempts: number;
  retryDelay: number;
}

export interface GeocodingResult {
  coordinates: {
    lat: number;
    lng: number;
  };
  formattedAddress: string;
  addressComponents: {
    streetNumber?: string;
    route?: string;
    locality?: string;
    administrativeAreaLevel1?: string;
    administrativeAreaLevel2?: string;
    country?: string;
    postalCode?: string;
  };
  accuracy: 'rooftop' | 'range_interpolated' | 'geometric_center' | 'approximate';
  distanceFromOriginal?: number;
}

export interface DistanceCalculationResult {
  distanceMiles: number;
  distanceKm: number;
  bearingDegrees: number;
}

interface RateLimitState {
  requestCount: number;
  windowStart: number;
}

export class GeocodingService {
  private client: Client;
  private cache: NodeCache;
  private config: GeocodingConfig;
  private rateLimitState: RateLimitState;
  private readonly EARTH_RADIUS_MILES = 3959;
  private readonly EARTH_RADIUS_KM = 6371;

  constructor(config: Partial<GeocodingConfig> = {}) {
    this.config = {
      apiKey: process.env.GOOGLE_MAPS_API_KEY || '',
      rateLimitPerSecond: 10,
      cacheTTL: 24 * 60 * 60, // 24 hours
      maxCacheSize: 10000,
      timeout: 5000,
      retryAttempts: 3,
      retryDelay: 1000,
      ...config
    };

    if (!this.config.apiKey) {
      logger.warn('GeocodingService: Google Maps API key not found. Geocoding will be disabled.');
    }

    this.client = new Client({});
    this.cache = new NodeCache({
      stdTTL: this.config.cacheTTL,
      maxKeys: this.config.maxCacheSize,
      deleteOnExpire: true,
      checkperiod: 600 // Check for expired keys every 10 minutes
    });

    this.rateLimitState = {
      requestCount: 0,
      windowStart: Date.now()
    };

    logger.info('GeocodingService: Initialized with configuration', {
      rateLimitPerSecond: this.config.rateLimitPerSecond,
      cacheTTL: this.config.cacheTTL,
      hasApiKey: !!this.config.apiKey
    });
  }

  /**
   * Geocode an address to get coordinates and detailed information
   */
  async geocodeAddress(address: string, region?: string): Promise<GeocodingResult | null> {
    if (!this.config.apiKey) {
      logger.warn('GeocodingService: API key not available, skipping geocoding');
      return null;
    }

    if (!address || address.trim().length === 0) {
      logger.debug('GeocodingService: Empty address provided');
      return null;
    }

    const normalizedAddress = address.trim().toLowerCase();
    const cacheKey = `geocode:${normalizedAddress}:${region || 'default'}`;

    // Check cache first
    const cachedResult = this.cache.get<GeocodingResult>(cacheKey);
    if (cachedResult) {
      logger.debug('GeocodingService: Cache hit for address', { address: normalizedAddress });
      return cachedResult;
    }

    try {
      // Apply rate limiting
      await this.enforceRateLimit();

      // Make geocoding request
      const response = await this.makeGeocodingRequest(address, region);
      
      if (!response || !response.data.results || response.data.results.length === 0) {
        logger.debug('GeocodingService: No results found for address', { address });
        return null;
      }

      const result = this.parseGeocodingResult(response.data.results[0]);
      
      // Cache the result
      this.cache.set(cacheKey, result);
      
      logger.debug('GeocodingService: Successfully geocoded address', {
        address: normalizedAddress,
        coordinates: result.coordinates,
        accuracy: result.accuracy
      });

      return result;

    } catch (error) {
      logger.error('GeocodingService: Failed to geocode address', {
        address,
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  /**
   * Reverse geocode coordinates to get address information
   */
  async reverseGeocode(lat: number, lng: number): Promise<GeocodingResult | null> {
    if (!this.config.apiKey) {
      logger.warn('GeocodingService: API key not available, skipping reverse geocoding');
      return null;
    }

    const cacheKey = `reverse:${lat.toFixed(6)}:${lng.toFixed(6)}`;

    // Check cache first
    const cachedResult = this.cache.get<GeocodingResult>(cacheKey);
    if (cachedResult) {
      logger.debug('GeocodingService: Cache hit for reverse geocoding');
      return cachedResult;
    }

    try {
      // Apply rate limiting
      await this.enforceRateLimit();

      const response = await this.client.reverseGeocode({
        params: {
          latlng: { lat, lng },
          key: this.config.apiKey
        },
        timeout: this.config.timeout
      });

      if (!response.data.results || response.data.results.length === 0) {
        logger.debug('GeocodingService: No results found for coordinates', { lat, lng });
        return null;
      }

      const result = this.parseGeocodingResult(response.data.results[0]);
      
      // Cache the result
      this.cache.set(cacheKey, result);
      
      logger.debug('GeocodingService: Successfully reverse geocoded coordinates');
      return result;

    } catch (error) {
      logger.error('GeocodingService: Failed to reverse geocode coordinates', {
        lat,
        lng,
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  /**
   * Calculate precise distance between two addresses
   */
  async calculateDistance(address1: string, address2: string): Promise<DistanceCalculationResult | null> {
    try {
      const [geocode1, geocode2] = await Promise.all([
        this.geocodeAddress(address1),
        this.geocodeAddress(address2)
      ]);

      if (!geocode1 || !geocode2) {
        logger.debug('GeocodingService: Cannot calculate distance, geocoding failed');
        return null;
      }

      return this.calculateDistanceBetweenCoordinates(
        geocode1.coordinates,
        geocode2.coordinates
      );

    } catch (error) {
      logger.error('GeocodingService: Failed to calculate distance between addresses', {
        address1,
        address2,
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  }

  /**
   * Calculate distance between two coordinate pairs using Haversine formula
   */
  calculateDistanceBetweenCoordinates(
    coord1: { lat: number; lng: number },
    coord2: { lat: number; lng: number }
  ): DistanceCalculationResult {
    const lat1Rad = this.toRadians(coord1.lat);
    const lat2Rad = this.toRadians(coord2.lat);
    const deltaLatRad = this.toRadians(coord2.lat - coord1.lat);
    const deltaLngRad = this.toRadians(coord2.lng - coord1.lng);

    const a = Math.sin(deltaLatRad / 2) * Math.sin(deltaLatRad / 2) +
              Math.cos(lat1Rad) * Math.cos(lat2Rad) *
              Math.sin(deltaLngRad / 2) * Math.sin(deltaLngRad / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    const distanceKm = this.EARTH_RADIUS_KM * c;
    const distanceMiles = this.EARTH_RADIUS_MILES * c;

    // Calculate bearing
    const y = Math.sin(deltaLngRad) * Math.cos(lat2Rad);
    const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) -
              Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(deltaLngRad);
    const bearingRad = Math.atan2(y, x);
    const bearingDegrees = (this.toDegrees(bearingRad) + 360) % 360;

    return {
      distanceMiles: Math.round(distanceMiles * 100) / 100, // Round to 2 decimal places
      distanceKm: Math.round(distanceKm * 100) / 100,
      bearingDegrees: Math.round(bearingDegrees)
    };
  }

  /**
   * Check if coordinates are within a specific radius of each other
   */
  isWithinRadius(
    coord1: { lat: number; lng: number },
    coord2: { lat: number; lng: number },
    radiusMiles: number
  ): boolean {
    const distance = this.calculateDistanceBetweenCoordinates(coord1, coord2);
    return distance.distanceMiles <= radiusMiles;
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    keys: number;
    hits: number;
    misses: number;
    hitRate: number;
  } {
    const stats = this.cache.getStats();
    const totalRequests = stats.hits + stats.misses;
    
    return {
      keys: stats.keys,
      hits: stats.hits,
      misses: stats.misses,
      hitRate: totalRequests > 0 ? stats.hits / totalRequests : 0
    };
  }

  /**
   * Clear cache (useful for testing or memory management)
   */
  clearCache(): void {
    this.cache.flushAll();
    logger.info('GeocodingService: Cache cleared');
  }

  /**
   * Get service health status
   */
  getHealthStatus(): {
    status: 'healthy' | 'degraded' | 'unavailable';
    apiKeyConfigured: boolean;
    cacheStats: { hitRate: number };
    rateLimitStatus: {
      currentRequests: number;
      windowStart: number;
      limitPerSecond: number;
    };
  } {
    const cacheStats = this.getCacheStats();
    
    let status: 'healthy' | 'degraded' | 'unavailable' = 'healthy';
    
    if (!this.config.apiKey) {
      status = 'unavailable';
    } else if (cacheStats.hitRate < 0.3 && cacheStats.keys > 100) {
      // Low cache hit rate with many requests might indicate issues
      status = 'degraded';
    }

    return {
      status,
      apiKeyConfigured: !!this.config.apiKey,
      cacheStats,
      rateLimitStatus: {
        currentRequests: this.rateLimitState.requestCount,
        windowStart: this.rateLimitState.windowStart,
        limitPerSecond: this.config.rateLimitPerSecond
      }
    };
  }

  /**
   * Private helper methods
   */
  private async makeGeocodingRequest(address: string, region?: string): Promise<GeocodeResponse | null> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.config.retryAttempts; attempt++) {
      try {
        const response = await this.client.geocode({
          params: {
            address,
            region,
            key: this.config.apiKey
          },
          timeout: this.config.timeout
        });

        return response;

      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        if (attempt < this.config.retryAttempts) {
          logger.warn('GeocodingService: Request failed, retrying', {
            attempt,
            maxAttempts: this.config.retryAttempts,
            error: lastError.message
          });
          
          await this.sleep(this.config.retryDelay * attempt); // Exponential backoff
        }
      }
    }

    throw lastError;
  }

  private parseGeocodingResult(result: GeocodeResult): GeocodingResult {
    const components = result.address_components || [];
    const addressComponents: GeocodingResult['addressComponents'] = {};

    // Parse address components
    components.forEach(component => {
      const types = component.types;
      
      if (types.includes('street_number' as any)) {
        addressComponents.streetNumber = component.long_name;
      } else if (types.includes('route' as any)) {
        addressComponents.route = component.long_name;
      } else if (types.includes('locality' as any)) {
        addressComponents.locality = component.long_name;
      } else if (types.includes('administrative_area_level_1' as any)) {
        addressComponents.administrativeAreaLevel1 = component.short_name;
      } else if (types.includes('administrative_area_level_2' as any)) {
        addressComponents.administrativeAreaLevel2 = component.long_name;
      } else if (types.includes('country' as any)) {
        addressComponents.country = component.short_name;
      } else if (types.includes('postal_code' as any)) {
        addressComponents.postalCode = component.long_name;
      }
    });

    // Determine accuracy level
    let accuracy: GeocodingResult['accuracy'] = 'approximate';
    if (result.geometry?.location_type === 'ROOFTOP') {
      accuracy = 'rooftop';
    } else if (result.geometry?.location_type === 'RANGE_INTERPOLATED') {
      accuracy = 'range_interpolated';
    } else if (result.geometry?.location_type === 'GEOMETRIC_CENTER') {
      accuracy = 'geometric_center';
    }

    return {
      coordinates: {
        lat: result.geometry?.location.lat || 0,
        lng: result.geometry?.location.lng || 0
      },
      formattedAddress: result.formatted_address || '',
      addressComponents,
      accuracy
    };
  }

  private async enforceRateLimit(): Promise<void> {
    const now = Date.now();
    const windowDuration = 1000; // 1 second window

    // Reset window if enough time has passed
    if (now - this.rateLimitState.windowStart >= windowDuration) {
      this.rateLimitState.requestCount = 0;
      this.rateLimitState.windowStart = now;
    }

    // Check if we've exceeded the rate limit
    if (this.rateLimitState.requestCount >= this.config.rateLimitPerSecond) {
      const waitTime = windowDuration - (now - this.rateLimitState.windowStart);
      if (waitTime > 0) {
        logger.debug('GeocodingService: Rate limit reached, waiting', { waitTime });
        await this.sleep(waitTime);
        
        // Reset after waiting
        this.rateLimitState.requestCount = 0;
        this.rateLimitState.windowStart = Date.now();
      }
    }

    this.rateLimitState.requestCount++;
  }

  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  private toDegrees(radians: number): number {
    return radians * (180 / Math.PI);
  }

  private async sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    this.cache.flushAll();
    this.cache.close();
    logger.info('GeocodingService: Destroyed and cleaned up resources');
  }
}