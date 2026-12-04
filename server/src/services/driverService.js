const Driver = require('../models/Driver');
const { recordAdminAction } = require('./adminService');
const { getPricingSettings } = require('./pricingService');
const {
  normalizeMobile,
  formatAadhaar,
  normalizeLicense,
  computeRemainingDays,
} = require('../utils/formatters');
const { DEFAULT_PRICING, PAGINATION } = require('../config/constants');
const { AppError } = require('../utils/errorHandler');
const { memoryStore, isDbConnected } = require('./memoryStore');
const { generateNumericOtp } = require('../utils/securityHelpers');
const { deleteFileById, deleteFilesFromRecord } = require('./gridfsService');

const MEDIA_FIELDS = ['aadhaarPhoto', 'licensePhoto', 'photo'];

async function cleanupReplacedMedia(existing, cleanUpdate) {
  if (!existing || !cleanUpdate) return;
  await Promise.all(
    MEDIA_FIELDS.map((field) => {
      if (cleanUpdate[field] !== undefined && existing[field] && cleanUpdate[field] !== existing[field]) {
        return deleteFileById(existing[field]);
      }
      return Promise.resolve(false);
    })
  );
}

function getStandardPriceForDriverType(driverType, pricing) {
  const p = pricing || DEFAULT_PRICING;
  if (driverType === 'permanent') return Number(p.permanentSubscriptionPrice) || 99;
  if (driverType === 'combined') return Number(p.combinationSubscriptionPrice) || 149;
  return Number(p.freelanceSubscriptionPrice) || 49;
}

