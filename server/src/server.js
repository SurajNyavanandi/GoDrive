const mongoose = require('mongoose');
const env = require('./config/env');
const connectDB = require('./config/db');
const { createApp } = require('./app');
const logger = require('./utils/logger');

const PORT = env.PORT;
let serverInstance = null;

/**
 * Connects to MongoDB, initializes Express, and binds the HTTP server.
 */
async function startServer() {
  await connectDB();
  const app = await createApp();

  if (!env.isTest) {
    const startListening = (port, fallbackPort = 5000) => {
      serverInstance = app.listen(port, '0.0.0.0', () => {
        logger.info(`Mana Drivers server listening at http://0.0.0.0:${port}`);
      });
      // Exceed reverse proxy (Render/Nginx) 60s idle timeout to prevent 502 resets
      serverInstance.keepAliveTimeout = 65000;
      serverInstance.headersTimeout = 66000;
      serverInstance.on('error', (err) => {
        if (err.code === 'EADDRINUSE' && fallbackPort && port !== fallbackPort) {
          logger.warn(
            `Port ${port} in use. Automatically starting backend on port ${fallbackPort}...`
          );
          startListening(fallbackPort, null);
        } else {
          logger.error('HTTP server startup error:', err);
          handleShutdown('serverError');
        }
      });
    };
    startListening(PORT, PORT === 5000 ? 5001 : 5000);
  }

  return app;
}

/**
 * Drains active HTTP connections and closes MongoDB cleanly before exit.
 */
async function handleShutdown(signal) {
  logger.info(`Received ${signal}. Initiating graceful shutdown...`);
  if (serverInstance) {
    serverInstance.close(async () => {
      logger.info('HTTP server closed. Draining database connection...');
      try {
        if (mongoose.connection.readyState !== 0) {
          await mongoose.connection.close(false);
          logger.info('MongoDB connection closed cleanly.');
        }
      } catch (err) {
        logger.error('Error closing database connection:', err);
      }
      process.exit(0);
    });

    setTimeout(() => {
      logger.error('Graceful shutdown timed out after 10s, forcing exit.');
      process.exit(1);
    }, 10000).unref();
  } else {
    process.exit(0);
  }
}

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Promise Rejection at:', { promise, reason });
  handleShutdown('unhandledRejection');
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception thrown:', err);
  handleShutdown('uncaughtException');
});

if (require.main === module) {
  startServer().catch((err) => {
    logger.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = { createApp, startServer, handleShutdown };
