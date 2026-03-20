// Dependency Injection Container - Wire up the application (Uncle Bob's Dependency Inversion)
import { DatabaseConnection, UserRepository, LocationRepository } from '../infrastructure/database.js';
import { WeatherApiClient } from '../infrastructure/weather-api.js';
import { UserUseCases, LocationUseCases, WeatherUseCases } from './use-cases.js';

export class Container {
  constructor(config = {}) {
    this.config = {
      dbPath: config.dbPath || 'weather_app_v2.db',
      weatherApiKey: config.weatherApiKey || process.env.OPENWEATHER_API_KEY,
      ...config,
    };

    this.instances = new Map();
  }

  // Get or create database connection
  getDatabase() {
    if (!this.instances.has('database')) {
      this.instances.set('database', new DatabaseConnection(this.config.dbPath));
    }
    return this.instances.get('database');
  }

  // Get or create user repository
  getUserRepository() {
    if (!this.instances.has('userRepository')) {
      const db = this.getDatabase();
      this.instances.set('userRepository', new UserRepository(db.db));
    }
    return this.instances.get('userRepository');
  }

  // Get or create location repository
  getLocationRepository() {
    if (!this.instances.has('locationRepository')) {
      const db = this.getDatabase();
      this.instances.set('locationRepository', new LocationRepository(db.db));
    }
    return this.instances.get('locationRepository');
  }

  // Get or create weather API client
  getWeatherApiClient() {
    if (!this.instances.has('weatherApiClient')) {
      if (!this.config.weatherApiKey) {
        throw new Error('Weather API key is required');
      }
      this.instances.set('weatherApiClient', new WeatherApiClient(this.config.weatherApiKey));
    }
    return this.instances.get('weatherApiClient');
  }

  // Get or create user use cases
  getUserUseCases() {
    if (!this.instances.has('userUseCases')) {
      const userRepository = this.getUserRepository();
      this.instances.set('userUseCases', new UserUseCases(userRepository));
    }
    return this.instances.get('userUseCases');
  }

  // Get or create location use cases
  getLocationUseCases() {
    if (!this.instances.has('locationUseCases')) {
      const locationRepository = this.getLocationRepository();
      const userRepository = this.getUserRepository();
      this.instances.set('locationUseCases', new LocationUseCases(locationRepository, userRepository));
    }
    return this.instances.get('locationUseCases');
  }

  // Get or create weather use cases
  getWeatherUseCases() {
    if (!this.instances.has('weatherUseCases')) {
      const weatherApiClient = this.getWeatherApiClient();
      this.instances.set('weatherUseCases', new WeatherUseCases(weatherApiClient));
    }
    return this.instances.get('weatherUseCases');
  }

  // Clean shutdown
  close() {
    const database = this.instances.get('database');
    if (database) {
      database.close();
    }
    this.instances.clear();
  }
}