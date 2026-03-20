// Weather API Client - External service integration (Carmack's performance + Torvalds' pragmatism)
import { Success, Failure } from '../domain/types.js';

export class WeatherApiClient {
  constructor(apiKey, baseUrl = 'http://api.openweathermap.org') {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl;
    this.geocodeCache = new Map(); // Simple in-memory cache (Carmack's performance focus)
    this.weatherCache = new Map();
    this.cacheTimeout = 10 * 60 * 1000; // 10 minutes
  }

  // Get geocoding data for location (with caching)
  async getCoordinates(locationName) {
    // Check cache first (performance optimization)
    const cacheKey = locationName.toLowerCase().trim();
    const cached = this.geocodeCache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
      return Success(cached.data);
    }

    try {
      const url = `${this.baseUrl}/geo/1.0/direct?q=${encodeURIComponent(locationName)}&limit=1&appid=${this.apiKey}`;
      const response = await fetch(url, {
        timeout: 5000, // 5 second timeout
        headers: {
          'User-Agent': 'WeatherApp/2.0',
        },
      });

      if (!response.ok) {
        if (response.status === 401) {
          return Failure('API_AUTH_ERROR', 'Invalid API key');
        } else if (response.status === 429) {
          return Failure('API_RATE_LIMIT', 'API rate limit exceeded');
        } else {
          return Failure('API_ERROR', `Geocoding API error: ${response.status}`);
        }
      }

      const data = await response.json();
      
      if (!data || data.length === 0) {
        return Failure('LOCATION_NOT_FOUND', 'Location not found');
      }

      const result = {
        name: data[0].name,
        country: data[0].country,
        state: data[0].state,
        latitude: data[0].lat,
        longitude: data[0].lon,
      };

      // Cache the result (Carmack's optimization)
      this.geocodeCache.set(cacheKey, {
        data: result,
        timestamp: Date.now(),
      });

      return Success(result);
    } catch (error) {
      if (error.name === 'AbortError') {
        return Failure('TIMEOUT_ERROR', 'Request timed out');
      }
      return Failure('NETWORK_ERROR', 'Failed to fetch geocoding data', error.message);
    }
  }

  // Get weather data by coordinates (with caching)
  async getWeatherByCoordinates(latitude, longitude) {
    // Generate cache key from coordinates (rounded to avoid cache misses)
    const cacheKey = `${Math.round(latitude * 1000)},${Math.round(longitude * 1000)}`;
    const cached = this.weatherCache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
      return Success(cached.data);
    }

    try {
      const url = `${this.baseUrl}/data/2.5/weather?lat=${latitude}&lon=${longitude}&appid=${this.apiKey}&units=metric`;
      const response = await fetch(url, {
        timeout: 5000,
        headers: {
          'User-Agent': 'WeatherApp/2.0',
        },
      });

      if (!response.ok) {
        if (response.status === 401) {
          return Failure('API_AUTH_ERROR', 'Invalid API key');
        } else if (response.status === 429) {
          return Failure('API_RATE_LIMIT', 'API rate limit exceeded');
        } else {
          return Failure('API_ERROR', `Weather API error: ${response.status}`);
        }
      }

      const data = await response.json();

      // Cache the result
      this.weatherCache.set(cacheKey, {
        data: data,
        timestamp: Date.now(),
      });

      return Success(data);
    } catch (error) {
      if (error.name === 'AbortError') {
        return Failure('TIMEOUT_ERROR', 'Request timed out');
      }
      return Failure('NETWORK_ERROR', 'Failed to fetch weather data', error.message);
    }
  }

  // Get complete weather information for location name
  async getWeatherByLocation(locationName) {
    // First get coordinates
    const coordinatesResult = await this.getCoordinates(locationName);
    if (!coordinatesResult.success) {
      return coordinatesResult; // Pass through the error
    }

    const { latitude, longitude, name, country } = coordinatesResult.data;

    // Then get weather data
    const weatherResult = await this.getWeatherByCoordinates(latitude, longitude);
    if (!weatherResult.success) {
      return weatherResult; // Pass through the error
    }

    // Combine the data (functional composition)
    return Success({
      location: {
        name,
        country,
        latitude,
        longitude,
      },
      weather: weatherResult.data,
    });
  }

  // Clear cache (for testing or memory management)
  clearCache() {
    this.geocodeCache.clear();
    this.weatherCache.clear();
  }

  // Get cache stats (monitoring and debugging)
  getCacheStats() {
    return {
      geocodeEntries: this.geocodeCache.size,
      weatherEntries: this.weatherCache.size,
      totalEntries: this.geocodeCache.size + this.weatherCache.size,
    };
  }
}