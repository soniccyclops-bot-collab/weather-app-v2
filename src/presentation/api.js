// HTTP API Routes - Presentation layer (Kernighan's clear interfaces)
import fastify from 'fastify';
import fastifySecureSession from '@fastify/secure-session';
import fastifyStatic from '@fastify/static';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Create API routes with dependency injection
export function createApiRoutes(container) {
  const userUseCases = container.getUserUseCases();
  const locationUseCases = container.getLocationUseCases();
  const weatherUseCases = container.getWeatherUseCases();

  return async function apiRoutes(fastify, options) {
    // Authentication middleware (functional approach)
    const requireAuth = async (request, reply) => {
      const userId = request.session.userId;
      if (!userId) {
        reply.code(401).send({
          success: false,
          error: {
            code: 'AUTHENTICATION_REQUIRED',
            message: 'Authentication required',
          },
        });
        return;
      }

      // Verify user still exists
      const userResult = userUseCases.getUserById(userId);
      if (!userResult.success) {
        request.session.delete();
        reply.code(401).send({
          success: false,
          error: {
            code: 'INVALID_SESSION',
            message: 'Invalid session',
          },
        });
        return;
      }

      request.user = userResult.data;
    };

    // Error response helper (DRY principle)
    const sendError = (reply, error, statusCode = 400) => {
      reply.code(statusCode).send({
        success: false,
        error: {
          code: error.code || 'UNKNOWN_ERROR',
          message: error.message || 'An error occurred',
          details: error.details || null,
        },
      });
    };

    // Success response helper
    const sendSuccess = (reply, data, statusCode = 200) => {
      reply.code(statusCode).send({
        success: true,
        data,
      });
    };

    // User Registration
    fastify.post('/api/register', async (request, reply) => {
      const { username, password } = request.body || {};

      const result = await userUseCases.registerUser(username, password);
      if (!result.success) {
        return sendError(reply, result.error);
      }

      // Set session
      request.session.userId = result.data.id;
      sendSuccess(reply, result.data, 201);
    });

    // User Login
    fastify.post('/api/login', async (request, reply) => {
      const { username, password } = request.body || {};

      const result = await userUseCases.authenticateUser(username, password);
      if (!result.success) {
        return sendError(reply, result.error, 401);
      }

      // Set session
      request.session.userId = result.data.id;
      sendSuccess(reply, result.data);
    });

    // User Logout
    fastify.post('/api/logout', async (request, reply) => {
      request.session.delete();
      sendSuccess(reply, { message: 'Logged out successfully' });
    });

    // Get Current User
    fastify.get('/api/user', { preHandler: requireAuth }, async (request, reply) => {
      sendSuccess(reply, request.user);
    });

    // Get Weather by Location Name
    fastify.get('/api/weather/:location', async (request, reply) => {
      const { location } = request.params;

      const result = await weatherUseCases.getWeatherByLocationName(location);
      if (!result.success) {
        return sendError(reply, result.error);
      }

      sendSuccess(reply, result.data);
    });

    // Save Location
    fastify.post('/api/locations', { preHandler: requireAuth }, async (request, reply) => {
      const { name, latitude, longitude } = request.body || {};
      const userId = request.user.id;

      const result = await locationUseCases.saveLocation(userId, name, latitude, longitude);
      if (!result.success) {
        return sendError(reply, result.error);
      }

      sendSuccess(reply, result.data, 201);
    });

    // Get User Locations
    fastify.get('/api/locations', { preHandler: requireAuth }, async (request, reply) => {
      const userId = request.user.id;

      const result = locationUseCases.getUserLocations(userId);
      if (!result.success) {
        return sendError(reply, result.error);
      }

      sendSuccess(reply, result.data);
    });

    // Delete Location
    fastify.delete('/api/locations/:id', { preHandler: requireAuth }, async (request, reply) => {
      const locationId = parseInt(request.params.id);
      const userId = request.user.id;

      if (isNaN(locationId)) {
        return sendError(reply, {
          code: 'INVALID_ID',
          message: 'Invalid location ID',
        });
      }

      const result = locationUseCases.deleteLocation(locationId, userId);
      if (!result.success) {
        return sendError(reply, result.error);
      }

      sendSuccess(reply, { message: 'Location deleted successfully' });
    });

    // Get Weather for All Saved Locations
    fastify.get('/api/locations/weather', { preHandler: requireAuth }, async (request, reply) => {
      const userId = request.user.id;

      // Get user locations
      const locationsResult = locationUseCases.getUserLocations(userId);
      if (!locationsResult.success) {
        return sendError(reply, locationsResult.error);
      }

      // Get weather for all locations
      const weatherResult = await weatherUseCases.getWeatherForMultipleLocations(locationsResult.data);
      if (!weatherResult.success) {
        return sendError(reply, weatherResult.error);
      }

      sendSuccess(reply, weatherResult.data);
    });

    // Health check endpoint (Stallman's robustness)
    fastify.get('/api/health', async (request, reply) => {
      const weatherApiClient = container.getWeatherApiClient();
      const cacheStats = weatherApiClient.getCacheStats();
      
      sendSuccess(reply, {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        version: '2.0.0',
        cache: cacheStats,
      });
    });
  };
}

// Create and configure Fastify server
export function createServer(container, options = {}) {
  const app = fastify({
    logger: options.logger !== false,
    trustProxy: true,
  });

  // Session management
  app.register(fastifySecureSession, {
    secret: options.sessionSecret || process.env.SESSION_SECRET || 'development-secret-key-change-in-production',
    salt: 'weather-app-v2',
    cookie: {
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
    },
  });

  // Static file serving
  app.register(fastifyStatic, {
    root: join(__dirname, '../..', 'static'),
    prefix: '/',
  });

  // API routes
  app.register(createApiRoutes(container));

  // Root route - serve dashboard or login page
  app.get('/', async (request, reply) => {
    if (request.session.userId) {
      return reply.sendFile('dashboard.html');
    } else {
      return reply.sendFile('index.html');
    }
  });

  // Graceful shutdown
  app.addHook('onClose', async () => {
    container.close();
  });

  return app;
}