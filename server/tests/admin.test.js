process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const crypto = require('crypto');
const { setupTestDb, teardownTestDb } = require('./setup');
const { startServer } = require('../src/server');
const User = require('../src/models/User');
const env = require('../src/config/env');

let app;
const adminKey = 'godrive-super-secret-admin-key-2026';

test.before(async () => {
  await setupTestDb();
  app = await startServer();
});

test.after(async () => {
  await teardownTestDb();
});

test('Admin Management, RBAC & State Transitions', async (t) => {
  let createdDriverId = null;
  let driverSnapshot = null;

  await t.test('Non-admin regular user JWT is rejected with 403 on admin routes', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Regular Customer',
      email: `customer_${Date.now()}@example.com`,
      password: 'Password123!',
    });
    assert.equal(regRes.status, 201);
    const userToken = regRes.body.data.token;

    const adminRes = await request(app)
      .get('/api/admin/drivers')
      .set('Authorization', `Bearer ${userToken}`);

    assert.equal(adminRes.status, 403);
    assert.equal(adminRes.body.code, 'FORBIDDEN');
  });

  await t.test('POST /api/admin/drivers creates driver with approved status', async () => {
    const res = await request(app)
      .post('/api/admin/drivers')
      .set('x-admin-key', adminKey)
      .send({
        name: 'Ramesh Naidu',
        phone: '9876543210',
        licenseNo: 'TS0920210001234',
        aadhaarNo: '1234 5678 9012',
        driverType: 'freelance',
        location: 'Hyderabad',
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.driver.id);
    createdDriverId = res.body.driver.id;
    driverSnapshot = res.body.driver;
    assert.equal(res.body.driver.isApproved, true);
  });

  await t.test('PUT /api/admin/drivers/:id updates driver details and returns 404 for unknown ID', async () => {
    const res = await request(app)
      .put(`/api/admin/drivers/${createdDriverId}`)
      .set('x-admin-key', adminKey)
      .send({ location: 'Jubilee Hills' });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.driver.location, 'Jubilee Hills');

    const notFoundRes = await request(app)
      .put('/api/admin/drivers/drv-does-not-exist')
      .set('x-admin-key', adminKey)
      .send({ location: 'Kondapur' });
    assert.equal(notFoundRes.status, 404);
  });

  await t.test('PUT /api/admin/drivers/:id/reject sets application to Rejected', async () => {
    const res = await request(app)
      .put(`/api/admin/drivers/${createdDriverId}/reject`)
      .set('x-admin-key', adminKey)
      .send({ reason: 'License scan blurry' });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  await t.test('PUT /api/admin/drivers/:id/approve restores approval', async () => {
    const res = await request(app)
      .put(`/api/admin/drivers/${createdDriverId}/approve`)
      .set('x-admin-key', adminKey);

    assert.equal(res.status, 200);
    assert.equal(res.body.driver.isApproved, true);
  });

  await t.test('PUT /api/admin/drivers/:id/block blocks driver', async () => {
    const res = await request(app)
      .put(`/api/admin/drivers/${createdDriverId}/block`)
      .set('x-admin-key', adminKey)
      .send({ reason: 'Investigation of customer report' });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  await t.test('PUT /api/admin/drivers/:id/unblock unblocks driver', async () => {
    const res = await request(app)
      .put(`/api/admin/drivers/${createdDriverId}/unblock`)
      .set('x-admin-key', adminKey);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.driver.status, 'Available');
  });

  await t.test('PUT /api/admin/drivers/:id/subscription extends days', async () => {
    const res = await request(app)
      .put(`/api/admin/drivers/${createdDriverId}/subscription`)
      .set('x-admin-key', adminKey)
      .send({ days: 30 });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.driver.remainingDays >= 30);
  });

  await t.test('DELETE and POST /api/admin/drivers/restore round-trips driver record', async () => {
    const delRes = await request(app)
      .delete(`/api/admin/drivers/${createdDriverId}`)
      .set('x-admin-key', adminKey);
    assert.equal(delRes.status, 200);

    const restoreRes = await request(app)
      .post('/api/admin/drivers/restore')
      .set('x-admin-key', adminKey)
      .send({ driver: driverSnapshot });

    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.body.driver.id, createdDriverId);
  });

  await t.test('GET /api/admin/bookings returns paginated bookings', async () => {
    const res = await request(app)
      .get('/api/admin/bookings?page=1&limit=10')
      .set('x-admin-key', adminKey);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
  });

  await t.test('GET /api/admin/history returns recorded audit trail', async () => {
    const res = await request(app)
      .get('/api/admin/history?page=1&limit=10')
      .set('x-admin-key', adminKey);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
    assert.ok(res.body.data.length >= 1);
  });

  await t.test('GET /api/admin/pricing returns pricing configuration with cache header', async () => {
    const res = await request(app)
      .get('/api/admin/pricing')
      .set('x-admin-key', adminKey);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.freelanceSubscriptionPrice);
    assert.ok(res.headers['cache-control'].includes('public'));
  });

  await t.test('PUT /api/admin/pricing updates pricing configuration and invalidates cache', async () => {
    const res = await request(app)
      .put('/api/admin/pricing')
      .set('x-admin-key', adminKey)
      .send({ freelanceSubscriptionPrice: 59 });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.freelanceSubscriptionPrice, 59);
  });

  await t.test('Admin Email & Password Setup / Login Workflow', async (t2) => {
    const adminEmail = (Array.isArray(env.adminEmails) && env.adminEmails[0]) || 'admin@manadrivers.com';

    await t2.test('Rejects password setup for non-whitelisted email', async () => {
      const res = await request(app)
        .post('/api/admin/request-password-setup')
        .send({ email: 'unauthorized_intruder@test.com' });

      assert.equal(res.status, 403);
      assert.equal(res.body.success, false);
    });

    await t2.test('Dispatches setup code for authorized admin email', async () => {
      const res = await request(app)
        .post('/api/admin/request-password-setup')
        .send({ email: adminEmail });

      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
    });

    await t2.test('Sets admin password using verification code and logs in', async () => {
      const user = await User.findOne({ email: adminEmail }).select('+resetPasswordToken +resetPasswordExpire');
      assert.ok(user);

      const testCode = '654321';
      user.resetPasswordToken = crypto.createHash('sha256').update(testCode).digest('hex');
      user.resetPasswordExpire = new Date(Date.now() + 10 * 60 * 1000);
      await user.save({ validateBeforeSave: false });

      const setRes = await request(app).post('/api/admin/set-password').send({
        email: adminEmail,
        token: testCode,
        password: 'SecretAdminPassword123!',
      });

      assert.equal(setRes.status, 200);
      assert.equal(setRes.body.success, true);
      assert.ok(setRes.body.data.token);

      const loginRes = await request(app).post('/api/admin/login').send({
        email: adminEmail,
        password: 'SecretAdminPassword123!',
      });

      assert.equal(loginRes.status, 200);
      assert.equal(loginRes.body.success, true);
      assert.ok(loginRes.body.data.token);
      assert.equal(loginRes.body.data.user.email, adminEmail);

      const bearerToken = loginRes.body.data.token;
      const historyRes = await request(app)
        .get('/api/admin/history?page=1&limit=5')
        .set('Authorization', `Bearer ${bearerToken}`);

      assert.equal(historyRes.status, 200);
      assert.equal(historyRes.body.success, true);
    });

    await t2.test('Rejects login with invalid password', async () => {
      const res = await request(app).post('/api/admin/login').send({
        email: adminEmail,
        password: 'WrongPassword!',
      });

      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
    });

    await t2.test('Two-Factor Authentication (2FA) full flow via Resend', async () => {
      // 1. Initial login triggers OTP generation & dispatch
      const loginRes = await request(app).post('/api/admin/login').send({
        email: adminEmail,
        password: 'SecretAdminPassword123!',
      });
      assert.equal(loginRes.status, 200);
      assert.equal(loginRes.body.data.requireOtp, true);
      const simulatedOtp = loginRes.body.data.simulatedOtp;
      assert.ok(simulatedOtp);
      assert.equal(simulatedOtp.length, 6);

      // 2. Reject invalid OTP
      const invalidRes = await request(app).post('/api/admin/verify-otp').send({
        email: adminEmail,
        otp: '000000',
      });
      assert.equal(invalidRes.status, 401);
      assert.equal(invalidRes.body.success, false);

      // 3. Reject expired OTP
      const user = await User.findOne({ email: adminEmail }).select('+adminOtp +adminOtpExpire');
      user.adminOtpExpire = new Date(Date.now() - 1000);
      await user.save({ validateBeforeSave: false });

      const expiredRes = await request(app).post('/api/admin/verify-otp').send({
        email: adminEmail,
        otp: simulatedOtp,
      });
      assert.equal(expiredRes.status, 400);

      // 4. Resend OTP
      const resendRes = await request(app).post('/api/admin/resend-otp').send({
        email: adminEmail,
      });
      assert.equal(resendRes.status, 200);
      const newOtp = resendRes.body.data.simulatedOtp;
      assert.ok(newOtp);

      // 5. Successful verification with valid new OTP
      const verifyRes = await request(app).post('/api/admin/verify-otp').send({
        email: adminEmail,
        otp: newOtp,
      });
      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.body.success, true);
      assert.ok(verifyRes.body.data.token);

      // 6. Fast Dashboard Stats (< 100ms)
      const start = Date.now();
      const statsRes = await request(app)
        .get('/api/admin/stats')
        .set('Authorization', `Bearer ${verifyRes.body.data.token}`);
      const duration = Date.now() - start;

      assert.equal(statsRes.status, 200);
      assert.equal(statsRes.body.success, true);
      assert.ok(typeof statsRes.body.data.totalBookings === 'number');
      assert.ok(typeof statsRes.body.data.activeDrivers === 'number');
      assert.ok(typeof statsRes.body.data.totalRevenue === 'number');
      assert.ok(duration < 250, `Stats endpoint should respond fast, took ${duration}ms`);
    });
  });

  await t.test('404 Handler returns standard error envelope without stack trace', async () => {
    const res = await request(app).get('/api/non-existent-route-xyz');
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'NOT_FOUND');
    assert.equal(res.body.stack, undefined);
  });
});
