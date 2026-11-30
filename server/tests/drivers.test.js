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

test('Drivers API, KYC Upload & Ownership Security', async (t) => {
  const uniqueSeed = Date.now().toString().slice(-6);
  const driverPhone = `97${uniqueSeed}01`.slice(0, 10);
  const driverPayload = {
    name: 'Kiran Goud',
    phone: driverPhone,
    licenseNo: `TS092022${uniqueSeed}1`,
    aadhaarNo: `4321 8765 ${uniqueSeed.slice(0, 4)}`.slice(0, 14),
    driverType: 'freelance',
    location: 'Madhapur',
    experience: 6,
    languages: 'Telugu, Hindi',
  };

  let registeredDriverId = '';
  let driverToken = '';
  let otherDriverToken = '';

  await t.test('POST /api/drivers/register rejects invalid phone with 400', async () => {
    const res = await request(app)
      .post('/api/drivers/register')
      .send({ ...driverPayload, phone: '1234567890' });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'INVALID_PHONE');
  });

  await t.test('POST /api/drivers/register submits driver application as pending approval', async () => {
    const res = await request(app).post('/api/drivers/register').send(driverPayload);

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.driver.id);
    assert.equal(res.body.driver.isApproved, false);
    registeredDriverId = res.body.driver.id;
  });

  await t.test('POST /api/drivers/register rejects duplicate phone with 409', async () => {
    const res = await request(app).post('/api/drivers/register').send({
      ...driverPayload,
      licenseNo: `TS092023${uniqueSeed}9`,
      aadhaarNo: `9999 8888 ${uniqueSeed.slice(0, 4)}`.slice(0, 14),
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
  });

  await t.test('POST /api/drivers/login returns 404 for unregistered mobile', async () => {
    const res = await request(app)
      .post('/api/drivers/login')
      .send({ phone: '9888877777' });

    assert.equal(res.status, 404);
    assert.equal(res.body.code, 'UNREGISTERED');
  });

  await t.test('POST /api/drivers/login informs pending driver before admin approval', async () => {
    const res = await request(app)
      .post('/api/drivers/login')
      .send({ phone: driverPhone });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'PENDING_APPROVAL');
  });

  await t.test('Admin approves driver and enables login & public listing', async () => {
    const approveRes = await request(app)
      .put(`/api/admin/drivers/${registeredDriverId}/approve`)
      .set('x-admin-key', adminKey);

    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.driver.isApproved, true);

    const loginRes = await request(app)
      .post('/api/drivers/login')
      .send({ phone: driverPhone, otp: '1234' });

    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.success, true);
    assert.ok(loginRes.body.token);
    driverToken = loginRes.body.token;
  });

  await t.test('GET /api/drivers supports pagination and filtering by location & driverType', async () => {
    const res = await request(app).get(
      '/api/drivers?page=1&limit=10&driverType=freelance&location=Madhapur&search=Kiran'
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
    assert.ok(res.body.data.some((d) => d.id === registeredDriverId));
  });

  await t.test('PUT /api/drivers/:id/profile rejects unauthenticated request with 401', async () => {
    const res = await request(app)
      .put(`/api/drivers/${registeredDriverId}/profile`)
      .send({ bio: 'Unauthorized edit' });
    assert.equal(res.status, 401);
  });

  await t.test('PUT /api/drivers/:id/profile rejects different driver token with 403 (IDOR)', async () => {
    const secondPhone = `96${uniqueSeed}02`.slice(0, 10);
    const secondRes = await request(app)
      .post('/api/admin/drivers')
      .set('x-admin-key', adminKey)
      .send({
        name: 'Second Driver',
        phone: secondPhone,
        licenseNo: `TS072022${uniqueSeed}2`,
        aadhaarNo: `5555 6666 ${uniqueSeed.slice(0, 4)}`.slice(0, 14),
        driverType: 'permanent',
        location: 'Banjara Hills',
      });
    assert.equal(secondRes.status, 201);

    const login2 = await request(app)
      .post('/api/drivers/login')
      .send({ phone: secondPhone });
    otherDriverToken = login2.body.token;

    const idorRes = await request(app)
      .put(`/api/drivers/${registeredDriverId}/profile`)
      .set('Authorization', `Bearer ${otherDriverToken}`)
      .send({ bio: 'Malicious edit' });

    assert.equal(idorRes.status, 403);
  });

  await t.test('PUT /api/drivers/:id/profile updates own profile with valid driver token', async () => {
    const res = await request(app)
      .put(`/api/drivers/${registeredDriverId}/profile`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ bio: 'Experienced automatic and SUV driver in Madhapur' });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.driver.bio, 'Experienced automatic and SUV driver in Madhapur');
  });

  await t.test('PATCH /api/drivers/:id/status updates driver availability status', async () => {
    const res = await request(app)
      .patch(`/api/drivers/${registeredDriverId}/status`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ status: 'Offline' });

    assert.equal(res.status, 200);
    assert.equal(res.body.driver.status, 'Offline');
  });

  await t.test('POST /api/drivers/:id/subscribe activates subscription plan', async () => {
    const res = await request(app)
      .post(`/api/drivers/${registeredDriverId}/subscribe`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ plan: 'featured' });

    assert.equal(res.status, 200);
    assert.equal(res.body.driver.subscriptionPlan, 'featured');
  });

  await t.test('POST /api/drivers/upload-docs rejects empty upload with 400', async () => {
    const res = await request(app).post('/api/drivers/upload-docs');
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'NO_FILES');
  });

  await t.test('POST /api/drivers/upload-docs rejects spoofed non-image bytes with 400', async () => {
    const fakeBuffer = Buffer.from('not-a-real-png-executable-content');
    const res = await request(app)
      .post('/api/drivers/upload-docs')
      .attach('photo', fakeBuffer, { filename: 'fake.png', contentType: 'image/png' });

    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'INVALID_FILE_CONTENT');
  });

  await t.test('POST /api/drivers/upload-docs accepts valid PNG magic bytes', async () => {
    const validPngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const res = await request(app)
      .post('/api/drivers/upload-docs')
      .attach('photo', validPngBuffer, { filename: 'avatar.png', contentType: 'image/png' });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.urls.photo);
  });

  await t.test('POST /api/drivers/upload-docs rejects files >5MB with 413', async () => {
    const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 512, 0x89);
    const res = await request(app)
      .post('/api/drivers/upload-docs')
      .attach('photo', oversizedBuffer, { filename: 'huge.png', contentType: 'image/png' });

    assert.equal(res.status, 413);
    assert.equal(res.body.code, 'FILE_TOO_LARGE');
  });

  await t.test('GET /api/admin/drivers rejects unauthorized requests with 401', async () => {
    const res = await request(app).get('/api/admin/drivers');
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  await t.test('GET /api/admin/drivers allows requests with valid admin key', async () => {
    const res = await request(app).get('/api/admin/drivers').set('x-admin-key', adminKey);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.data));
  });
});
