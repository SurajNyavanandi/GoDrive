const crypto = require('crypto');

/**
 * Constant-time string comparison using crypto.timingSafeEqual.
 * Prevents timing side-channel leaks when comparing hashes, HMAC signatures, or API keys.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Generates a cryptographically secure random numeric OTP string.
 * @param {number} digits - Number of digits (e.g. 4 or 6)
 * @returns {string}
 */
function generateNumericOtp(digits = 6) {
  const min = 10 ** (digits - 1);
  const max = 10 ** digits;
  return String(crypto.randomInt(min, max));
}

module.exports = {
  safeEqual,
  generateNumericOtp,
};
