/**
 * MANA DRIVERS - Demo Drivers Seed Script
 *
 * Idempotently seeds 5 demo drivers for local/staging interview demos.
 * Mandatory safety guards prevent accidental execution in production or against live Atlas clusters.
 *
 * Usage (PowerShell):
 *   $env:SEED_DEMO="true"; $env:MONGO_URI="mongodb://127.0.0.1:27017/manadrivers"; node scripts/seedDemoDrivers.js
 */

const mongoose = require('mongoose');
const env = require('../src/config/env');
const connectDB = require('../src/config/db');
const Driver = require('../src/models/Driver');
const logger = require('../src/utils/logger');

const PLACEHOLDER_DOC_URL =
  'https://res.cloudinary.com/dfr0zghtc/image/upload/v1793252025/Minimalist_M_Steering_Wheel_Logo_tmb2mo.png';

const DEMO_DRIVERS = [
  {
    id: 'demo-drv-1',
    name: 'Ravi Kumar',
    phone: '+919000000001',
    rawPhone: '9000000001',
    location: 'Kukatpally, Hyderabad',
    driverType: 'combined',
    workingPreference: 'Hourly / Outstation',
    hourlyRate: 175,
    monthlySalary: 18000,
    experience: 8,
    rating: 4.8,
    trips: 42,
    languages: 'Telugu, Hindi, English',
    status: 'Available',
    photo: 'https://res.cloudinary.com/dfr0zghtc/image/upload/v1796366398/Ravi_n0v4x0.jpg',
    aadhaarPhoto: PLACEHOLDER_DOC_URL,
    licensePhoto: PLACEHOLDER_DOC_URL,
    aadhaarNo: 'DEMO-NOT-REAL',
    licenseNo: 'DEMO-NOT-REAL',
    bio: 'Experienced in city traffic and highway outstation trips around Kukatpally and West Hyderabad.',
    isApproved: true,
    listingStatus: 'Verified Driver',
    subscriptionPlan: 'featured',
    remainingDays: 90,
    isDemo: true,
  },
  {
    id: 'demo-drv-2',
    name: 'Syed Akbar',
    phone: '+919000000002',
    rawPhone: '9000000002',
    location: 'Shaikpet, Hyderabad',
    driverType: 'permanent',
    workingPreference: 'Permanent',
    hourlyRate: 175,
    monthlySalary: 20000,
    experience: 12,
    rating: 4.9,
    trips: 68,
    languages: 'Telugu, Hindi, Urdu, English',
    status: 'Available',
    photo: 'https://res.cloudinary.com/dfr0zghtc/image/upload/v1796366398/Akbar_wy5ltu.jpg',
    aadhaarPhoto: PLACEHOLDER_DOC_URL,
    licensePhoto: PLACEHOLDER_DOC_URL,
    aadhaarNo: 'DEMO-NOT-REAL',
    licenseNo: 'DEMO-NOT-REAL',
    bio: 'Senior permanent chauffeur with 12 years of experience driving automatic sedans and SUVs.',
    isApproved: true,
    listingStatus: 'Verified Driver',
    subscriptionPlan: 'featured',
    remainingDays: 90,
    isDemo: true,
  },
  {
    id: 'demo-drv-3',
    name: 'Srinivas Reddy',
    phone: '+919000000003',
    rawPhone: '9000000003',
    location: 'Gachibowli, Hyderabad',
    driverType: 'freelance',
    workingPreference: 'Hourly',
    hourlyRate: 175,
    experience: 5,
    rating: 4.6,
    trips: 27,
    languages: 'Telugu, English',
    status: 'Available',
    photo: 'https://res.cloudinary.com/dfr0zghtc/image/upload/v1796366398/Srinivas_febubp.jpg',
    aadhaarPhoto: PLACEHOLDER_DOC_URL,
    licensePhoto: PLACEHOLDER_DOC_URL,
    aadhaarNo: 'DEMO-NOT-REAL',
    licenseNo: 'DEMO-NOT-REAL',
    bio: 'Punctual hourly driver familiar with IT corridor, Financial District, and airport routes.',
    isApproved: true,
    listingStatus: 'Verified Driver',
    subscriptionPlan: 'free_trial',
    remainingDays: 90,
    isDemo: true,
  },
  {
    id: 'demo-drv-4',
    name: 'Mohammed Irfan',
    phone: '+919000000004',
    rawPhone: '9000000004',
    location: 'Secunderabad, Hyderabad',
    driverType: 'freelance',
    workingPreference: 'Outstation',
    hourlyRate: 175,
    experience: 10,
    rating: 4.7,
    trips: 54,
    languages: 'Hindi, Urdu, Telugu',
    status: 'Available',
    photo: 'https://res.cloudinary.com/dfr0zghtc/image/upload/v1796366398/Irfan_u464d2.jpg',
    aadhaarPhoto: PLACEHOLDER_DOC_URL,
    licensePhoto: PLACEHOLDER_DOC_URL,
    aadhaarNo: 'DEMO-NOT-REAL',
    licenseNo: 'DEMO-NOT-REAL',
    bio: 'Highway & outstation specialist covering Telangana and Andhra Pradesh routes safely.',
    isApproved: true,
    listingStatus: 'Verified Driver',
    subscriptionPlan: 'featured',
    remainingDays: 90,
    isDemo: true,
  },
  {
    id: 'demo-drv-5',
    name: 'Venkatesh Goud',
    phone: '+919000000005',
    rawPhone: '9000000005',
    location: 'LB Nagar, Hyderabad',
    driverType: 'permanent',
    workingPreference: 'Monthly',
    hourlyRate: 175,
    monthlySalary: 17500,
    experience: 6,
    rating: 4.5,
    trips: 31,
    languages: 'Telugu, Hindi',
    status: 'Available',
    photo: 'https://res.cloudinary.com/dfr0zghtc/image/upload/v1796366398/Venkatesh_r8js0h.jpg',
    aadhaarPhoto: PLACEHOLDER_DOC_URL,
    licensePhoto: PLACEHOLDER_DOC_URL,
    aadhaarNo: 'DEMO-NOT-REAL',
    licenseNo: 'DEMO-NOT-REAL',
    bio: 'Reliable monthly family driver based in LB Nagar with clean driving record.',
    isApproved: true,
    listingStatus: 'Verified Driver',
    subscriptionPlan: 'free_trial',
    remainingDays: 90,
    isDemo: true,
  },
];

