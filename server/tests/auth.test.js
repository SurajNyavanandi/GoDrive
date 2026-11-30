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

test('Auth Lifecycle & Security', async (t) => {
  const uniqueId = Date.now();
  const testUser = {
    name: 'Test Driver User',
    email: `test_${uniqueId}@example.com`,
    password: 'Password123!',
    phone: `98765${String(uniqueId).slice(-5)}`,
  };

  let accessToken = '';
  let refreshToken = '';
  let setCookieHeaders = [];

  await t.test('POST /api/auth/register rejects invalid payload with 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: '', email: 'not-an-email', password: '123' });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'VALIDATION_ERROR');
    assert.ok(Array.isArray(res.body.errors));
  });

  await t.test('POST /api/auth/register creates user, returns tokens and httpOnly cookies', async () => {
    const res = await request(app).post('/api/auth/register').send(testUser);

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.token);
    assert.ok(res.body.data.refreshToken);
    assert.equal(res.body.data.user.email, testUser.email);
    assert.ok(Array.isArray(res.headers['set-cookie']));
    assert.ok(res.headers['set-cookie'].some((c) => c.startsWith('token=')));
    accessToken = res.body.data.token;
    refreshToken = res.body.data.refreshToken;
    setCookieHeaders = res.headers['set-cookie'];
  });

  await t.test('POST /api/auth/register rejects duplicate email with 409', async () => {
    const res = await request(app).post('/api/auth/register').send(testUser);

    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
  });

  await t.test('POST /api/auth/login succeeds with correct password', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: testUser.email,
      password: testUser.password,
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.token);
  });

  await t.test('POST /api/auth/login fails with incorrect password', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: testUser.email,
      password: 'WrongPassword123',
    });

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  await t.test('POST /api/auth/refresh issues new access token from body', async () => {
    const res = await request(app).post('/api/auth/refresh').send({ refreshToken });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.token);
  });

  await t.test('POST /api/auth/refresh issues new access token from httpOnly cookie', async () => {
    const refreshCookie = setCookieHeaders.find((c) => c.startsWith('refreshToken='));
    assert.ok(refreshCookie);
    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [refreshCookie.split(';')[0]])
      .send({});

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.token);
  });

  await t.test('GET /api/auth/me returns user profile with valid Bearer token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.email, testUser.email);
  });

  await t.test('GET /api/auth/me rejects invalid Bearer token with 401', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    assert.equal(res.status, 401);
  });

  await t.test('GET /api/auth/me rejects request without Bearer token', async () => {
    const res = await request(app).get('/api/auth/me');
    assert.equal(res.status, 401);
  });

  await t.test('POST /api/auth/logout clears auth cookies', async () => {
    const res = await request(app).post('/api/auth/logout');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.headers['set-cookie']));
    assert.ok(res.headers['set-cookie'].some((c) => c.startsWith('token=;')));
  });
});
