import axios from 'axios';

/**
 * Central Axios API Client for Mana Drivers
 * - Resolves baseURL from VITE_API_URL (defaults to '/api')
 * - Sends credentials (cookies) and Bearer JWT token automatically
 * - Handles 401 globally by clearing session storage and notifying auth listeners
 */
const rawApiUrl = (import.meta.env?.VITE_API_URL || '').trim();

let baseURL = '/api';
if (rawApiUrl) {
  let cleaned = rawApiUrl;
  while (cleaned.endsWith('/')) cleaned = cleaned.slice(0, -1);
  baseURL = cleaned.endsWith('/api') ? cleaned : `${cleaned}/api`;

  // In browser on same-origin localhost/preview when pointing to localhost, prefer relative '/api'
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (
      (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0') &&
      baseURL.includes(hostname)
    ) {
      baseURL = '/api';
    }
  }
}

export function clearAuthSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('mana_admin_token');
  localStorage.removeItem('vt_auth_token');
  localStorage.removeItem('token');
  localStorage.removeItem('vt_refresh_token');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('godrive_admin_token');
}

const api = axios.create({
  baseURL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// Request Interceptor: Attach bearer token, admin key, and handle FormData boundaries
api.interceptors.request.use(
  (config) => {
    if (typeof window !== 'undefined') {
      const token =
        localStorage.getItem('mana_admin_token') ||
        localStorage.getItem('vt_auth_token') ||
        localStorage.getItem('token') ||
        localStorage.getItem('godrive_admin_token');
      if (token && !config.headers.Authorization) {
        config.headers.Authorization = `Bearer ${token}`;
      }

      const adminKey =
        localStorage.getItem('vt_admin_key') ||
        localStorage.getItem('admin_key') ||
        localStorage.getItem('godrive_admin_key');
      if (adminKey && !config.headers['x-admin-key']) {
        config.headers['x-admin-key'] = adminKey;
      }
    }

    // Let browser set multipart/form-data Content-Type with boundary when sending FormData
    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
      if (typeof config.headers?.setContentType === 'function') {
        config.headers.setContentType(false);
      } else if (typeof config.headers?.delete === 'function') {
        config.headers.delete('Content-Type');
      } else {
        delete config.headers['Content-Type'];
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Global 401 handling, token refresh, and standardized error formatting
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

const isAuthEndpoint = (url = '') =>
  url.includes('/auth/login') ||
  url.includes('/auth/register') ||
  url.includes('/auth/refresh') ||
  url.includes('/admin/login') ||
  url.includes('/admin/set-password') ||
  url.includes('/drivers/login');

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint(originalRequest.url)) {
      const refreshToken =
        typeof window !== 'undefined'
          ? localStorage.getItem('vt_refresh_token') || localStorage.getItem('refreshToken')
          : null;

      if (refreshToken) {
        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          })
            .then((token) => {
              originalRequest.headers.Authorization = `Bearer ${token}`;
              return api(originalRequest);
            })
            .catch((err) => Promise.reject(err));
        }

        originalRequest._retry = true;
        isRefreshing = true;

        try {
          const res = await axios.post(
            `${baseURL}/auth/refresh`,
            { refreshToken },
            { withCredentials: true }
          );
          const newToken = res.data?.data?.token;
          if (newToken) {
            localStorage.setItem('token', newToken);
            localStorage.setItem('vt_auth_token', newToken);
            api.defaults.headers.common.Authorization = `Bearer ${newToken}`;
            processQueue(null, newToken);
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return api(originalRequest);
          }
        } catch (refreshErr) {
          processQueue(refreshErr, null);
        } finally {
          isRefreshing = false;
        }
      }

      // Global 401 fallback: clear expired/invalid session & notify UI to redirect to login
      clearAuthSession();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('auth:unauthorized', {
            detail: {
              message: error.response?.data?.message || 'Session expired. Please sign in again.',
              url: originalRequest?.url,
            },
          })
        );
      }
    }

    if (status === 403 && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('auth:forbidden', {
          detail: {
            message:
              error.response?.data?.message ||
              'Not allowed: you do not have permission to perform this action.',
            url: originalRequest?.url,
          },
        })
      );
    }

    const data = error.response?.data;
    const message =
      data?.message ||
      data?.error?.message ||
      error.message ||
      'An unexpected network error occurred';

    const enhancedError = new Error(message);
    enhancedError.response = error.response;
    enhancedError.statusCode = status;
    enhancedError.code = data?.code || data?.error?.code;
    enhancedError.field = data?.field || data?.error?.field;
    enhancedError.data = data;
    return Promise.reject(enhancedError);
  }
);

export default api;