function assertSafeDemoEnvironment({ requireSeedFlag = true } = {}) {
  if (process.env.NODE_ENV === 'production' || env.NODE_ENV === 'production') {
    throw new Error('SAFETY BLOCK: Refusing to run demo driver script when NODE_ENV=production.');
  }

  if (requireSeedFlag && process.env.SEED_DEMO !== 'true') {
    throw new Error('SAFETY BLOCK: Explicit flag required. Set SEED_DEMO=true to run seedDemoDrivers.');
  }

  const mongoUri = (process.env.MONGO_URI || env.MONGO_URI || '').trim();
  const blockedHost = (process.env.DEMO_SEED_BLOCKED_HOST || '').trim().toLowerCase();

  if (blockedHost && mongoUri.toLowerCase().includes(blockedHost)) {
    throw new Error(`SAFETY BLOCK: MONGO_URI matches DEMO_SEED_BLOCKED_HOST (${blockedHost}).`);
  }

  const isAtlasUri = /mongodb\+srv:\/\//i.test(mongoUri) || /\.mongodb\.net/i.test(mongoUri);
  if (isAtlasUri && process.env.ALLOW_ATLAS_DEMO_SEED !== 'true') {
    throw new Error(
      'SAFETY BLOCK: MONGO_URI appears to be a MongoDB Atlas cluster. Set ALLOW_ATLAS_DEMO_SEED=true to explicitly allow seeding it.'
    );
  }
}

async function seedDemoDrivers({ closeConnection = true } = {}) {
  assertSafeDemoEnvironment({ requireSeedFlag: true });

  logger.info('Connecting to MongoDB to seed demo drivers...');
  const connected = await connectDB();
  if (!connected && mongoose.connection.readyState !== 1) {
    throw new Error('Cannot seed demo drivers: MongoDB connection could not be established.');
  }

  const expiryDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  let inserted = 0;
  let updated = 0;
  const results = [];

  for (const driver of DEMO_DRIVERS) {
    const existing = await Driver.findOne({ phone: driver.phone }).lean();
    const payload = {
      ...driver,
      subscriptionExpiry: expiryDate,
    };

    if (existing) {
      await Driver.findOneAndUpdate(
        { phone: driver.phone },
        { $set: payload },
        { returnDocument: 'after', runValidators: true }
      );
      updated += 1;
      results.push({ action: 'updated', id: existing.id || driver.id, name: driver.name, phone: driver.phone });
    } else {
      await Driver.create(payload);
      inserted += 1;
      results.push({ action: 'inserted', id: driver.id, name: driver.name, phone: driver.phone });
    }
  }

  console.log('\n=== Demo Drivers Seed Summary ===');
  for (const r of results) {
    console.log(`  [${r.action.toUpperCase()}] ${r.name} (${r.phone}) -> ${r.id}`);
  }
  console.log(`Total: ${inserted} inserted, ${updated} updated.\n`);

  if (closeConnection) {
    await mongoose.connection.close(false);
  }

  return { inserted, updated, results };
}

if (require.main === module) {
  seedDemoDrivers({ closeConnection: true })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err.message || err);
      process.exit(1);
    });
}

module.exports = {
  DEMO_DRIVERS,
  assertSafeDemoEnvironment,
  seedDemoDrivers,
};
