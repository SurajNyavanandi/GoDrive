/**
 * MANA DRIVERS - Database Initialization Script
 *
 * Seeds required global PricingSettings and optionally creates the initial Admin
 * account when ADMIN_EMAIL and ADMIN_PASSWORD are provided via environment variables.
 * Never seeds dummy drivers or fake customer reviews.
 */

const mongoose = require('mongoose');
const env = require('../src/config/env');
const connectDB = require('../src/config/db');
const { DEFAULT_PRICING } = require('../src/config/constants');
const PricingSettings = require('../src/models/PricingSettings');
const User = require('../src/models/User');
const logger = require('../src/utils/logger');

async function runSeed() {
  logger.info('Connecting to MongoDB for initial configuration setup...');
  const connected = await connectDB();
  if (!connected && mongoose.connection.readyState !== 1) {
    logger.error('Cannot run setup seed: MongoDB connection could not be established.');
    process.exit(1);
  }

  const existingPricing = await PricingSettings.findOne({ key: 'global_pricing' }).lean();
  if (!existingPricing) {
    await PricingSettings.create({
      key: 'global_pricing',
      ...DEFAULT_PRICING,
    });
    logger.info('Default global pricing configuration initialized.');
  } else {
    logger.info('Global pricing configuration already exists; skipping.');
  }

  const adminEmail = (env.adminEmails && env.adminEmails[0]) || '';
  const adminPassword = (env.ADMIN_PASSWORD || '').trim();

  if (adminEmail && adminPassword && adminPassword.length >= 6) {
    const existingAdmin = await User.findOne({ email: adminEmail }).lean();
    if (!existingAdmin) {
      await User.create({
        name: 'Portal Admin',
        email: adminEmail,
        password: adminPassword,
        role: 'admin',
      });
      logger.info(`Initial admin account created for ${adminEmail}.`);
    } else {
      logger.info(`Admin account already exists for ${adminEmail}; skipping.`);
    }
  } else {
    logger.info('Skipping initial admin user creation (set ADMIN_EMAIL and ADMIN_PASSWORD to bootstrap one).');
  }

  await mongoose.connection.close(false);
  logger.info('Database configuration setup complete.');
  process.exit(0);
}

if (require.main === module) {
  runSeed().catch((err) => {
    logger.error('Seed execution error:', err);
    process.exit(1);
  });
}

module.exports = { runSeed };