function enrichDriverSubscriptionInfo(driver, pricing = null, { includeReviewOtp = true } = {}) {
  if (!driver) return null;
  const currentPricing = pricing || DEFAULT_PRICING;
  const remainingDays = computeRemainingDays(driver.subscriptionExpiry);
  let subscriptionStatusText;

  if (!driver.isApproved) {
    subscriptionStatusText =
      driver.listingStatus === 'Rejected'
        ? 'Application Rejected'
        : 'Pending Admin Verification';
  } else if (remainingDays > 0) {
    subscriptionStatusText = `+${remainingDays} days left`;
  } else {
    subscriptionStatusText = `${remainingDays} days expired`;
  }

  const constantOtp =
    driver.reviewOtp ||
    (driver.id
      ? String(
          (Math.abs(driver.id.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0)) * 17) %
            9000 +
            1000
        )
      : undefined);

  const standardFee = getStandardPriceForDriverType(driver.driverType, currentPricing);
  const lockedSubscriptionFee =
    driver.lockedSubscriptionFee !== undefined && driver.lockedSubscriptionFee !== null
      ? Number(driver.lockedSubscriptionFee)
      : standardFee;

  const enriched = {
    ...driver,
    remainingDays,
    subscriptionStatusText,
    lockedSubscriptionFee,
    standardFee,
  };
  if (includeReviewOtp && constantOtp) {
    enriched.reviewOtp = constantOtp;
  } else {
    delete enriched.reviewOtp;
  }
  return enriched;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getPublicDriversPaged(
  page = PAGINATION.DEFAULT_PAGE,
  limit = PAGINATION.DEFAULT_LIMIT,
  filters = {}
) {
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(PAGINATION.MAX_LIMIT, Math.max(1, parseInt(limit, 10) || PAGINATION.DEFAULT_LIMIT));
  const driverType = String(filters.driverType || '').trim().toLowerCase();
  const location = String(filters.location || '').trim();
  const status = String(filters.status || '').trim();
  const search = String(filters.search || '').trim();

  if (!isDbConnected()) {
    const filtered = memoryStore.drivers
      .filter((d) => {
        if (d.isApproved !== true) return false;
        if (status && status.toLowerCase() !== 'all') {
          if ((d.status || '') !== status) return false;
        } else if (d.status !== 'Available') {
          return false;
        }
        if (driverType && driverType !== 'all' && (d.driverType || 'freelance') !== driverType) {
          return false;
        }
        if (location && location.toLowerCase() !== 'all') {
          if (!(d.location || '').toLowerCase().includes(location.toLowerCase())) return false;
        }
        if (search) {
          const q = search.toLowerCase();
          const matchName = (d.name || '').toLowerCase().includes(q);
          const matchLoc = (d.location || '').toLowerCase().includes(q);
          const matchLang = (d.languages || '').toLowerCase().includes(q);
          if (!matchName && !matchLoc && !matchLang) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if ((b.rating || 0) !== (a.rating || 0)) return (b.rating || 0) - (a.rating || 0);
        if ((b.trips || 0) !== (a.trips || 0)) return (b.trips || 0) - (a.trips || 0);
        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      });
    const total = filtered.length;
    const totalPages = Math.ceil(total / safeLimit) || 1;
    const start = (safePage - 1) * safeLimit;
    const pricing = await getPricingSettings();
    const data = filtered.slice(start, start + safeLimit).map((d) => {
      const { reviewOtp: _otp, aadhaarNo: _aadhaar, ...safeDriver } = d;
      return enrichDriverSubscriptionInfo(safeDriver, pricing, { includeReviewOtp: false });
    });
    return {
      data,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages,
      hasMore: safePage < totalPages,
    };
  }

  const query = { isApproved: true };
  if (status && status.toLowerCase() !== 'all') {
    query.status = status;
  } else {
    query.status = 'Available';
  }
  if (driverType && driverType !== 'all') {
    query.driverType = driverType;
  }
  if (location && location.toLowerCase() !== 'all') {
    query.location = { $regex: escapeRegex(location), $options: 'i' };
  }
  if (search) {
    const regex = { $regex: escapeRegex(search), $options: 'i' };
    query.$or = [{ name: regex }, { location: regex }, { languages: regex }];
  }

  const total = await Driver.countDocuments(query);
  const totalPages = Math.ceil(total / safeLimit) || 1;
  const rawDrivers = await Driver.find(query)
    .select('-reviewOtp -aadhaarNo')
    .sort({ rating: -1, trips: -1, createdAt: -1 })
    .skip((safePage - 1) * safeLimit)
    .limit(safeLimit)
    .lean();

  const pricing = await getPricingSettings();
  const data = rawDrivers.map((d) => enrichDriverSubscriptionInfo(d, pricing, { includeReviewOtp: false }));

  return {
    data,
    total,
    page: safePage,
    limit: safeLimit,
    totalPages,
    hasMore: safePage < totalPages,
  };
}

async function getAllDriversForAdminPaged(page = PAGINATION.DEFAULT_PAGE, limit = PAGINATION.DEFAULT_LIMIT) {
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(PAGINATION.MAX_LIMIT, Math.max(1, parseInt(limit, 10) || PAGINATION.DEFAULT_LIMIT));

  if (!isDbConnected()) {
    const sorted = [...memoryStore.drivers].sort(
      (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );
    const total = sorted.length;
    const totalPages = Math.ceil(total / safeLimit) || 1;
    const start = (safePage - 1) * safeLimit;
    const pricing = await getPricingSettings();
    const data = sorted.slice(start, start + safeLimit).map((d) => enrichDriverSubscriptionInfo(d, pricing));
    return {
      data,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages,
      hasMore: safePage < totalPages,
    };
  }

  const total = await Driver.countDocuments({});
  const totalPages = Math.ceil(total / safeLimit) || 1;
  const rawDrivers = await Driver.find({})
    .sort({ createdAt: -1 })
    .skip((safePage - 1) * safeLimit)
    .limit(safeLimit)
    .lean();

  const pricing = await getPricingSettings();
  const data = rawDrivers.map((d) => enrichDriverSubscriptionInfo(d, pricing));

  return {
    data,
    total,
    page: safePage,
    limit: safeLimit,
    totalPages,
    hasMore: safePage < totalPages,
  };
}

async function getDriverByPhone(phone) {
  if (!phone) return null;
  const normalized = normalizeMobile(phone);
  const rawDigits = phone.replace(/\D/g, '').slice(-10);

  if (!isDbConnected()) {
    const driver = memoryStore.drivers.find(
      (d) => d.phone === normalized || d.rawPhone === rawDigits || d.phone === rawDigits
    );
    if (!driver) return null;
    const pricing = await getPricingSettings();
    return enrichDriverSubscriptionInfo({ ...driver }, pricing);
  }

  const driver = await Driver.findOne({
    $or: [{ phone: normalized }, { rawPhone: rawDigits }, { phone: rawDigits }],
  }).lean();

  if (!driver) return null;
  const pricing = await getPricingSettings();
  return enrichDriverSubscriptionInfo(driver, pricing);
}

async function getDriverById(id) {
  if (!id) return null;

  if (!isDbConnected()) {
    const driver = memoryStore.drivers.find((d) => d.id === id);
    if (!driver) return null;
    const pricing = await getPricingSettings();
    return enrichDriverSubscriptionInfo({ ...driver }, pricing);
  }

  const driver = await Driver.findOne({ id }).lean();
  if (!driver) return null;
  const pricing = await getPricingSettings();
  return enrichDriverSubscriptionInfo(driver, pricing);
}

async function registerNewDriver(driverData) {
  const normalizedPhone = normalizeMobile(driverData.phone);
  const cleanLicense = normalizeLicense(driverData.licenseNo);
  const formattedAadhaar = formatAadhaar(driverData.aadhaarNo);

  const checkExisting = (existing) => {
    if (!existing) return;
    if (existing.phone === normalizedPhone) {
      const err = new AppError('A driver with this mobile number already exists.', 409, 'DUPLICATE_PHONE');
      err.field = 'phone';
      throw err;
    }
    if (cleanLicense && existing.licenseNo === cleanLicense) {
      const err = new AppError('A driver with this Driving License already exists.', 409, 'DUPLICATE_LICENSE');
      err.field = 'licenseNo';
      throw err;
    }
    if (formattedAadhaar && existing.aadhaarNo === formattedAadhaar) {
      const err = new AppError('A driver with this Aadhaar number already exists.', 409, 'DUPLICATE_AADHAAR');
      err.field = 'aadhaarNo';
      throw err;
    }
  };

  if (!isDbConnected()) {
    const existing = memoryStore.drivers.find(
      (d) =>
        d.phone === normalizedPhone ||
        (cleanLicense && d.licenseNo === cleanLicense) ||
        (formattedAadhaar && d.aadhaarNo === formattedAadhaar)
    );
    checkExisting(existing);

    const payload = {
      id: `drv-${Date.now()}`,
      isApproved: false,
      status: 'Available',
      listingStatus: 'Pending Verification',
      subscriptionPlan: 'free_trial',
      remainingDays: 90,
      subscriptionExpiry: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      reviewOtp: generateNumericOtp(4),
      rating: 5.0,
      trips: 0,
      createdAt: new Date(),
      ...driverData,
      phone: normalizedPhone,
      rawPhone: driverData.phone.replace(/\D/g, '').slice(-10),
      licenseNo: cleanLicense,
      aadhaarNo: formattedAadhaar,
    };
    memoryStore.drivers.unshift(payload);
    const pricing = await getPricingSettings();
    return enrichDriverSubscriptionInfo(payload, pricing);
  }

  const existing = await Driver.findOne({
    $or: [
      { phone: normalizedPhone },
      { licenseNo: cleanLicense },
      { aadhaarNo: formattedAadhaar },
    ],
  }).lean();

  checkExisting(existing);

  const payload = {
    id: `drv-${Date.now()}`,
    isApproved: false,
    status: 'Available',
    listingStatus: 'Pending Verification',
    subscriptionPlan: 'free_trial',
    remainingDays: 90,
    subscriptionExpiry: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    reviewOtp: generateNumericOtp(4),
    ...driverData,
    phone: normalizedPhone,
    rawPhone: driverData.phone.replace(/\D/g, '').slice(-10),
    licenseNo: cleanLicense,
    aadhaarNo: formattedAadhaar,
  };

  const doc = await Driver.create(payload);
  const pricing = await getPricingSettings();
  return enrichDriverSubscriptionInfo(doc.toObject ? doc.toObject() : doc, pricing);
}

async function createDriverByAdmin(driverData) {
  return registerNewDriver({
    ...driverData,
    isApproved: true,
    listingStatus: 'Verified Driver',
  });
}

async function updateDriverByAdmin(driverId, updateData) {
  const cleanUpdate = { ...updateData };
  if (cleanUpdate.phone) cleanUpdate.phone = normalizeMobile(cleanUpdate.phone);
  if (cleanUpdate.licenseNo) cleanUpdate.licenseNo = normalizeLicense(cleanUpdate.licenseNo);
  if (cleanUpdate.aadhaarNo) cleanUpdate.aadhaarNo = formatAadhaar(cleanUpdate.aadhaarNo);

  if (!isDbConnected()) {
    const idx = memoryStore.drivers.findIndex((d) => d.id === driverId);
    if (idx === -1) return null;
    const existing = { ...memoryStore.drivers[idx] };
    const updated = { ...existing, ...cleanUpdate, updatedAt: new Date() };
    memoryStore.drivers[idx] = updated;
    await recordAdminAction('UPDATE_DRIVER', 'DRIVER', driverId, updated.name, { updatedFields: Object.keys(cleanUpdate) }, existing);
    const pricing = await getPricingSettings();
    return enrichDriverSubscriptionInfo(updated, pricing);
  }

  const existing = await Driver.findOne({ id: driverId }).lean();
  if (!existing) return null;

  const updated = await Driver.findOneAndUpdate(
    { id: driverId },
    { $set: cleanUpdate },
    { returnDocument: 'after', runValidators: true }
  ).lean();

  if (updated) {
    await cleanupReplacedMedia(existing, cleanUpdate);
    await recordAdminAction('UPDATE_DRIVER', 'DRIVER', driverId, updated.name, { updatedFields: Object.keys(cleanUpdate) }, existing);
  }

  const pricing = await getPricingSettings();
  return enrichDriverSubscriptionInfo(updated, pricing);
}

async function deleteDriverByAdmin(driverId) {
  if (!isDbConnected()) {
    const idx = memoryStore.drivers.findIndex((d) => d.id === driverId);
    if (idx === -1) return null;
    const existing = { ...memoryStore.drivers[idx] };
    memoryStore.drivers.splice(idx, 1);
    await recordAdminAction('DELETE_DRIVER', 'DRIVER', driverId, existing.name, { deletedDriver: existing }, existing);
    return true;
  }

  const existing = await Driver.findOne({ id: driverId }).lean();
  if (!existing) return null;

  const deleted = await Driver.findOneAndDelete({ id: driverId }).lean();
  if (deleted) {
    await deleteFilesFromRecord(existing);
    await recordAdminAction('DELETE_DRIVER', 'DRIVER', driverId, existing.name, { deletedDriver: existing }, existing);
    return true;
  }
  return false;
}

async function extendSubscription(driverId, days = 30) {
  if (!isDbConnected()) {
    const idx = memoryStore.drivers.findIndex((d) => d.id === driverId);
    if (idx === -1) return null;
    const existing = { ...memoryStore.drivers[idx] };
    const now = Date.now();
    const currentExpiry = existing.subscriptionExpiry ? new Date(existing.subscriptionExpiry).getTime() : now;
    const baseTime = currentExpiry > now ? currentExpiry : now;
    const newExpiry = new Date(baseTime + days * 24 * 60 * 60 * 1000);
    const updated = {
      ...existing,
      subscriptionExpiry: newExpiry,
      subscriptionPlan: 'featured',
      isApproved: true,
      listingStatus: 'Verified Driver',
    };
    memoryStore.drivers[idx] = updated;
    await recordAdminAction('EXTEND_SUBSCRIPTION', 'DRIVER', driverId, updated.name, { bonusDays: days, newExpiry }, existing);
    const pricing = await getPricingSettings();
    return enrichDriverSubscriptionInfo(updated, pricing);
  }

  const existing = await Driver.findOne({ id: driverId }).lean();
  if (!existing) return null;

  const now = Date.now();
  const currentExpiry = existing.subscriptionExpiry ? new Date(existing.subscriptionExpiry).getTime() : now;
  const baseTime = currentExpiry > now ? currentExpiry : now;
  const newExpiry = new Date(baseTime + days * 24 * 60 * 60 * 1000);

  const updated = await Driver.findOneAndUpdate(
    { id: driverId },
    { $set: { subscriptionExpiry: newExpiry, subscriptionPlan: 'featured', isApproved: true, listingStatus: 'Verified Driver' } },
    { returnDocument: 'after' }
  ).lean();

  if (updated) {
    await recordAdminAction('EXTEND_SUBSCRIPTION', 'DRIVER', driverId, updated.name, { bonusDays: days, newExpiry }, existing);
  }

  const pricing = await getPricingSettings();
  return enrichDriverSubscriptionInfo(updated, pricing);
}

async function approveDriver(driverId) {
  if (!isDbConnected()) {
    const idx = memoryStore.drivers.findIndex((d) => d.id === driverId);
    if (idx === -1) return null;
    const existing = { ...memoryStore.drivers[idx] };
    const expiry = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    const updated = {
      ...existing,
      isApproved: true,
      listingStatus: 'Verified Driver',
      subscriptionPlan: 'free_trial',
      subscriptionExpiry: expiry,
    };
    memoryStore.drivers[idx] = updated;
    await recordAdminAction('APPROVE_DRIVER', 'DRIVER', driverId, updated.name, { approvedAt: new Date() }, existing);
    const pricing = await getPricingSettings();
    return enrichDriverSubscriptionInfo(updated, pricing);
  }

  const existing = await Driver.findOne({ id: driverId }).lean();
  if (!existing) return null;

  const expiry = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  const updated = await Driver.findOneAndUpdate(
    { id: driverId },
    { $set: { isApproved: true, listingStatus: 'Verified Driver', subscriptionPlan: 'free_trial', subscriptionExpiry: expiry } },
    { returnDocument: 'after' }
  ).lean();

  if (updated) {
    await recordAdminAction('APPROVE_DRIVER', 'DRIVER', driverId, updated.name, { approvedAt: new Date() }, existing);
  }

  const pricing = await getPricingSettings();
  return enrichDriverSubscriptionInfo(updated, pricing);
}

async function rejectDriver(driverId, reason = '') {
  if (!isDbConnected()) {
    const idx = memoryStore.drivers.findIndex((d) => d.id === driverId);
    if (idx === -1) return null;
    const existing = { ...memoryStore.drivers[idx] };
    const updated = {
      ...existing,
      isApproved: false,
      listingStatus: 'Rejected',
      rejectionReason: reason || 'Application details could not be verified',
    };
    memoryStore.drivers[idx] = updated;
    await recordAdminAction('REJECT_DRIVER', 'DRIVER', driverId, existing.name, { reason }, existing);
    return updated;
  }

  const existing = await Driver.findOne({ id: driverId }).lean();
  if (!existing) return null;

  const updated = await Driver.findOneAndUpdate(
    { id: driverId },
    { $set: { isApproved: false, listingStatus: 'Rejected', rejectionReason: reason || 'Application details could not be verified' } },
    { returnDocument: 'after' }
  ).lean();

  if (updated) {
    await recordAdminAction('REJECT_DRIVER', 'DRIVER', driverId, existing.name, { reason }, existing);
  }
  return updated;
}

async function blockDriver(driverId, reason = '') {
  if (!isDbConnected()) {
    const idx = memoryStore.drivers.findIndex((d) => d.id === driverId);
    if (idx === -1) return null;
    const existing = { ...memoryStore.drivers[idx] };
    const updated = {
      ...existing,
      isApproved: false,
      status: 'Blocked',
      listingStatus: 'Blocked',
      blockReason: reason || 'Violation of terms of service',
    };
    memoryStore.drivers[idx] = updated;
    await recordAdminAction('BLOCK_DRIVER', 'DRIVER', driverId, existing.name, { reason }, existing);
    return updated;
  }

  const existing = await Driver.findOne({ id: driverId }).lean();
  if (!existing) return null;

  const updated = await Driver.findOneAndUpdate(
    { id: driverId },
    { $set: { isApproved: false, status: 'Blocked', listingStatus: 'Blocked', blockReason: reason || 'Violation of terms of service' } },
    { returnDocument: 'after' }
  ).lean();

  if (updated) {
    await recordAdminAction('BLOCK_DRIVER', 'DRIVER', driverId, existing.name, { reason }, existing);
  }
  return updated;
}

async function unblockDriver(driverId) {
  if (!isDbConnected()) {
    const idx = memoryStore.drivers.findIndex((d) => d.id === driverId);
    if (idx === -1) return null;
    const existing = { ...memoryStore.drivers[idx] };
    const updated = {
      ...existing,
      isApproved: true,
      status: 'Available',
      listingStatus: 'Verified Driver',
      blockReason: null,
    };
    memoryStore.drivers[idx] = updated;
    await recordAdminAction('UNBLOCK_DRIVER', 'DRIVER', driverId, updated.name, {}, existing);
    const pricing = await getPricingSettings();
    return enrichDriverSubscriptionInfo(updated, pricing);
  }

  const existing = await Driver.findOne({ id: driverId }).lean();
  if (!existing) return null;

  const updated = await Driver.findOneAndUpdate(
    { id: driverId },
    { $set: { isApproved: true, status: 'Available', listingStatus: 'Verified Driver', blockReason: null } },
    { returnDocument: 'after' }
  ).lean();

  if (updated) {
    await recordAdminAction('UNBLOCK_DRIVER', 'DRIVER', driverId, updated.name, {}, existing);
  }

  const pricing = await getPricingSettings();
  return enrichDriverSubscriptionInfo(updated, pricing);
}

async function restoreDriver(driverSnapshot) {
  if (!driverSnapshot || !driverSnapshot.id) return null;

  if (!isDbConnected()) {
    const idx = memoryStore.drivers.findIndex((d) => d.id === driverSnapshot.id);
    const doc = { ...driverSnapshot, isApproved: true, listingStatus: 'Verified Driver' };
    if (idx >= 0) {
      memoryStore.drivers[idx] = doc;
    } else {
      memoryStore.drivers.unshift(doc);
    }
    await recordAdminAction('RESTORE_DRIVER', 'DRIVER', doc.id, doc.name, { restoredSnapshot: driverSnapshot });
    const pricing = await getPricingSettings();
    return enrichDriverSubscriptionInfo(doc, pricing);
  }

  const doc = await Driver.findOneAndUpdate(
    { id: driverSnapshot.id },
    { $set: { ...driverSnapshot, isApproved: true, listingStatus: 'Verified Driver' } },
    { returnDocument: 'after', upsert: true }
  ).lean();

  if (doc) {
    await recordAdminAction('RESTORE_DRIVER', 'DRIVER', doc.id, doc.name, { restoredSnapshot: driverSnapshot });
  }

  const pricing = await getPricingSettings();
  return enrichDriverSubscriptionInfo(doc, pricing);
}

async function updateDriverStatus(driverId, status) {
  if (!isDbConnected()) {
    const idx = memoryStore.drivers.findIndex((d) => d.id === driverId);
    if (idx === -1) return null;
    memoryStore.drivers[idx] = { ...memoryStore.drivers[idx], status };
    const pricing = await getPricingSettings();
    return enrichDriverSubscriptionInfo(memoryStore.drivers[idx], pricing);
  }

  const updated = await Driver.findOneAndUpdate(
    { id: driverId },
    { $set: { status } },
    { returnDocument: 'after' }
  ).lean();

  if (!updated) return null;
  const pricing = await getPricingSettings();
  return enrichDriverSubscriptionInfo(updated, pricing);
}

async function subscribeDriverPlan(driverId, plan) {
  const now = Date.now();

  if (!isDbConnected()) {
    const idx = memoryStore.drivers.findIndex((d) => d.id === driverId);
    if (idx === -1) return null;
    const existing = memoryStore.drivers[idx];
    const currentExpiry = existing.subscriptionExpiry ? new Date(existing.subscriptionExpiry).getTime() : now;
    const baseTime = currentExpiry > now ? currentExpiry : now;
    const newExpiry = new Date(baseTime + 30 * 24 * 60 * 60 * 1000);
    const updated = {
      ...existing,
      subscriptionPlan: plan,
      subscriptionExpiry: newExpiry,
      isApproved: true,
      listingStatus: 'Verified Driver',
    };
    memoryStore.drivers[idx] = updated;
    const pricing = await getPricingSettings();
    return enrichDriverSubscriptionInfo(updated, pricing);
  }

  const existing = await Driver.findOne({ id: driverId }).lean();
  if (!existing) return null;

  const currentExpiry = existing.subscriptionExpiry ? new Date(existing.subscriptionExpiry).getTime() : now;
  const baseTime = currentExpiry > now ? currentExpiry : now;
  const newExpiry = new Date(baseTime + 30 * 24 * 60 * 60 * 1000);

  const updated = await Driver.findOneAndUpdate(
    { id: driverId },
    { $set: { subscriptionPlan: plan, subscriptionExpiry: newExpiry, isApproved: true, listingStatus: 'Verified Driver' } },
    { returnDocument: 'after' }
  ).lean();

  const pricing = await getPricingSettings();
  return enrichDriverSubscriptionInfo(updated, pricing);
}

async function updateDriverSelfProfile(driverId, profileData) {
  const cleanUpdate = { ...profileData };
  delete cleanUpdate.isApproved;
  delete cleanUpdate.subscriptionPlan;
  delete cleanUpdate.subscriptionExpiry;
  delete cleanUpdate.id;

  if (cleanUpdate.phone) cleanUpdate.phone = normalizeMobile(cleanUpdate.phone);
  if (cleanUpdate.licenseNo) cleanUpdate.licenseNo = normalizeLicense(cleanUpdate.licenseNo);
  if (cleanUpdate.aadhaarNo) cleanUpdate.aadhaarNo = formatAadhaar(cleanUpdate.aadhaarNo);

  if (!isDbConnected()) {
    const idx = memoryStore.drivers.findIndex((d) => d.id === driverId);
    if (idx === -1) return null;
    memoryStore.drivers[idx] = { ...memoryStore.drivers[idx], ...cleanUpdate, updatedAt: new Date() };
    const pricing = await getPricingSettings();
    return enrichDriverSubscriptionInfo(memoryStore.drivers[idx], pricing);
  }

  const existing = await Driver.findOne({ id: driverId }).lean();
  if (!existing) return null;

  const updated = await Driver.findOneAndUpdate(
    { id: driverId },
    { $set: cleanUpdate },
    { returnDocument: 'after', runValidators: true }
  ).lean();

  if (!updated) return null;
  await cleanupReplacedMedia(existing, cleanUpdate);
  const pricing = await getPricingSettings();
  return enrichDriverSubscriptionInfo(updated, pricing);
}

module.exports = {
  enrichDriverSubscriptionInfo,
  getPublicDriversPaged,
  getAllDriversForAdminPaged,
  getDriverByPhone,
  getDriverById,
  registerNewDriver,
  createDriverByAdmin,
  updateDriverByAdmin,
  deleteDriverByAdmin,
  extendSubscription,
  approveDriver,
  rejectDriver,
  blockDriver,
  unblockDriver,
  restoreDriver,
  updateDriverStatus,
  subscribeDriverPlan,
  updateDriverSelfProfile,
};
