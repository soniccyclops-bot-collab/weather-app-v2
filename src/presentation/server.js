// Main Server Entry Point - Application composition root (Clean Architecture)
import dotenv from 'dotenv';
import { Container } from '../application/container.js';
import { createServer } from './api.js';

// Load environment configuration
dotenv.config();

// Configuration with sensible defaults (Stallman's robustness)
const config = {
  port: parseInt(process.env.PORT) || 3000,
  host: process.env.HOST || '0.0.0.0',
  sessionSecret: process.env.SESSION_SECRET,
  weatherApiKey: process.env.OPENWEATHER_API_KEY,
  dbPath: process.env.DB_PATH || 'weather_app_v2.db',
  logLevel: process.env.LOG_LEVEL || 'info',
  nodeEnv: process.env.NODE_ENV || 'development',
};

// Validate required configuration
function validateConfig() {
  const errors = [];

  if (!config.weatherApiKey) {
    errors.push('OPENWEATHER_API_KEY environment variable is required');
  }

  if (!config.sessionSecret && config.nodeEnv === 'production') {
    errors.push('SESSION_SECRET environment variable is required in production');
  }

  if (errors.length > 0) {
    console.error('Configuration errors:');
    errors.forEach(error => console.error(`  - ${error}`));
    process.exit(1);
  }
}

// Graceful shutdown handler (Torvalds' reliability focus)
function setupGracefulShutdown(server, container) {
  const shutdown = async (signal) => {
    console.log(`\nReceived ${signal}, shutting down gracefully...`);
    
    try {
      await server.close();
      container.close();
      console.log('Server closed successfully');
      process.exit(0);
    } catch (error) {
      console.error('Error during shutdown:', error);
      process.exit(1);
    }
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

// Application startup (composition root pattern)
async function startApplication() {
  try {
    // Validate configuration first
    validateConfig();

    // Create dependency injection container
    const container = new Container({
      dbPath: config.dbPath,
      weatherApiKey: config.weatherApiKey,
    });

    // Create and configure server
    const server = createServer(container, {
      sessionSecret: config.sessionSecret,
      logger: config.nodeEnv !== 'test',
    });

    // Setup graceful shutdown
    setupGracefulShutdown(server, container);

    // Start server
    const address = await server.listen({
      port: config.port,
      host: config.host,
    });

    console.log(`Weather App V2 server listening at ${address}`);
    console.log(`Environment: ${config.nodeEnv}`);
    console.log(`Log level: ${config.logLevel}`);
    
    if (config.nodeEnv === 'development') {
      console.log('Development mode - detailed logging enabled');
    }

    return { server, container };
  } catch (error) {
    console.error('Failed to start application:', error);
    process.exit(1);
  }
}

// Start the application if this module is the main entry point
if (import.meta.url === `file://${process.argv[1]}`) {
  startApplication();
}

// Export for testing and programmatic use
export { startApplication, config };