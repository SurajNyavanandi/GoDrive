/**
 * Unified Environment Configuration Module
 * Validates environment variables at startup using Zod and fails fast in production
 * if required variables (MONGO_URI, strong JWT_SECRET, CLIENT_URL) are missing.
 */
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

function findProjectRoot() {
  let curr = __dirname;
  for (let i = 0; i < 5; i++) {
    const candidatePkg = path.join(curr, 'package.json');
    if (fs.existsSync(candidatePkg)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(candidatePkg, 'utf-8'));
        if (pkg.workspaces) {
          return curr;
        }
      } catch {
        // Continue searching
      }
    }
    const parent = path.dirname(curr);
    if (parent === curr) break;
    curr = parent;
  }
  return path.resolve(__dirname, '../../..');
}

const projectRoot = findProjectRoot();
const rootEnvPath = path.join(projectRoot, '.env');
const serverEnvPath = path.resolve(__dirname, '../../.env');

if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}
if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
}
if (!fs.existsSync(rootEnvPath) && !fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
}

const currentEnv = process.env.NODE_ENV || 'development';
const isProduction = currentEnv === 'production';
const isTest = currentEnv === 'test';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default(isProduction ? 'info' : isTest ? 'silent' : 'debug'),
  MONGO_URI: z.string().default(''),
  CLIENT_URL: z.string().default('http://localhost:3000'),
  JWT_SECRET: z.string().default('dev_jwt_secret_mana_drivers_local_only_32chars'),
  JWT_EXPIRE: z.string().default('7d'),
  JWT_REFRESH_EXPIRE: z.string().default('30d'),
  ADMIN_EMAIL: z.string().default(''),
  ADMIN_PASSWORD: z.string().default(''),
  ADMIN_API_KEY: z.string().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().default(''),
  CLOUDINARY_API_KEY: z.string().default(''),
  CLOUDINARY_API_SECRET: z.string().default(''),
  RAZORPAY_KEY_ID: z.string().default(''),
  RAZORPAY_KEY_SECRET: z.string().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().default(''),
  RESEND_API_KEY: z.string().default(''),
  RESEND_FROM_EMAIL: z.string().default('support@manadrivers.com'),
  MSG91_AUTH_KEY: z.string().default(''),
  MSG91_TEMPLATE_ID: z.string().default(''),
});

const rawEnv = {
  PORT: process.env.PORT,
  NODE_ENV: process.env.NODE_ENV,
  LOG_LEVEL: process.env.LOG_LEVEL,
  MONGO_URI: process.env.MONGO_URI || '',
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:3000',
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRE: process.env.JWT_EXPIRE,
  JWT_REFRESH_EXPIRE: process.env.JWT_REFRESH_EXPIRE,
  ADMIN_EMAIL: (process.env.ADMIN_EMAIL || '').toLowerCase().trim(),
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || '',
  ADMIN_API_KEY: process.env.ADMIN_API_KEY || '',
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || '',
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || '',
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || '',
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID || '',
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET || '',
  RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  RESEND_API_KEY: process.env.RESEND_API_KEY || '',
  RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
  MSG91_AUTH_KEY: process.env.MSG91_AUTH_KEY || '',
  MSG91_TEMPLATE_ID: process.env.MSG91_TEMPLATE_ID || '',
};

const result = envSchema.safeParse(rawEnv);

if (!result.success) {
  const details = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  if (isProduction) {
    process.stderr.write(`[FATAL CONFIG ERROR] Invalid environment configuration: ${details}\n`);
    process.exit(1);
  } else if (!isTest) {
    process.stderr.write(`[CONFIG WARNING] Environment validation notices: ${details}\n`);
  }
}

const parsedData = result.success ? result.data : rawEnv;

// Fail-fast checks for production deployments
if (isProduction) {
  const missingProdErrors = [];
  if (!parsedData.MONGO_URI.trim()) {
    missingProdErrors.push('MONGO_URI is required in production');
  }
  if (
    !parsedData.JWT_SECRET ||
    parsedData.JWT_SECRET.length < 32 ||
    parsedData.JWT_SECRET.includes('dev_jwt_secret') ||
    parsedData.JWT_SECRET.includes('replace_with')
  ) {
    missingProdErrors.push('JWT_SECRET must be a strong secret of at least 32 characters in production');
  }
  if (!parsedData.CLIENT_URL.trim() || parsedData.CLIENT_URL.includes('*')) {
    missingProdErrors.push('CLIENT_URL must be explicitly configured (no wildcard) in production');
  }
  if (missingProdErrors.length > 0) {
    process.stderr.write(`[FATAL CONFIG ERROR] Production startup aborted:\n  - ${missingProdErrors.join('\n  - ')}\n`);
    process.exit(1);
  }
}

const rawAdminEmails = (parsedData.ADMIN_EMAIL || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter((e) => e && e.includes('@'));
const uniqueAdminEmails = Array.from(new Set(rawAdminEmails));
if (!isProduction && uniqueAdminEmails.length === 0) {
  uniqueAdminEmails.push('admin@manadrivers.com');
}

const env = Object.freeze({
  ...parsedData,
  adminEmails: Object.freeze(uniqueAdminEmails),
  isProduction: parsedData.NODE_ENV === 'production',
  isTest: parsedData.NODE_ENV === 'test',
  isDev: parsedData.NODE_ENV === 'development',
});

module.exports = env;
