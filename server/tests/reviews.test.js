process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { setupTestDb, teardownTestDb } = require('./setup');
const { startServer } = require('../src/server');

let app;
const adminKey = 'godrive-super-secret-admin-key-2026';

test.before(async () => {
  await setupTestDb();
  app = await startServer();
});

test.after(async () => {
  await teardownTestDb();
});

test('Reviews API, OTP Verification & Input Boundary Validation', async (t) => {
  let driverId = '';
  let driverOtp = '';

  await t.test('Setup: Admin creates a driver with a generated reviewOtp', async () => {
    const uniqueSuffix = Date.now().toString().slice(-6);
    const res = await request(app)
      .post('/api/admin/drivers')
      .set('x-admin-key', adminKey)
      .send({
        name: 'Prakash Driver',
        phone: `95${uniqueSuffix}10`.slice(0, 10),
        licenseNo: `TS082020${uniqueSuffix}3`,
        aadhaarNo: `1122 3344 ${uniqueSuffix.slice(0, 4)}`.slice(0, 14),
        driverType: 'freelance',
        location: 'Hitec City',
      });
    assert.equal(res.status, 201);
    driverId = res.body.driver.id;
    driverOtp = res.body.driver.reviewOtp;
    assert.ok(driverOtp);
  });

  await t.test('POST /api/drivers/reviews rejects wrong OTP with 400 INVALID_OTP', async () => {
    const wrongOtp = driverOtp === '9999' ? '1111' : '9999';
    const res = await request(app)
      .post('/api/drivers/reviews')
      .send({
        author: 'Suresh Varma',
        title: 'Excellent Service',
        quote: 'Very punctual, drove safely through the peak hour traffic.',
        rating: 5,
        driverId,
        otp: wrongOtp,
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'INVALID_OTP');
  });

  await t.test('POST /api/drivers/reviews creates verified review with matching driver OTP', async () => {
    const res = await request(app)
      .post('/api/drivers/reviews')
      .send({
        author: 'Suresh Varma',
        title: 'Excellent Service',
        quote: 'Very punctual, drove safely through the peak hour traffic.',
        rating: 5,
        driverId,
        otp: driverOtp,
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.author, 'Suresh Varma');
    assert.equal(res.body.data.verifiedByOtp, true);
  });

  await t.test('POST /api/drivers/reviews rejects submission missing required fields', async () => {
    const res = await request(app).post('/api/drivers/reviews').send({
      author: 'Incomplete Reviewer',
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  await t.test('POST /api/drivers/reviews rejects submission with driverId but missing OTP', async () => {
    const res = await request(app).post('/api/drivers/reviews').send({
      author: 'Anonymous',
      title: 'Good trip',
      quote: 'Arrived on time',
      rating: 4,
      driverId,
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'OTP_REQUIRED');
  });

  await t.test('GET /api/drivers/reviews returns paginated reviews filtered by driverId', async () => {
    const res = await request(app).get(`/api/drivers/reviews?driverId=${driverId}&page=1&limit=20`);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.page, 1);
  });

  await t.test('GET /api/drivers/reviews rejects excessive limit exceeding max threshold (100)', async () => {
    const res = await request(app).get('/api/drivers/reviews?page=1&limit=9999');
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'VALIDATION_ERROR');
  });

  await t.test('GET /api/drivers/reviews rejects negative page number', async () => {
    const res = await request(app).get('/api/drivers/reviews?page=-5&limit=10');
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'VALIDATION_ERROR');
  });
});
