const mongoose = require('mongoose');
const dns = require('dns');
const env = require('./env');
const logger = require('../utils/logger');

if (!env.isTest && process.env.MONGO_DNS_SERVERS) {
  try {
    const servers = process.env.MONGO_DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean);
    if (servers.length > 0) {
      dns.setServers(servers);
    }
  } catch (dnsErr) {
    logger.warn('Could not set custom DNS servers:', dnsErr.message);
  }
}

let isConnected = false;
let connectionListenersSetup = false;

function setupConnectionListeners() {
  if (connectionListenersSetup) return;
  connectionListenersSetup = true;

  mongoose.connection.on('connected', () => {
    isConnected = true;
    logger.info('[Database] MongoDB connection established');
  });

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
    logger.warn('[Database] MongoDB connection disconnected');
  });

  mongoose.connection.on('reconnected', () => {
    isConnected = true;
    logger.info('[Database] MongoDB connection re-established');
  });

  mongoose.connection.on('error', (err) => {
    logger.error('[Database] MongoDB runtime connection error', err);
  });
}

/**
 * Connect to MongoDB with connection pooling and retry logic.
 * In production, throws on failure so the server does not run without a database.
 */
const connectDB = async (maxRetries = 3, retryDelayMs = 1500) => {
  setupConnectionListeners();
  mongoose.set('bufferCommands', false);
  mongoose.set('autoIndex', !env.isProduction);

  if (mongoose.connection.readyState === 1) {
    isConnected = true;
    return true;
  }

  if (mongoose.connection.readyState === 2) {
    try {
      await mongoose.connection.asPromise();
      isConnected = true;
      return true;
    } catch {
      // Fall through to retry connection
    }
  }

  const rawUri = (env.isTest && process.env.MONGO_URI) || env.MONGO_URI;
  if (!rawUri) {
    if (env.isProduction) {
      throw new Error('MONGO_URI is required in production mode.');
    }
    logger.warn('[Database] MONGO_URI not configured — running in empty in-memory mode for local development.');
    return false;
  }

  let mongoUri = rawUri.trim();
  if (mongoUri.startsWith('mongodb+srv://') && !mongoUri.includes('/', 14)) {
    mongoUri = `${mongoUri}/manadrivers?retryWrites=true&w=majority`;
  }

  const effectiveMaxRetries = env.isTest ? 1 : maxRetries;
  const effectiveDelay = env.isTest ? 50 : retryDelayMs;

  const poolOptions = {
    maxPoolSize: 10,
    minPoolSize: 2,
    socketTimeoutMS: 45000,
    serverSelectionTimeoutMS: env.isTest ? 1000 : 5000,
    connectTimeoutMS: env.isTest ? 1000 : 5000,
    autoIndex: !env.isProduction,
  };

  let lastError = null;
  for (let attempt = 1; attempt <= effectiveMaxRetries; attempt++) {
    try {
      await mongoose.connect(mongoUri, poolOptions);
      isConnected = true;
      logger.info('MongoDB connected successfully with connection pooling (pool: 2-10)');
      return true;
    } catch (err) {
      lastError = err;
      logger.warn(`[Database] Connection attempt ${attempt}/${effectiveMaxRetries} failed: ${err.message}`);
      if (attempt < effectiveMaxRetries) {
        await new Promise((resolve) => setTimeout(resolve, effectiveDelay * attempt));
      }
    }
  }

  if (env.isProduction) {
    throw lastError || new Error('Failed to establish MongoDB connection in production.');
  }

  logger.warn('[Database] MongoDB unavailable — operating in local in-memory mode for development.');
  return false;
};

const disconnectDB = async () => {
  try {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close(false);
      isConnected = false;
      logger.info('[Database] MongoDB connection closed cleanly');
    }
  } catch (err) {
    logger.error('[Database] Error closing MongoDB connection', err);
  }
};

module.exports = connectDB;
module.exports.disconnectDB = disconnectDB;
module.exports.isDbConnected = () => isConnected || mongoose.connection.readyState === 1;
