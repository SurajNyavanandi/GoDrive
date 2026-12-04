const mongoose = require('mongoose');
const crypto = require('crypto');
const env = require('../config/env');
const { isDbConnected } = require('../config/db');
const logger = require('../utils/logger');

const BUCKET_NAME = env.GRIDFS_BUCKET_NAME || 'uploads';

/**
 * Returns a GridFSBucket instance for the active Mongoose connection,
 * or null if MongoDB is not connected.
 */
function getGridFSBucket() {
  if (!isDbConnected() || !mongoose.connection || !mongoose.connection.db) {
    return null;
  }
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: BUCKET_NAME,
  });
}

/**
 * Extracts a 24-char hex GridFS ObjectId from either a raw ID or a `/api/files/:id` URL.
 * @param {string} value
 * @returns {string|null}
 */
function extractGridFsFileId(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (/^[a-fA-F0-9]{24}$/.test(trimmed)) {
    return trimmed;
  }
  const match = trimmed.match(/\/api\/files\/([a-fA-F0-9]{24})(?:[?#].*)?$/);
  return match ? match[1] : null;
}

/**
 * Upload a file buffer to MongoDB GridFS with safe fallback to Base64 data URL
 * when MongoDB is offline (in-memory sandbox mode).
 * Never trusts client filenames — generates random UUIDs.
 * @param {Buffer} buffer - File buffer from multer memory storage
 * @param {string} mimetype - File MIME type
 * @param {string} category - Logical category/folder tag (e.g. 'mana-drivers/kyc')
 * @returns {Promise<{ url: string, fileId?: string, simulated: boolean, message?: string }>}
 */
async function uploadDocument(buffer, mimetype, category = 'mana-drivers/kyc') {
  if (!buffer) {
    throw new Error('No file buffer provided for upload');
  }

  const bucket = getGridFSBucket();
  if (!bucket) {
    logger.info('[GridFS Sandbox] MongoDB not connected — using local data URL fallback');
    const base64Data = buffer.toString('base64');
    return {
      url: `data:${mimetype || 'image/jpeg'};base64,${base64Data}`,
      simulated: true,
      message: 'Document stored as sandbox data URL (MongoDB offline)',
    };
  }

  const filename = `${crypto.randomUUID()}_${Date.now()}`;
  const contentType = mimetype || 'application/octet-stream';

  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(filename, {
      metadata: {
        contentType,
        category,
        uploadedAt: new Date(),
      },
    });

    uploadStream.on('error', (error) => {
      logger.error('[GridFS Upload Error]', error.message);
      reject(error);
    });

    uploadStream.on('finish', () => {
      const fileId = uploadStream.id.toString();
      resolve({
        url: `/api/files/${fileId}`,
        fileId,
        simulated: false,
      });
    });

    uploadStream.end(buffer);
  });
}

/**
 * Look up a file in GridFS by ObjectId and return its metadata + download stream.
 * @param {string} fileId
 * @returns {Promise<{ invalidId?: boolean, file?: object, stream?: import('stream').Readable }|null>}
 */
async function getFileStreamById(fileId) {
  if (!mongoose.Types.ObjectId.isValid(fileId)) {
    return { invalidId: true };
  }

  const bucket = getGridFSBucket();
  if (!bucket) {
    return null;
  }

  const objectId = new mongoose.Types.ObjectId(fileId);
  const files = await bucket.find({ _id: objectId }).limit(1).toArray();
  if (!files || files.length === 0) {
    return null;
  }

  const file = files[0];
  const stream = bucket.openDownloadStream(objectId);
  return { file, stream };
}

/**
 * Delete a file from GridFS by ObjectId or `/api/files/:id` URL.
 * Silently ignores missing files.
 * @param {string} fileIdOrUrl
 * @returns {Promise<boolean>}
 */
async function deleteFileById(fileIdOrUrl) {
  const fileId = extractGridFsFileId(fileIdOrUrl);
  if (!fileId || !mongoose.Types.ObjectId.isValid(fileId)) {
    return false;
  }

  const bucket = getGridFSBucket();
  if (!bucket) {
    return false;
  }

  try {
    await bucket.delete(new mongoose.Types.ObjectId(fileId));
    return true;
  } catch (err) {
    if (!/FileNotFound/i.test(err.message)) {
      logger.warn(`[GridFS Delete Warning] Failed to delete file ${fileId}: ${err.message}`);
    }
    return false;
  }
}

/**
 * Delete all GridFS files referenced by specified fields on a record.
 * @param {object} record
 * @param {string[]} fields
 */
async function deleteFilesFromRecord(record, fields = ['aadhaarPhoto', 'licensePhoto', 'photo']) {
  if (!record) return;
  await Promise.all(
    fields.map((field) => (record[field] ? deleteFileById(record[field]) : Promise.resolve(false)))
  );
}

module.exports = {
  BUCKET_NAME,
  getGridFSBucket,
  extractGridFsFileId,
  uploadDocument,
  getFileStreamById,
  deleteFileById,
  deleteFilesFromRecord,
};
