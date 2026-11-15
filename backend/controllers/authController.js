const authService = require('../services/authService');
const { successResponse } = require('../utils/apiResponse');
const { asyncHandler } = require('../utils/errorHandler');
const { HTTP_STATUS } = require('../config/constants');
const { setAuthCookies, clearAuthCookies, parseCookies } = require('../utils/cookies');
const logger = require('../utils/logger');

/**
 * Register User
 * POST /api/auth/register
 */
const register = asyncHandler(async (req, res) => {
  const result = await authService.registerUser(req.body);
  setAuthCookies(res, { token: result.token, refreshToken: result.refreshToken });
  logger.info(`User registered successfully: ${req.body.email}`);
  return successResponse(res, result, 'User registered successfully', HTTP_STATUS.CREATED);
});

/**
 * Login User
 * POST /api/auth/login
 */
const login = asyncHandler(async (req, res) => {
  const result = await authService.authenticateUser(req.body);
  setAuthCookies(res, { token: result.token, refreshToken: result.refreshToken });
  logger.info(`User logged in successfully: ${req.body.email}`);
  return successResponse(res, result, 'User logged in successfully', HTTP_STATUS.OK);
});

/**
 * Refresh Access Token
 * POST /api/auth/refresh
 */
const refreshToken = asyncHandler(async (req, res) => {
  const cookies = parseCookies(req);
  const token = req.body?.refreshToken || req.headers['x-refresh-token'] || cookies.refreshToken;
  const result = await authService.refreshUserToken(token);
  setAuthCookies(res, { token: result.token });
  return successResponse(res, result, 'Access token refreshed successfully', HTTP_STATUS.OK);
});

/**
 * Logout User
 * POST /api/auth/logout
 */
const logout = asyncHandler(async (req, res) => {
  clearAuthCookies(res);
  return successResponse(res, null, 'Logged out successfully', HTTP_STATUS.OK);
});

/**
 * Get Current Logged-in User
 * GET /api/auth/me
 */
const getMe = asyncHandler(async (req, res) => {
  return successResponse(res, { user: req.user }, 'Current user retrieved', HTTP_STATUS.OK);
});

module.exports = {
  register,
  login,
  refreshToken,
  logout,
  getMe,
};
