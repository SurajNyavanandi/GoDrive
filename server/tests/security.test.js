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

test('Security Hardening, Payload Limits & Public Pricing', async (t) => {
  await t.test('GET /api/pricing returns public fare and subscription pricing', async () => {
    const res = await request(app).get('/api/pricing');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(typeof res.body.data.cityBaseFare, 'number');
  });

  await t.test('NoSQL operator injection keys ($gt) are stripped before validation/controller', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: { $gt: '' },
        password: 'Password123!',
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  await t.test('Oversized JSON body (>10MB) returns 413 PAYLOAD_TOO_LARGE JSON', async () => {
    const largeString = 'a'.repeat(10.5 * 1024 * 1024);
    const res = await request(app)
      .post('/api/bookings')
      .set('Content-Type', 'application/json')
      .send(`{"driverId":"drv-1","pickupAddress":"${largeString}"}`);

    assert.equal(res.status, 413);
    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'PAYLOAD_TOO_LARGE');
  });

  await t.test('CORS allows same-host proxy Origin and rejects untrusted cross-origin API calls', async () => {
    const sameHostRes = await request(app)
      .get('/api/pricing')
      .set('Host', 'preview.manadrivers.test')
      .set('Origin', 'https://preview.manadrivers.test');

    assert.equal(sameHostRes.status, 200);
    assert.equal(sameHostRes.headers['access-control-allow-origin'], 'https://preview.manadrivers.test');

    const untrustedRes = await request(app)
      .get('/api/pricing')
      .set('Host', 'api.manadrivers.test')
      .set('Origin', 'https://evil-attacker.example');

    assert.equal(untrustedRes.status, 403);
    assert.equal(untrustedRes.body.success, false);
    assert.equal(untrustedRes.body.code, 'CORS_FORBIDDEN');
  });
});
