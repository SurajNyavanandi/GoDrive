const express = require('express');
const connectDB = require('./config/db');
const { createApp } = require('./app');

const rootApp = express();
let initPromise = null;

/**
 * Lazily connects to MongoDB and initializes the Express app once per serverless instance.
 */
function getInitializedApp() {
  if (!initPromise) {
    initPromise = (async () => {
      await connectDB();
      return createApp();
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

rootApp.use(async (req, res, next) => {
  try {
    const app = await getInitializedApp();
    return app(req, res, next);
  } catch (err) {
    return next(err);
  }
});

module.exports = rootApp;
