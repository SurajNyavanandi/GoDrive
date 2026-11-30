const express = require('express');
const router = express.Router();
const {
  sendOtpHandler,
  retryOtpHandler,
  verifyOtpHandler,
} = require('../controllers/otpController');
const { validate } = require('../middlewares/validateMiddleware');
const { otpSendSchema, otpRetrySchema, otpVerifySchema } = require('../validators');
const { otpLimiter } = require('../middlewares/rateLimiter');

router.post('/send', otpLimiter, validate(otpSendSchema, 'body'), sendOtpHandler);
router.post('/retry', otpLimiter, validate(otpRetrySchema, 'body'), retryOtpHandler);
router.post('/verify', otpLimiter, validate(otpVerifySchema, 'body'), verifyOtpHandler);

module.exports = router;
