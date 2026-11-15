const env = require('../config/env');

function getCookieOptions(maxAgeMs) {
  const isProd = env.isProduction;
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: maxAgeMs,
  };
}

function setAuthCookies(res, { token, refreshToken } = {}) {
  if (token) {
    res.cookie('token', token, getCookieOptions(7 * 24 * 60 * 60 * 1000));
  }
  if (refreshToken) {
    res.cookie('refreshToken', refreshToken, getCookieOptions(30 * 24 * 60 * 60 * 1000));
  }
}

function clearAuthCookies(res) {
  const isProd = env.isProduction;
  const clearOpts = {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  };
  res.clearCookie('token', clearOpts);
  res.clearCookie('refreshToken', clearOpts);
  res.clearCookie('mana_admin_token', clearOpts);
  res.clearCookie('auth_token', clearOpts);
}

function parseCookies(req) {
  const rawCookie = req.headers?.cookie;
  if (!rawCookie) return {};
  return rawCookie.split(';').reduce((acc, pair) => {
    const idx = pair.indexOf('=');
    if (idx > 0) {
      const key = pair.slice(0, idx).trim();
      try {
        acc[key] = decodeURIComponent(pair.slice(idx + 1).trim());
      } catch {
        acc[key] = pair.slice(idx + 1).trim();
      }
    }
    return acc;
  }, {});
}

module.exports = {
  setAuthCookies,
  clearAuthCookies,
  parseCookies,
};
