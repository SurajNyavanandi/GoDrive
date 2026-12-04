const { getFileStreamById } = require('../services/gridfsService');
const { errorResponse } = require('../utils/apiResponse');
const { asyncHandler } = require('../utils/errorHandler');
const { HTTP_STATUS } = require('../config/constants');
const logger = require('../utils/logger');

const getFileHandler = asyncHandler(async (req, res) => {
  const result = await getFileStreamById(req.params.id);

  if (result && result.invalidId) {
    return errorResponse(res, 'Invalid file ID format.', HTTP_STATUS.BAD_REQUEST, 'INVALID_FILE_ID');
  }

  if (!result || !result.file || !result.stream) {
    return errorResponse(res, 'File not found.', HTTP_STATUS.NOT_FOUND, 'FILE_NOT_FOUND');
  }

  const { file, stream } = result;
  const contentType =
    (file.metadata && file.metadata.contentType) || file.contentType || 'application/octet-stream';

  res.setHeader('Content-Type', contentType);
  if (typeof file.length === 'number') {
    res.setHeader('Content-Length', file.length);
  }
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

  stream.on('error', (err) => {
    logger.error(`[GridFS Stream Error] ${err.message}`);
    if (!res.headersSent) {
      errorResponse(res, 'Failed to read file from storage.', HTTP_STATUS.INTERNAL_SERVER_ERROR, 'FILE_STREAM_ERROR');
    } else {
      res.destroy(err);
    }
  });

  stream.pipe(res);
});

module.exports = {
  getFileHandler,
};
