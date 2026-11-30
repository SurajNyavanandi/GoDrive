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

test('Email Dispatch API & Authorization', async (t) => {
  await t.test('POST /api/email/send rejects unauthenticated requests with 401', async () => {
    const res = await request(app).post('/api/email/send').send({
      to: 'driver@example.com',
      subject: 'Test',
      text: 'Body',
    });
    assert.equal(res.status, 401);
  });

  await t.test('POST /api/email/send dispatches email when authorized as admin', async () => {
    const res = await request(app)
      .post('/api/email/send')
      .set('x-admin-key', adminKey)
      .send({
        to: 'driver@example.com',
        subject: 'Verification Approved',
        text: 'Welcome to Mana Drivers.',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  await t.test('POST /api/email/template validates template fields and sends welcome email', async () => {
    const missingOtpRes = await request(app)
      .post('/api/email/template')
      .set('x-admin-key', adminKey)
      .send({ template: 'otp', to: 'user@example.com' });
    assert.equal(missingOtpRes.status, 400);

    const okRes = await request(app)
      .post('/api/email/template')
      .set('x-admin-key', adminKey)
      .send({ template: 'welcome', to: 'user@example.com', name: 'Ravi' });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.success, true);
  });
});
