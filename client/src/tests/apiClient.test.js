import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import api, { clearAuthSession } from '../api/apiClient';

describe('Central Axios API Client', () => {
  let originalAdapter;

  beforeEach(() => {
    localStorage.clear();
    originalAdapter = api.defaults.adapter;
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('configures withCredentials=true and attaches Bearer token from localStorage', async () => {
    localStorage.setItem('vt_auth_token', 'jwt-test-token-123');

    let capturedConfig = null;
    api.defaults.adapter = async (config) => {
      capturedConfig = config;
      return {
        data: { success: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    expect(api.defaults.withCredentials).toBe(true);
    await api.get('/auth/me');
    expect(capturedConfig.headers.Authorization).toBe('Bearer jwt-test-token-123');
  });

  it('clears JSON Content-Type header when sending FormData', async () => {
    const formData = new FormData();
    formData.append('driverId', 'DRV-001');

    let capturedConfig = null;
    api.defaults.adapter = async (config) => {
      capturedConfig = config;
      return {
        data: { success: true },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    await api.post('/drivers/upload-docs', formData);
    expect(capturedConfig.headers['Content-Type']).toBeFalsy();
  });

  it('handles 401 globally by clearing storage and dispatching auth:unauthorized', async () => {
    localStorage.setItem('token', 'stale-token');
    localStorage.setItem('vt_auth_token', 'stale-token');
    localStorage.setItem('mana_admin_token', 'stale-admin-token');

    const unauthorizedListener = vi.fn();
    window.addEventListener('auth:unauthorized', unauthorizedListener);

    api.defaults.adapter = async (config) => {
      const error = new Error('Request failed with status code 401');
      error.config = config;
      error.response = {
        status: 401,
        data: {
          success: false,
          code: 'UNAUTHORIZED',
          message: 'Session expired. Please sign in again.',
        },
      };
      return Promise.reject(error);
    };

    await expect(api.get('/admin/drivers')).rejects.toMatchObject({
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Session expired. Please sign in again.',
    });

    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('vt_auth_token')).toBeNull();
    expect(localStorage.getItem('mana_admin_token')).toBeNull();
    expect(unauthorizedListener).toHaveBeenCalledTimes(1);

    window.removeEventListener('auth:unauthorized', unauthorizedListener);
  });

  it('dispatches auth:forbidden on 403 responses without clearing session', async () => {
    localStorage.setItem('vt_auth_token', 'valid-driver-token');
    const forbiddenListener = vi.fn();
    window.addEventListener('auth:forbidden', forbiddenListener);

    api.defaults.adapter = async (config) => {
      const error = new Error('Request failed with status code 403');
      error.config = config;
      error.response = {
        status: 403,
        data: {
          success: false,
          code: 'FORBIDDEN',
          message: 'Admin role required',
        },
      };
      return Promise.reject(error);
    };

    await expect(api.get('/admin/drivers')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    expect(localStorage.getItem('vt_auth_token')).toBe('valid-driver-token');
    expect(forbiddenListener).toHaveBeenCalledTimes(1);

    window.removeEventListener('auth:forbidden', forbiddenListener);
  });

  it('clearAuthSession removes all known auth tokens', () => {
    localStorage.setItem('mana_admin_token', 'a');
    localStorage.setItem('vt_auth_token', 'b');
    localStorage.setItem('token', 'c');
    localStorage.setItem('vt_refresh_token', 'd');
    localStorage.setItem('refreshToken', 'e');
    localStorage.setItem('godrive_admin_token', 'f');

    clearAuthSession();

    expect(localStorage.getItem('mana_admin_token')).toBeNull();
    expect(localStorage.getItem('vt_auth_token')).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('vt_refresh_token')).toBeNull();
    expect(localStorage.getItem('refreshToken')).toBeNull();
    expect(localStorage.getItem('godrive_admin_token')).toBeNull();
  });

  it('uses a 45000ms timeout and retries transient GET timeouts before succeeding', async () => {
    expect(api.defaults.timeout).toBe(45000);

    let attempts = 0;
    api.defaults.adapter = async (config) => {
      attempts += 1;
      if (attempts === 1) {
        const err = new Error('timeout of 45000ms exceeded');
        err.code = 'ECONNABORTED';
        err.config = config;
        return Promise.reject(err);
      }
      return {
        data: { success: true, data: [] },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };

    const res = await api.get('/drivers');
    expect(attempts).toBe(2);
    expect(res.data.success).toBe(true);
  });

  it('maps raw timeout errors to a friendly message without exposing ms details', async () => {
    api.defaults.adapter = async (config) => {
      const err = new Error('timeout of 45000ms exceeded');
      err.code = 'ECONNABORTED';
      err.config = config;
      return Promise.reject(err);
    };

    await expect(api.post('/bookings', {})).rejects.toMatchObject({
      isTimeout: true,
      message: 'Server is waking up and taking a bit longer than usual. Please wait a moment and try again.',
    });
  });
});
