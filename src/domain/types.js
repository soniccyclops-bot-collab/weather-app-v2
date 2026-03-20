// Domain Types - Core business entities (SICP + Clean Code)
import { z } from 'zod';

// User Entity - Represents a system user
export const UserSchema = z.object({
  id: z.number().int().positive(),
  username: z.string().min(3).max(50).regex(/^[a-zA-Z0-9_-]+$/),
  passwordHash: z.string().min(1),
  createdAt: z.date(),
});

export const CreateUserSchema = z.object({
  username: z.string().min(3).max(50).regex(/^[a-zA-Z0-9_-]+$/),
  password: z.string().min(6).max(100),
});

// Location Entity - Represents a geographical location
export const LocationSchema = z.object({
  id: z.number().int().positive(),
  userId: z.number().int().positive(), 
  name: z.string().min(1).max(200),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  createdAt: z.date(),
});

export const CreateLocationSchema = z.object({
  userId: z.number().int().positive(),
  name: z.string().min(1).max(200),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

// Weather Entity - Represents weather data at a point in time
export const WeatherSchema = z.object({
  location: z.string(),
  coordinates: z.object({
    latitude: z.number(),
    longitude: z.number(),
  }),
  temperature: z.number(),
  description: z.string(),
  icon: z.string(),
  humidity: z.number().min(0).max(100),
  windSpeed: z.number().min(0),
  pressure: z.number().min(0),
  timestamp: z.date(),
});

export const LocationQuerySchema = z.object({
  query: z.string().min(1).max(100),
});

// Result Type for Error Handling (Hickey's Simple Made Easy)
export const ResultSchema = z.union([
  z.object({
    success: z.literal(true),
    data: z.unknown(),
  }),
  z.object({
    success: z.literal(false),
    error: z.object({
      code: z.string(),
      message: z.string(),
      details: z.unknown().optional(),
    }),
  }),
]);

// Utility Result constructors (functional programming)
export const Success = (data) => ({
  success: true,
  data,
});

export const Failure = (code, message, details = null) => ({
  success: false,
  error: { code, message, details },
});

// Type exports for TypeScript-like usage
export const User = UserSchema.parse;
export const CreateUser = CreateUserSchema.parse;
export const Location = LocationSchema.parse;
export const CreateLocation = CreateLocationSchema.parse;
export const Weather = WeatherSchema.parse;
export const LocationQuery = LocationQuerySchema.parse;