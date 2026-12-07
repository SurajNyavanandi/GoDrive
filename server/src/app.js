const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const env = require('./config/env');
const apiRoutes = require('./routes');
const { getHealthStatus, getLiveness, getReadiness } = require('./controllers/healthController');
const { errorHandler, notFoundHandler } = require('./utils/errorHandler');
const logger = require('./utils/logger');
const { generalLimiter } = require('./middlewares/rateLimiter');

// Recursively drop MongoDB operator keys ($ and .) to prevent NoSQL injection
function sanitizeMongoOperators(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map(sanitizeMongoOperators);
  }
  const clean = {};
  for (const [key, value] of Object.entries(obj)) {
    if (key.startsWith('$') || key.includes('.')) {
      continue;
    }
    clean[key] = sanitizeMongoOperators(value);
  }
  return clean;
}

/**
 * Configures and returns the Express application instance without binding a port.
 */
async function createApp() {
  const app = express();
  const isProduction = env.isProduction;

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: false, // Allows Razorpay checkout and external media assets
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use((req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'accelerometer=(self "https://checkout.razorpay.com" "https://api.razorpay.com"), gyroscope=(self "https://checkout.razorpay.com" "https://api.razorpay.com"), geolocation=(self)'
    );
    next();
  });

  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        if (req.headers['x-no-compression']) {
          return false;
        }
        return compression.filter(req, res);
      },
    })
  );

  const rawClientUrls = (env.CLIENT_URL || '')
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o && o !== '*');

  const platformSelfOrigins = [
    process.env.APP_URL,
    process.env.RENDER_EXTERNAL_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '',
    ...(process.env.NG_ALLOWED_HOSTS || '')
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean)
      .map((h) => (h.startsWith('http') ? h : `https://${h}`)),
  ]
    .map((o) => (o || '').trim().replace(/\/+$/, ''))
    .filter((o) => o && o !== '*');

  const allowedOrigins = Array.from(
    new Set([
      ...(rawClientUrls.length > 0
        ? rawClientUrls.map((o) => o.replace(/\/+$/, ''))
        : !isProduction
          ? ['http://localhost:3000', 'http://localhost:5173', 'http://127.0.0.1:3000', 'http://127.0.0.1:5173']
          : []),
      ...platformSelfOrigins,
    ])
  );

  const corsOptionsDelegate = (req, callback) => {
    const origin = req.headers.origin;
    const baseOptions = {
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'x-admin-key', 'x-api-key'],
      exposedHeaders: ['X-Request-Id', 'x-rtb-fingerprint-id', 'request-id'],
      credentials: true,
      maxAge: 86400,
    };

    if (!origin) {
      return callback(null, { ...baseOptions, origin: true });
    }

    const forwardedHost = (req.headers['x-forwarded-host'] || req.headers.host || '')
      .toString()
      .split(',')[0]
      .trim()
      .toLowerCase();
    let isSameHost = false;
    try {
      if (forwardedHost && new URL(origin).host.toLowerCase() === forwardedHost) {
        isSameHost = true;
      }
    } catch {
      // Malformed origin falls through to strict allowlist
    }

    const allowAll = !env.isTest && ((env.CLIENT_URL || '').includes('*') || allowedOrigins.includes('*') || !isProduction);

    if (
      allowAll ||
      isSameHost ||
      allowedOrigins.includes(origin) ||
      (!isProduction && (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')))
    ) {
      return callback(null, { ...baseOptions, origin: true });
    }

    logger.warn(`CORS rejected origin: ${origin}`);
    return callback(new Error(`CORS Error: Origin ${origin} not allowed by CORS policy`));
  };

  app.use('/api', cors(corsOptionsDelegate));
  app.use('/health', cors(corsOptionsDelegate));

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  app.use((req, res, next) => {
    if (req.body && typeof req.body === 'object') {
      req.body = sanitizeMongoOperators(req.body);
    }
    if (req.query && typeof req.query === 'object') {
      req.query = sanitizeMongoOperators(req.query);
    }
    if (req.params && typeof req.params === 'object') {
      req.params = sanitizeMongoOperators(req.params);
    }
    next();
  });

  // Normalize accidental double /api/api/* prefix
  app.use((req, res, next) => {
    if (req.url.startsWith('/api/api/')) {
      req.url = req.url.replace(/^\/api\/api\//, '/api/');
    }
    next();
  });

  app.use((req, res, next) => {
    req.id = req.headers['x-request-id'] || crypto.randomUUID();
    res.setHeader('X-Request-Id', req.id);
    next();
  });

  app.get('/health', getHealthStatus);
  app.get('/health/live', getLiveness);
  app.get('/health/ready', getReadiness);

  app.use('/api', generalLimiter);

  app.use(
    '/api',
    (req, res, next) => {
      const start = Date.now();
      res.on('finish', () => {
        logger.api(req, res, Date.now() - start);
      });
      next();
    },
    apiRoutes
  );

  app.use('/api', (req, res) => {
    logger.warn(`API Route Not Found: ${req.method} ${req.originalUrl || req.path}`);
    res.status(404).json({
      success: false,
      message: `API route ${req.method} ${req.originalUrl || req.path} not found`,
      code: 'NOT_FOUND',
    });
  });

  logger.info(`Express app initialized in ${isProduction ? 'PRODUCTION' : 'DEVELOPMENT'} mode`);
  const clientDir = path.resolve(__dirname, '../../client');
  const distPath = path.resolve(clientDir, 'dist');

  if (!process.env.VERCEL && isProduction && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/health')) {
        return res.sendFile(path.join(distPath, 'index.html'));
      }
      next();
    });
  } else if (isProduction || env.PORT === 5000 || process.env.STANDALONE_API || process.env.VERCEL) {
    app.get('/', (req, res) => {
      res.json({
        success: true,
        service: 'Mana Drivers API',
        environment: env.NODE_ENV,
        health: '/health',
        apiDocs: '/api',
      });
    });
  } else if (!env.isTest) {
    try {
      let viteModule;
      try {
        viteModule = await import('vite');
      } catch (_importErr) {
        const vitePath = require.resolve('vite', {
          paths: [clientDir, path.resolve(__dirname, '../..'), __dirname],
        });
        const { pathToFileURL } = require('url');
        viteModule = await import(pathToFileURL(vitePath).href);
      }
      const { createServer: createViteServer } = viteModule;
      const vite = await createViteServer({
        server: { middlewareMode: true, host: '0.0.0.0', allowedHosts: 'all', hmr: false },
        appType: 'spa',
        root: clientDir,
        configFile: path.resolve(clientDir, 'vite.config.js'),
      });
      app.use(vite.middlewares);

      app.use(async (req, res, next) => {
        if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/health')) {
          try {
            const indexHtmlPath = path.resolve(clientDir, 'index.html');
            if (fs.existsSync(indexHtmlPath)) {
              let template = await fs.promises.readFile(indexHtmlPath, 'utf-8');
              template = await vite.transformIndexHtml(req.originalUrl, template);
              return res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
            }
          } catch (e) {
            return next(e);
          }
        }
        next();
      });
    } catch (viteErr) {
      logger.warn('Vite dev middleware initialization fallback:', viteErr.message);
      if (fs.existsSync(distPath)) {
        app.use(express.static(distPath));
        app.use((req, res, next) => {
          if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/health')) {
            return res.sendFile(path.join(distPath, 'index.html'));
          }
          next();
        });
      }
    }
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp, sanitizeMongoOperators };
