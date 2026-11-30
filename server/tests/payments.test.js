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

test('Payments API (Razorpay Order, Verify & Webhook)', async (t) => {
  let orderId = '';

  await t.test('GET /api/payment/key returns key payload', async () => {
    const res = await request(app).get('/api/payment/key');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok('keyId' in res.body.data);
  });

  await t.test('POST /api/payment/order rejects non-positive amount with 400', async () => {
    const res = await request(app).post('/api/payment/order').send({ amount: -10 });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  await t.test('POST /api/payment/order creates payment order in sandbox/live mode', async () => {
    const res = await request(app)
      .post('/api/payment/order')
      .send({ amount: 49, currency: 'INR', receipt: 'rcpt_test_1' });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.order.id);
    orderId = res.body.data.order.id;
  });

  await t.test('POST /api/payment/verify rejects missing order/payment IDs with 400', async () => {
    const res = await request(app).post('/api/payment/verify').send({});
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  await t.test('POST /api/payment/verify validates sandbox payment order', async () => {
    const res = await request(app).post('/api/payment/verify').send({
      razorpay_order_id: orderId,
      razorpay_payment_id: 'pay_sim_test_12345',
      razorpay_signature: 'sandbox',
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.isValid, true);
  });

  await t.test('POST /api/payment/webhook acknowledges sandbox webhook payload', async () => {
    const res = await request(app)
      .post('/api/payment/webhook')
      .send({ event: 'payment.captured', payload: {} });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.received, true);
  });
});
