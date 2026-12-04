import api, { toFriendlyNetworkMessage } from './apiClient';
import logger from '../utils/logger';

function formatApiError(err, defaultMessage) {
  const data = err?.response?.data || err?.data;
  return {
    success: false,
    status: err?.statusCode || err?.response?.status || 500,
    code: data?.code || err?.code || 'REQUEST_FAILED',
    field: data?.field || err?.field,
    message: toFriendlyNetworkMessage(err, defaultMessage),
    ...(data?.driver ? { driver: data.driver } : {}),
  };
}

// ---------------------------------------------------------------------------
// PUBLIC DRIVERS
// ---------------------------------------------------------------------------
export async function fetchPublicDrivers(options = {}) {
  try {
    const res = await api.get('/drivers', options?.signal ? { signal: options.signal } : undefined);
    if (res.data?.success && Array.isArray(res.data.data)) {
      return res.data.data;
    }
    return [];
  } catch (err) {
    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') throw err;
    logger.warn('Failed to fetch public drivers from API:', err?.message);
    throw err;
  }
}

// ---------------------------------------------------------------------------
// DRIVER AUTHENTICATION & PORTAL
// ---------------------------------------------------------------------------
export async function loginDriverApi(phone, otp) {
  try {
    const res = await api.post('/drivers/login', { phone, otp });
    return res.data;
  } catch (err) {
    logger.error('Driver login error:', err?.message);
    return formatApiError(err, 'Driver login failed. Please check your credentials.');
  }
}

export async function registerDriverApi(data) {
  try {
    const res = await api.post('/drivers/register', data);
    return res.data;
  } catch (err) {
    logger.error('Driver registration error:', err?.message);
    return formatApiError(err, 'Driver registration failed. Please try again.');
  }
}

export async function updateDriverProfileApi(driverId, profileData) {
  try {
    const res = await api.put(`/drivers/${driverId}/profile`, profileData);
    return res.data;
  } catch (err) {
    logger.error('Update driver profile error:', err?.message);
    return formatApiError(err, 'Profile update failed.');
  }
}

export const updateDriverSelfProfileApi = updateDriverProfileApi;

export async function updateDriverStatusApi(driverId, status) {
  try {
    const res = await api.patch(`/drivers/${driverId}/status`, { status });
    return res.data;
  } catch (err) {
    logger.error('Update driver status error:', err?.message);
    return formatApiError(err, 'Status update failed.');
  }
}

export async function subscribeDriverApi(driverId, plan, paymentDetails = {}) {
  try {
    const res = await api.post(`/drivers/${driverId}/subscribe`, { plan, paymentDetails });
    return res.data;
  } catch (err) {
    logger.error('Driver subscription error:', err?.message);
    return formatApiError(err, 'Subscription update failed.');
  }
}

export const subscribeDriverPlanApi = subscribeDriverApi;

export async function uploadDriverDocsApi(formData) {
  try {
    const res = await api.post('/drivers/upload-docs', formData, {
      timeout: 30000,
    });
    return res.data;
  } catch (err) {
    logger.error('Driver docs upload error:', err?.message);
    return formatApiError(err, 'Document upload failed.');
  }
}

// ---------------------------------------------------------------------------
// BOOKINGS
// ---------------------------------------------------------------------------
export async function createBookingApi(bookingData) {
  try {
    const res = await api.post('/bookings', bookingData);
    return res.data;
  } catch (err) {
    logger.error('Booking error:', err?.message);
    return formatApiError(err, 'Booking submission failed.');
  }
}

export async function fetchDriverBookingsApi(driverId) {
  try {
    const res = await api.get(`/bookings?driverId=${encodeURIComponent(driverId)}`);
    if (res.data?.success && Array.isArray(res.data.data)) {
      return res.data.data;
    }
    return [];
  } catch (err) {
    logger.warn('Could not fetch driver bookings:', err?.message);
    throw err;
  }
}

