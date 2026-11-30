process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { setupTestDb, teardownTestDb } = require('./setup');
const { startServer } = require('../src/server');

let app;

test.before(async () => {
  await setupTestDb();
  app = await startServer();
});

test.after(async () => {
  await teardownTestDb();
});

test('OTP API (Send, Retry & Verify)', async (t) => {
  const validMobile = '9849012345';

  await t.test('POST /api/otp/send rejects invalid Indian mobile number with 400', async () => {
    const res = await request(app).post('/api/otp/send').send({ mobile: '1234567890' });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  await t.test('POST /api/otp/send dispatches OTP for valid mobile', async () => {
    const res = await request(app).post('/api/otp/send').send({ mobile: validMobile });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  await t.test('POST /api/otp/retry validates retryType and resends OTP', async () => {
    const badRes = await request(app)
      .post('/api/otp/retry')
      .send({ mobile: validMobile, retryType: 'carrier_pigeon' });
    assert.equal(badRes.status, 400);

    const okRes = await request(app)
      .post('/api/otp/retry')
      .send({ mobile: validMobile, retryType: 'text' });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.success, true);
  });

  await t.test('POST /api/otp/verify rejects invalid OTP length and verifies valid sandbox OTP', async () => {
    const badRes = await request(app)
      .post('/api/otp/verify')
      .send({ mobile: validMobile, otp: '12' });
    assert.equal(badRes.status, 400);

    const okRes = await request(app)
      .post('/api/otp/verify')
      .send({ mobile: validMobile, otp: '1234' });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.success, true);
  });
});
