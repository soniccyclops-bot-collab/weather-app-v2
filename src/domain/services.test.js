// Domain Services Tests - Pure function testing (TDD approach)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { AuthService, LocationService, WeatherService } from '../src/domain/services.js';

describe('AuthService', () => {
  test('validateCredentials - should accept valid credentials', () => {
    const result = AuthService.validateCredentials('testuser', 'password123');
    assert.equal(result.success, true);
  });

  test('validateCredentials - should reject short username', () => {
    const result = AuthService.validateCredentials('ab', 'password123');
    assert.equal(result.success, false);
    assert.equal(result.error.code, 'VALIDATION_ERROR');
    assert.ok(result.error.details.some(error => error.includes('3 characters')));
  });

  test('validateCredentials - should reject invalid characters', () => {
    const result = AuthService.validateCredentials('test@user', 'password123');
    assert.equal(result.success, false);
    assert.ok(result.error.details.some(error => error.includes('letters, numbers')));
  });

  test('validateCredentials - should reject short password', () => {
    const result = AuthService.validateCredentials('testuser', '12345');
    assert.equal(result.success, false);
    assert.ok(result.error.details.some(error => error.includes('6 characters')));
  });

  test('hashPassword - should return hashed password', async () => {
    const result = await AuthService.hashPassword('password123');
    assert.equal(result.success, true);
    assert.notEqual(result.data, 'password123');
    assert.ok(result.data.length > 50); // bcrypt hashes are long
  });

  test('verifyPassword - should verify correct password', async () => {
    const hashResult = await AuthService.hashPassword('password123');
    const verifyResult = await AuthService.verifyPassword('password123', hashResult.data);
    assert.equal(verifyResult.success, true);
    assert.equal(verifyResult.data, true);
  });

  test('verifyPassword - should reject incorrect password', async () => {
    const hashResult = await AuthService.hashPassword('password123');
    const verifyResult = await AuthService.verifyPassword('wrongpassword', hashResult.data);
    assert.equal(verifyResult.success, true);
    assert.equal(verifyResult.data, false);
  });
});

describe('LocationService', () => {
  test('validateLocationData - should accept valid location', () => {
    const result = LocationService.validateLocationData('New York', 40.7128, -74.0060);
    assert.equal(result.success, true);
  });

  test('validateLocationData - should reject empty name', () => {
    const result = LocationService.validateLocationData('', 40.7128, -74.0060);
    assert.equal(result.success, false);
    assert.ok(result.error.details.some(error => error.includes('empty')));
  });

  test('validateLocationData - should reject invalid latitude', () => {
    const result = LocationService.validateLocationData('Test', 91, -74.0060);
    assert.equal(result.success, false);
    assert.ok(result.error.details.some(error => error.includes('Latitude')));
  });

  test('validateLocationData - should reject invalid longitude', () => {
    const result = LocationService.validateLocationData('Test', 40.7128, 181);
    assert.equal(result.success, false);
    assert.ok(result.error.details.some(error => error.includes('Longitude')));
  });

  test('calculateDistance - should calculate distance between cities', () => {
    // Distance between NYC and LA (approximately 3935 km)
    const distance = LocationService.calculateDistance(40.7128, -74.0060, 34.0522, -118.2437);
    assert.ok(distance > 3900 && distance < 4000);
  });

  test('calculateDistance - should return 0 for same location', () => {
    const distance = LocationService.calculateDistance(40.7128, -74.0060, 40.7128, -74.0060);
    assert.ok(distance < 0.001); // Essentially zero
  });

  test('isDuplicateLocation - should detect nearby locations', () => {
    const newLocation = { latitude: 40.7128, longitude: -74.0060 };
    const existingLocations = [
      { latitude: 40.7127, longitude: -74.0061 }, // Very close
    ];
    
    const isDuplicate = LocationService.isDuplicateLocation(newLocation, existingLocations, 1.0);
    assert.equal(isDuplicate, true);
  });

  test('isDuplicateLocation - should allow distant locations', () => {
    const newLocation = { latitude: 40.7128, longitude: -74.0060 };
    const existingLocations = [
      { latitude: 34.0522, longitude: -118.2437 }, // LA - far away
    ];
    
    const isDuplicate = LocationService.isDuplicateLocation(newLocation, existingLocations, 1.0);
    assert.equal(isDuplicate, false);
  });
});

describe('WeatherService', () => {
  test('validateWeatherQuery - should accept valid query', () => {
    const result = WeatherService.validateWeatherQuery('New York');
    assert.equal(result.success, true);
    assert.equal(result.data, 'New York');
  });

  test('validateWeatherQuery - should trim whitespace', () => {
    const result = WeatherService.validateWeatherQuery('  New York  ');
    assert.equal(result.success, true);
    assert.equal(result.data, 'New York');
  });

  test('validateWeatherQuery - should reject empty query', () => {
    const result = WeatherService.validateWeatherQuery('');
    assert.equal(result.success, false);
    assert.equal(result.error.code, 'VALIDATION_ERROR');
  });

  test('validateWeatherQuery - should reject long query', () => {
    const longQuery = 'a'.repeat(101);
    const result = WeatherService.validateWeatherQuery(longQuery);
    assert.equal(result.success, false);
    assert.ok(result.error.message.includes('too long'));
  });

  test('transformWeatherData - should transform API data correctly', () => {
    const rawData = {
      coord: { lat: 40.7128, lon: -74.0060 },
      main: { temp: 22.5, humidity: 65, pressure: 1013 },
      weather: [{ description: 'clear sky', icon: '01d' }],
      wind: { speed: 3.2 },
    };

    const result = WeatherService.transformWeatherData(rawData, 'New York, NY');
    assert.equal(result.success, true);
    assert.equal(result.data.location, 'New York, NY');
    assert.equal(result.data.temperature, 23); // Rounded
    assert.equal(result.data.description, 'clear sky');
    assert.equal(result.data.humidity, 65);
  });

  test('categorizeWeather - should categorize hot weather', () => {
    const category = WeatherService.categorizeWeather(35, 'clear sky');
    assert.equal(category, 'hot');
  });

  test('categorizeWeather - should categorize cold weather', () => {
    const category = WeatherService.categorizeWeather(-5, 'clear sky');
    assert.equal(category, 'cold');
  });

  test('categorizeWeather - should categorize rainy weather', () => {
    const category = WeatherService.categorizeWeather(20, 'light rain');
    assert.equal(category, 'rainy');
  });

  test('categorizeWeather - should categorize severe weather', () => {
    const category = WeatherService.categorizeWeather(25, 'thunderstorm');
    assert.equal(category, 'severe');
  });

  test('categorizeWeather - should categorize mild weather as default', () => {
    const category = WeatherService.categorizeWeather(20, 'clear sky');
    assert.equal(category, 'mild');
  });
});