// ---------------------------------------------------------------------------
// PAYMENTS
// ---------------------------------------------------------------------------
export async function createPaymentOrderApi(orderPayload) {
  try {
    const res = await api.post('/payment/order', orderPayload);
    return res.data;
  } catch (err) {
    logger.warn('Create payment order error:', err?.message);
    return formatApiError(err, 'Failed to create payment order.');
  }
}

export async function verifyPaymentApi(paymentPayload) {
  try {
    const res = await api.post('/payment/verify', paymentPayload);
    return res.data;
  } catch (err) {
    logger.warn('Verify payment error:', err?.message);
    return formatApiError(err, 'Payment verification failed.');
  }
}

// ---------------------------------------------------------------------------
// ADMIN APIS
// ---------------------------------------------------------------------------
export async function fetchAdminDriversApi() {
  try {
    const res = await api.get('/admin/drivers');
    if (res.data?.success && Array.isArray(res.data.data)) {
      return res.data;
    }
    return { success: false, data: [] };
  } catch (err) {
    logger.warn('Failed to fetch admin drivers:', err?.message);
    return { success: false, data: [], message: err?.message };
  }
}

export async function createDriverApi(driverData) {
  try {
    const res = await api.post('/admin/drivers', driverData);
    return res.data;
  } catch (err) {
    logger.error('Create driver error:', err?.message);
    return formatApiError(err, 'Driver creation failed.');
  }
}

export async function updateDriverApi(driverId, driverData) {
  try {
    const res = await api.put(`/admin/drivers/${driverId}`, driverData);
    return res.data;
  } catch (err) {
    logger.error('Update driver error:', err?.message);
    return formatApiError(err, 'Driver update failed.');
  }
}

export async function deleteDriverApi(driverId) {
  try {
    const res = await api.delete(`/admin/drivers/${driverId}`);
    return res.data;
  } catch (err) {
    logger.error('Delete driver error:', err?.message);
    return formatApiError(err, 'Driver deletion failed.');
  }
}

export async function extendSubscriptionApi(driverId, days = 30) {
  try {
    const res = await api.put(`/admin/drivers/${driverId}/subscription`, { days });
    return res.data;
  } catch (err) {
    logger.error('Extend subscription error:', err?.message);
    return formatApiError(err, 'Subscription extension failed.');
  }
}

export async function approveDriverApi(id) {
  try {
    const res = await api.put(`/admin/drivers/${id}/approve`);
    return res.data;
  } catch (err) {
    logger.error('Approve driver error:', err?.message);
    return formatApiError(err, 'Driver approval failed.');
  }
}

export async function rejectDriverApi(id, reason) {
  try {
    const res = await api.put(`/admin/drivers/${id}/reject`, { reason });
    return res.data;
  } catch (err) {
    logger.error('Reject driver error:', err?.message);
    return formatApiError(err, 'Driver rejection failed.');
  }
}

export async function blockDriverApi(id, reason) {
  try {
    const res = await api.put(`/admin/drivers/${id}/block`, { reason });
    return res.data;
  } catch (err) {
    logger.error('Block driver error:', err?.message);
    return formatApiError(err, 'Driver blocking failed.');
  }
}

export async function unblockDriverApi(id) {
  try {
    const res = await api.put(`/admin/drivers/${id}/unblock`);
    return res.data;
  } catch (err) {
    logger.error('Unblock driver error:', err?.message);
    return formatApiError(err, 'Driver unblocking failed.');
  }
}

export async function restoreDriverApi(driverSnapshot) {
  try {
    const res = await api.post('/admin/drivers/restore', { driver: driverSnapshot });
    return res.data;
  } catch (err) {
    logger.error('Restore driver error:', err?.message);
    return formatApiError(err, 'Driver restoration failed.');
  }
}

export async function fetchAdminHistoryApi() {
  try {
    const res = await api.get('/admin/history');
    if (res.data?.success && Array.isArray(res.data.data)) return res.data.data;
    return [];
  } catch (err) {
    logger.warn('Failed to fetch admin history:', err?.message);
    return [];
  }
}

