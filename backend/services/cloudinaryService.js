let cloudinary;
try {
  cloudinary = require('cloudinary').v2;
} catch {
  cloudinary = null;
}

const env = require('../config/env');
const logger = require('../utils/logger');
const crypto = require('crypto');

const cloudName = env.CLOUDINARY_CLOUD_NAME;
const apiKey = env.CLOUDINARY_API_KEY;
const apiSecret = env.CLOUDINARY_API_SECRET;

const isConfigured = Boolean(
  cloudinary &&
  cloudName &&
  apiKey &&
  apiSecret &&
  !cloudName.startsWith('xxx') &&
  !cloudName.startsWith('dummy') &&
  !apiKey.startsWith('xxx') &&
  !apiKey.startsWith('dummy') &&
  cloudName.length > 3 &&
  apiKey.length > 5
);

if (isConfigured && cloudinary) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

/**
 * Upload a file buffer to Cloudinary with safe fallback to Base64 data URL
 * Never trusts client filenames — generates random UUIDs.
 * @param {Buffer} buffer - File buffer from multer memory storage
 * @param {string} mimetype - File mime type
 * @param {string} folder - Target folder in Cloudinary
 * @returns {Promise<{ url: string, simulated: boolean, publicId?: string }>}
 */
const uploadDocument = async (buffer, mimetype, folder = 'mana-drivers/kyc') => {
  if (!buffer) {
    throw new Error('No file buffer provided for upload');
  }

  // Safe fallback if Cloudinary is not configured in environment
  if (!isConfigured) {
    logger.info('[Cloudinary Sandbox] Credentials not configured in .env — using local data URL fallback');
    const base64Data = buffer.toString('base64');
    const dataUrl = `data:${mimetype || 'image/jpeg'};base64,${base64Data}`;
    return {
      url: dataUrl,
      simulated: true,
      message: 'Document stored as sandbox data URL (Cloudinary offline)',
    };
  }

  const randomPublicId = `${crypto.randomUUID()}_${Date.now()}`;

  // Upload stream to Cloudinary
  return new Promise((resolve, reject) => { // eslint-disable-line no-unused-vars
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        public_id: randomPublicId,
        resource_type: 'auto',
      },
      (error, result) => {
        if (error) {
          logger.warn('[Cloudinary Upload Error] Falling back to data URL: ' + error.message);
          // Fallback on transient error
          const base64Data = buffer.toString('base64');
          return resolve({
            url: `data:${mimetype || 'image/jpeg'};base64,${base64Data}`,
            simulated: true,
            error: error.message,
          });
        }
        resolve({
          url: result.secure_url || result.url,
          publicId: result.public_id,
          simulated: false,
        });
      }
    );

    uploadStream.end(buffer);
  });
};

module.exports = {
  cloudinary,
  uploadDocument,
  isConfigured,
};
