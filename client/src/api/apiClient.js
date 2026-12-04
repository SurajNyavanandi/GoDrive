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
  timeout: 45000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

const MAX_GET_RETRIES = 2;

function isTimeoutError(error) {
  return (
    error?.code === 'ECONNABORTED' ||
    error?.code === 'ETIMEDOUT' ||
    /timeout of \d+ms exceeded/i.test(error?.message || '')
  );
}

function isRetryableGetError(error) {
  const config = error?.config;
  if (!config || config.signal?.aborted) return false;
  if ((config.method || 'get').toLowerCase() !== 'get') return false;
  if (error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED') return false;

  const status = error?.response?.status;
  return isTimeoutError(error) || !error?.response || status === 502 || status === 503 || status === 504;
}

export function toFriendlyNetworkMessage(error, fallback = 'An unexpected network error occurred') {
  const data = error?.response?.data;
  if (data?.message) return data.message;
  if (data?.error?.message) return data.error.message;
  if (isTimeoutError(error)) {
    return 'Server is waking up and taking a bit longer than usual. Please wait a moment and try again.';
  }
  if (!error?.response && (error?.message === 'Network Error' || error?.code === 'ERR_NETWORK')) {
    return 'Unable to reach the server right now. Please check your connection or try again in a moment.';
  }
  return error?.message || fallback;
}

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

    if (isRetryableGetError(error)) {
      const retryCount = originalRequest._getRetryCount || 0;
      if (retryCount < MAX_GET_RETRIES) {
        originalRequest._getRetryCount = retryCount + 1;
        await new Promise((resolve) => setTimeout(resolve, 1000 * originalRequest._getRetryCount));
        if (!originalRequest.signal?.aborted) {
          return api(originalRequest);
        }
      }
    }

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
    const message = toFriendlyNetworkMessage(error);

    const enhancedError = new Error(message);
    enhancedError.response = error.response;
    enhancedError.statusCode = status;
    enhancedError.code = data?.code || data?.error?.code || error.code;
    enhancedError.field = data?.field || data?.error?.field;
    enhancedError.data = data;
    enhancedError.isTimeout = isTimeoutError(error);
    return Promise.reject(enhancedError);
  }
);

export default api;