export async function fetchPricingSettingsApi(options = {}) {
  try {
    const res = await api.get('/pricing', options?.signal ? { signal: options.signal } : undefined);
    if (res.data?.success && res.data.data) return res.data.data;
    if (res.data?.data) return res.data.data;
    return null;
  } catch (err) {
    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') throw err;
    logger.warn('Failed to fetch pricing settings:', err?.message);
    throw err;
  }
}

export async function updatePricingSettingsApi(settingsData) {
  try {
    const res = await api.put('/admin/pricing', settingsData);
    return res.data;
  } catch (err) {
    logger.error('Update pricing settings error:', err?.message);
    return formatApiError(err, 'Pricing update failed.');
  }
}

export async function fetchReviewsApi(driverId, options = {}) {
  try {
    const path = driverId ? `/drivers/reviews?driverId=${encodeURIComponent(driverId)}` : '/drivers/reviews';
    const res = await api.get(path, options?.signal ? { signal: options.signal } : undefined);
    if (res.data?.success && Array.isArray(res.data.data)) return res.data.data;
    return [];
  } catch (err) {
    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') throw err;
    logger.warn('Failed to fetch reviews:', err?.message);
    throw err;
  }
}

export async function submitReviewApi(reviewData) {
  try {
    const res = await api.post('/drivers/reviews', reviewData);
    return res.data;
  } catch (err) {
    logger.error('Submit review error:', err?.message);
    return formatApiError(err, 'Review submission failed.');
  }
}

export async function fetchAdminBookingsApi() {
  try {
    const res = await api.get('/admin/bookings');
    if (res.data?.success && Array.isArray(res.data.data)) return res.data;
    return { success: false, data: [] };
  } catch (err) {
    logger.warn('Failed to fetch admin bookings:', err?.message);
    return { success: false, data: [] };
  }
}

export async function fetchAdminStatsApi() {
  try {
    const res = await api.get('/admin/stats');
    if (res.data?.success && res.data.data) return res.data.data;
    return null;
  } catch (err) {
    logger.warn('Failed to fetch admin stats:', err?.message);
    return null;
  }
}

// ---------------------------------------------------------------------------
// ADMIN AUTHENTICATION
// ---------------------------------------------------------------------------
export async function adminLoginApi({ email, password }) {
  try {
    const res = await api.post('/admin/login', { email, password });
    return res.data;
  } catch (err) {
    logger.error('Admin login error:', err?.message);
    return formatApiError(err, 'Admin login failed.');
  }
}

export async function verifyAdminOtpApi({ email, otp }) {
  try {
    const res = await api.post('/admin/verify-otp', { email, otp });
    return res.data;
  } catch (err) {
    logger.error('Admin OTP verification error:', err?.message);
    return formatApiError(err, 'OTP verification failed.');
  }
}

export async function resendAdminOtpApi(email) {
  try {
    const res = await api.post('/admin/resend-otp', { email });
    return res.data;
  } catch (err) {
    logger.error('Admin OTP resend error:', err?.message);
    return formatApiError(err, 'Failed to resend OTP.');
  }
}

export async function requestAdminPasswordSetupApi(email) {
  try {
    const res = await api.post('/admin/request-password-setup', { email });
    return res.data;
  } catch (err) {
    logger.error('Admin password setup request error:', err?.message);
    return formatApiError(err, 'Password setup request failed.');
  }
}

export async function setAdminPasswordApi({ email, token, password }) {
  try {
    const res = await api.post('/admin/set-password', { email, token, password });
    return res.data;
  } catch (err) {
    logger.error('Admin set password error:', err?.message);
    return formatApiError(err, 'Configuring password failed.');
  }
}

export async function logoutApi() {
  try {
    const res = await api.post('/auth/logout');
    return res.data;
  } catch (err) {
    logger.warn('Logout request warning:', err?.message);
    return { success: false };
  }
}
