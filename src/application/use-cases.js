// Application Layer - Use cases and orchestration (Clean Architecture)
import { AuthService, LocationService, WeatherService } from '../domain/services.js';
import { Success, Failure } from '../domain/types.js';

// User Management Use Cases
export class UserUseCases {
  constructor(userRepository) {
    this.userRepository = userRepository;
  }

  // Register new user (orchestrates domain services and repositories)
  async registerUser(username, password) {
    // Validate credentials using domain service
    const validationResult = AuthService.validateCredentials(username, password);
    if (!validationResult.success) {
      return validationResult;
    }

    // Hash password using domain service
    const hashResult = await AuthService.hashPassword(password);
    if (!hashResult.success) {
      return hashResult;
    }

    // Create user via repository
    const createResult = this.userRepository.create(username, hashResult.data);
    if (!createResult.success) {
      return createResult;
    }

    // Return user without sensitive data (Uncle Bob's clean boundaries)
    return Success({
      id: createResult.data.id,
      username: createResult.data.username,
      createdAt: createResult.data.createdAt,
    });
  }

  // Authenticate user
  async authenticateUser(username, password) {
    // Find user by username
    const userResult = this.userRepository.findByUsername(username);
    if (!userResult.success) {
      return Failure('INVALID_CREDENTIALS', 'Invalid username or password');
    }

    // Verify password using domain service
    const verifyResult = await AuthService.verifyPassword(password, userResult.data.passwordHash);
    if (!verifyResult.success) {
      return verifyResult;
    }

    if (!verifyResult.data) {
      return Failure('INVALID_CREDENTIALS', 'Invalid username or password');
    }

    // Return user without sensitive data
    return Success({
      id: userResult.data.id,
      username: userResult.data.username,
      createdAt: userResult.data.createdAt,
    });
  }

  // Get user by ID (for session validation)
  getUserById(id) {
    const result = this.userRepository.findById(id);
    if (!result.success) {
      return result;
    }

    // Remove sensitive data
    return Success({
      id: result.data.id,
      username: result.data.username,
      createdAt: result.data.createdAt,
    });
  }
}

// Location Management Use Cases
export class LocationUseCases {
  constructor(locationRepository, userRepository) {
    this.locationRepository = locationRepository;
    this.userRepository = userRepository;
  }

  // Save location for user
  async saveLocation(userId, name, latitude, longitude) {
    // Validate user exists
    const userResult = this.userRepository.findById(userId);
    if (!userResult.success) {
      return Failure('USER_NOT_FOUND', 'User not found');
    }

    // Validate location data using domain service
    const validationResult = LocationService.validateLocationData(name, latitude, longitude);
    if (!validationResult.success) {
      return validationResult;
    }

    // Check for duplicate locations
    const existingResult = this.locationRepository.findByUser(userId);
    if (existingResult.success) {
      const newLocation = { latitude, longitude };
      const isDuplicate = LocationService.isDuplicateLocation(newLocation, existingResult.data);
      
      if (isDuplicate) {
        return Failure('DUPLICATE_LOCATION', 'A similar location already exists');
      }
    }

    // Create location
    return this.locationRepository.create(userId, name.trim(), latitude, longitude);
  }

  // Get all locations for user
  getUserLocations(userId) {
    // Validate user exists
    const userResult = this.userRepository.findById(userId);
    if (!userResult.success) {
      return Failure('USER_NOT_FOUND', 'User not found');
    }

    return this.locationRepository.findByUser(userId);
  }

  // Delete location (only if owned by user)
  deleteLocation(locationId, userId) {
    // Validate user exists
    const userResult = this.userRepository.findById(userId);
    if (!userResult.success) {
      return Failure('USER_NOT_FOUND', 'User not found');
    }

    return this.locationRepository.delete(locationId, userId);
  }

  // Get location details with distance calculations
  getLocationDetails(userId) {
    const locationsResult = this.getUserLocations(userId);
    if (!locationsResult.success) {
      return locationsResult;
    }

    const locations = locationsResult.data;
    
    // Add distance calculations between locations (domain service)
    const locationsWithDistances = locations.map((location, index) => ({
      ...location,
      distancesToOthers: locations
        .filter((_, otherIndex) => otherIndex !== index)
        .map(other => ({
          locationId: other.id,
          name: other.name,
          distance: LocationService.calculateDistance(
            location.latitude,
            location.longitude,
            other.latitude,
            other.longitude
          ),
        })),
    }));

    return Success(locationsWithDistances);
  }
}

// Weather Management Use Cases
export class WeatherUseCases {
  constructor(weatherApiClient) {
    this.weatherApiClient = weatherApiClient;
  }

  // Get weather for location name
  async getWeatherByLocationName(locationName) {
    // Validate query using domain service
    const validationResult = WeatherService.validateWeatherQuery(locationName);
    if (!validationResult.success) {
      return validationResult;
    }

    // Get weather data from API
    const apiResult = await this.weatherApiClient.getWeatherByLocation(validationResult.data);
    if (!apiResult.success) {
      return apiResult;
    }

    // Transform data using domain service
    const locationDisplay = `${apiResult.data.location.name}, ${apiResult.data.location.country}`;
    const transformResult = WeatherService.transformWeatherData(apiResult.data.weather, locationDisplay);
    if (!transformResult.success) {
      return transformResult;
    }

    // Add weather category using domain service
    const weatherData = transformResult.data;
    const category = WeatherService.categorizeWeather(weatherData.temperature, weatherData.description);
    
    return Success({
      ...weatherData,
      category,
      coordinates: apiResult.data.location,
    });
  }

  // Get weather for saved location
  async getWeatherForSavedLocation(location) {
    // Get weather by coordinates
    const apiResult = await this.weatherApiClient.getWeatherByCoordinates(
      location.latitude,
      location.longitude
    );
    if (!apiResult.success) {
      return apiResult;
    }

    // Transform data using domain service
    const transformResult = WeatherService.transformWeatherData(apiResult.data, location.name);
    if (!transformResult.success) {
      return transformResult;
    }

    // Add weather category
    const weatherData = transformResult.data;
    const category = WeatherService.categorizeWeather(weatherData.temperature, weatherData.description);
    
    return Success({
      ...weatherData,
      category,
      savedLocationId: location.id,
    });
  }

  // Get weather for multiple locations (batch operation)
  async getWeatherForMultipleLocations(locations) {
    const results = await Promise.allSettled(
      locations.map(location => this.getWeatherForSavedLocation(location))
    );

    const successful = [];
    const failed = [];

    results.forEach((result, index) => {
      if (result.status === 'fulfilled' && result.value.success) {
        successful.push(result.value.data);
      } else {
        failed.push({
          location: locations[index],
          error: result.status === 'fulfilled' 
            ? result.value.error 
            : { code: 'PROMISE_REJECTED', message: result.reason?.message || 'Unknown error' },
        });
      }
    });

    return Success({
      successful,
      failed,
      totalRequested: locations.length,
      successCount: successful.length,
      failureCount: failed.length,
    });
  }
}