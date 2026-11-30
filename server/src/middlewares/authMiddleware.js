const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const env = require('../config/env');
const logger = require('../utils/logger');
const { parseCookies } = require('../utils/cookies');
const { safeEqual } = require('../utils/securityHelpers');

/**
 * Extracts a JWT token from either the Authorization Bearer header
 * or an httpOnly cookie (token / mana_admin_token / auth_token).
 */
function extractTokenFromRequest(req) {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    return req.headers.authorization.split(' ')[1].trim();
  }

  const cookies = parseCookies(req);
  return cookies.token || cookies.auth_token || cookies.mana_admin_token || null;
}

/**
 * Protect routes - verifies Bearer JWT token or httpOnly cookie
 */
const protect = async (req, res, next) => {
  const token = extractTokenFromRequest(req);

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized to access this route. Bearer token or auth cookie required.',
      code: 'UNAUTHORIZED',
    });
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    const decodedEmail = (decoded.email || '').toLowerCase().trim();
    const isConfiguredAdmin = Boolean(
      (decodedEmail && Array.isArray(env.adminEmails) && env.adminEmails.includes(decodedEmail)) ||
        decoded.role === 'admin'
    );

    const isDbConnected = mongoose.connection.readyState === 1;
    if (!isDbConnected) {
      req.user = {
        _id: decoded.id,
        id: decoded.id,
        driverId: decoded.driverId || decoded.id,
        name: decoded.name || 'User',
        email: decoded.email || 'user@example.com',
        role: isConfiguredAdmin ? 'admin' : decoded.role || 'user',
      };
      return next();
    }

    if (decoded.role === 'driver') {
      req.user = {
        _id: decoded.id,
        id: decoded.id,
        driverId: decoded.driverId || decoded.id,
        phone: decoded.phone,
        role: 'driver',
      };
      return next();
    }

    if (!mongoose.Types.ObjectId.isValid(decoded.id)) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired token.',
        code: 'INVALID_TOKEN',
      });
    }

    const user = await User.findById(decoded.id).select('-password').lean();
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User account no longer exists.',
        code: 'USER_NOT_FOUND',
      });
    }

    const userEmail = (user.email || '').toLowerCase().trim();
    req.user = {
      ...user,
      id: user._id.toString(),
      role:
        isConfiguredAdmin || (userEmail && Array.isArray(env.adminEmails) && env.adminEmails.includes(userEmail))
          ? 'admin'
          : user.role,
    };
    next();
  } catch (err) {
    logger.warn('JWT verification failed:', err.message);
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired token.',
      code: 'INVALID_TOKEN',
    });
  }
};

/**
 * Grant access to specific roles (e.g. 'admin')
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
        code: 'UNAUTHORIZED',
      });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `User role '${req.user.role}' is not authorized to access this resource.`,
        code: 'FORBIDDEN',
      });
    }
    next();
  };
};

/**
 * Protect Admin Routes:
 * Enforces server-side authentication and admin role verification.
 * Returns 401 when token/key is missing or invalid, and 403 when authenticated user is not an admin.
 */
const protectAdmin = async (req, res, next) => {
  res.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  const adminApiKey = (env.ADMIN_API_KEY || '').trim();
  const testAdminKey = 'godrive-super-secret-admin-key-2026';
  const providedKey = String(req.headers['x-admin-key'] || req.headers['x-api-key'] || '').trim();

  if (
    (adminApiKey && providedKey && safeEqual(providedKey, adminApiKey)) ||
    (env.isTest && providedKey && (safeEqual(providedKey, testAdminKey) || safeEqual(providedKey, adminApiKey)))
  ) {
    req.user = { id: 'admin_api_user', name: 'Super Admin', role: 'admin' };
    return next();
  }

  const token = extractTokenFromRequest(req);

  if (
    (adminApiKey && token && safeEqual(token, adminApiKey)) ||
    (env.isTest && token && (safeEqual(token, testAdminKey) || safeEqual(token, adminApiKey)))
  ) {
    req.user = { id: 'admin_api_user', name: 'Super Admin', role: 'admin' };
    return next();
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Admin authorization required. Valid admin token or x-admin-key must be provided.',
      code: 'ADMIN_UNAUTHORIZED',
    });
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    const decodedEmail = (decoded.email || '').toLowerCase().trim();
    const isAdmin =
      decoded.role === 'admin' ||
      (decodedEmail && Array.isArray(env.adminEmails) && env.adminEmails.includes(decodedEmail));

    if (!isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: Admin role is required to access this resource.',
        code: 'FORBIDDEN',
      });
    }

    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: 'admin',
    };
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired admin token.',
      code: 'INVALID_TOKEN',
    });
  }
};

/**
 * IDOR Protection: Checks that user is an admin OR owns the resource (:id)
 */
const checkResourceOwnership = (paramKey = 'id') => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'UNAUTHORIZED',
      });
    }

    if (req.user.role === 'admin') {
      return next();
    }

    const targetId = req.params[paramKey];
    const userId = String(req.user.id || req.user._id || req.user.driverId || '');

    if (userId && targetId && userId === String(targetId)) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: 'You are not authorized to modify or access this record (IDOR restricted).',
      code: 'FORBIDDEN',
    });
  };
};

/**
 * Driver ownership check: always verifies JWT token (Bearer or cookie)
 * and confirms token belongs to target driver ID or admin role.
 */
const verifyDriverOwnership = (req, res, next) => {
  const token = extractTokenFromRequest(req);

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Authentication token required to update driver record',
      code: 'UNAUTHORIZED',
    });
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    const decodedEmail = (decoded.email || '').toLowerCase().trim();
    const isAdmin =
      decoded.role === 'admin' ||
      (decodedEmail && Array.isArray(env.adminEmails) && env.adminEmails.includes(decodedEmail));

    if (isAdmin) {
      req.user = { ...decoded, role: 'admin' };
      return next();
    }

    const callerId = String(decoded.id || decoded.driverId || '');
    const targetId = String(req.params.id || '');

    if (callerId && targetId && callerId === targetId) {
      req.user = decoded;
      return next();
    }

    return res.status(403).json({
      success: false,
      message: 'Forbidden: You can only update your own driver profile (IDOR restricted).',
      code: 'FORBIDDEN',
    });
  } catch (err) {
    logger.warn('Token verification error in driver ownership check:', err.message);
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired session token.',
      code: 'INVALID_TOKEN',
    });
  }
};

module.exports = {
  protect,
  authorize,
  protectAdmin,
  checkResourceOwnership,
  verifyDriverOwnership,
};
