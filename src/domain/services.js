// Domain Services - Pure business logic (Uncle Bob + Dijkstra)
import bcrypt from 'bcrypt';
import { Success, Failure } from './types.js';

// Authentication Service - Pure functions for auth operations
export const AuthService = {
  // Hash password securely (Stallman's security focus)
  async hashPassword(password) {
    try {
      const saltRounds = 12;
      const hash = await bcrypt.hash(password, saltRounds);
      return Success(hash);
    } catch (error) {
      return Failure('HASH_FAILED', 'Failed to hash password', error.message);
    }
  },

  // Verify password against hash (pure function when possible)
  async verifyPassword(password, hash) {
    try {
      const isValid = await bcrypt.compare(password, hash);
      return Success(isValid);
    } catch (error) {
      return Failure('VERIFY_FAILED', 'Failed to verify password', error.message);
    }
  },

  // Validate user credentials format (pure function)
  validateCredentials(username, password) {
    const errors = [];

    if (!username || typeof username !== 'string') {
      errors.push('Username is required');
    } else if (username.length < 3) {
      errors.push('Username must be at least 3 characters');
    } else if (username.length > 50) {
      errors.push('Username must be no more than 50 characters');
    } else if (!/^[a-zA-Z0-9_-]+$/.test(username)) {
      errors.push('Username can only contain letters, numbers, hyphens, and underscores');
    }

    if (!password || typeof password !== 'string') {
      errors.push('Password is required');
    } else if (password.length < 6) {
      errors.push('Password must be at least 6 characters');
    } else if (password.length > 100) {
      errors.push('Password must be no more than 100 characters');
    }

    return errors.length === 0 
      ? Success(true)
      : Failure('VALIDATION_ERROR', 'Invalid credentials', errors);
  },
};

// Location Service - Business logic for location management
export const LocationService = {
  // Validate location data (pure function)
  validateLocationData(name, latitude, longitude) {
    const errors = [];

    if (!name || typeof name !== 'string') {
      errors.push('Location name is required');
    } else if (name.trim().length === 0) {
      errors.push('Location name cannot be empty');
    } else if (name.length > 200) {
      errors.push('Location name must be no more than 200 characters');
    }

    if (typeof latitude !== 'number') {
      errors.push('Latitude must be a number');
    } else if (latitude < -90 || latitude > 90) {
      errors.push('Latitude must be between -90 and 90 degrees');
    }

    if (typeof longitude !== 'number') {
      errors.push('Longitude must be a number');
    } else if (longitude < -180 || longitude > 180) {
      errors.push('Longitude must be between -180 and 180 degrees');
    }

    return errors.length === 0 
      ? Success(true)
      : Failure('VALIDATION_ERROR', 'Invalid location data', errors);
  },

  // Calculate distance between two points (pure function - Knuth's mathematical precision)
  calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Earth's radius in kilometers
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  },

  // Check for duplicate locations (pure function)
  isDuplicateLocation(newLocation, existingLocations, threshold = 1.0) {
    const { latitude, longitude } = newLocation;
    
    return existingLocations.some(existing => {
      const distance = this.calculateDistance(
        latitude, longitude,
        existing.latitude, existing.longitude
      );
      return distance < threshold;
    });
  },
};

// Weather Service - Business logic for weather operations  
export const WeatherService = {
  // Validate weather query (pure function)
  validateWeatherQuery(query) {
    if (!query || typeof query !== 'string') {
      return Failure('VALIDATION_ERROR', 'Search query is required');
    }
    
    const trimmedQuery = query.trim();
    if (trimmedQuery.length === 0) {
      return Failure('VALIDATION_ERROR', 'Search query cannot be empty');
    }
    
    if (trimmedQuery.length > 100) {
      return Failure('VALIDATION_ERROR', 'Search query is too long');
    }
    
    return Success(trimmedQuery);
  },

  // Transform raw weather data (pure function - Hickey's data transformation)
  transformWeatherData(rawData, locationName) {
    try {
      return Success({
        location: locationName,
        coordinates: {
          latitude: rawData.coord?.lat || 0,
          longitude: rawData.coord?.lon || 0,
        },
        temperature: Math.round(rawData.main?.temp || 0),
        description: rawData.weather?.[0]?.description || 'Unknown',
        icon: rawData.weather?.[0]?.icon || '01d',
        humidity: rawData.main?.humidity || 0,
        windSpeed: rawData.wind?.speed || 0,
        pressure: rawData.main?.pressure || 0,
        timestamp: new Date(),
      });
    } catch (error) {
      return Failure('TRANSFORM_ERROR', 'Failed to transform weather data', error.message);
    }
  },

  // Determine weather conditions category (pure function)
  categorizeWeather(temperature, description) {
    const temp = Number(temperature);
    const desc = String(description).toLowerCase();

    if (desc.includes('storm') || desc.includes('thunder')) {
      return 'severe';
    }
    
    if (desc.includes('rain') || desc.includes('drizzle')) {
      return 'rainy';
    }
    
    if (desc.includes('snow') || desc.includes('blizzard')) {
      return 'snowy';
    }
    
    if (desc.includes('cloud') || desc.includes('overcast')) {
      return 'cloudy';
    }
    
    if (temp > 30) {
      return 'hot';
    } else if (temp < 0) {
      return 'cold';
    } else {
      return 'mild';
    }
  },
};