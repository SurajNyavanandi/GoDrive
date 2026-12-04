/**
 * MANA DRIVERS - Demo Drivers Cleanup Script
 *
 * Deletes ONLY drivers marked with `isDemo: true` and removes any GridFS files
 * referenced by their photo/KYC fields.
 *
 * Usage (PowerShell):
 *   $env:MONGO_URI="mongodb://127.0.0.1:27017/manadrivers"; node scripts/removeDemoDrivers.js
 */

const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const Driver = require('../src/models/Driver');
const { deleteFilesFromRecord } = require('../src/services/gridfsService');
const { assertSafeDemoEnvironment } = require('./seedDemoDrivers');
const logger = require('../src/utils/logger');

async function removeDemoDrivers({ closeConnection = true } = {}) {
  assertSafeDemoEnvironment({ requireSeedFlag: false });

  logger.info('Connecting to MongoDB to remove demo drivers...');
  const connected = await connectDB();
  if (!connected && mongoose.connection.readyState !== 1) {
    throw new Error('Cannot remove demo drivers: MongoDB connection could not be established.');
  }

  const demoDrivers = await Driver.find({ isDemo: true }).lean();

  for (const driver of demoDrivers) {
    await deleteFilesFromRecord(driver);
  }

  const deleteResult = await Driver.deleteMany({ isDemo: true });
  const deletedCount = deleteResult.deletedCount || 0;

  console.log(`\n=== Demo Drivers Cleanup Summary ===`);
  console.log(`  Removed ${deletedCount} demo driver(s) (isDemo: true).\n`);

  if (closeConnection) {
    await mongoose.connection.close(false);
  }

  return { deletedCount };
}

if (require.main === module) {
  removeDemoDrivers({ closeConnection: true })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err.message || err);
      process.exit(1);
    });
}

module.exports = {
  removeDemoDrivers,
};
