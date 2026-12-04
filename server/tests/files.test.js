process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { setupTestDb, teardownTestDb } = require('./setup');
const { startServer } = require('../src/server');
const { deleteFileById } = require('../src/services/gridfsService');

let app;
const adminKey = 'godrive-super-secret-admin-key-2026';

test.before(async () => {
  await setupTestDb();
  app = await startServer();
});

test.after(async () => {
  await teardownTestDb();
});

test('GridFS File Upload, Streaming & Cleanup', async (t) => {
  const validPngBuffer = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
  let uploadedFileUrl = '';
  let uploadedFileId = '';

  await t.test('POST /api/drivers/upload-docs stores file in GridFS and returns /api/files/:id', async () => {
    const res = await request(app)
      .post('/api/drivers/upload-docs')
      .attach('photo', validPngBuffer, { filename: 'avatar.png', contentType: 'image/png' });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.storage, 'gridfs');
    assert.match(res.body.urls.photo, /^\/api\/files\/[a-f0-9]{24}$/i);

    uploadedFileUrl = res.body.urls.photo;
    uploadedFileId = uploadedFileUrl.split('/').pop();
  });

  await t.test('GET /api/files/:id streams the exact uploaded file with proper headers', async () => {
    const res = await request(app)
      .get(uploadedFileUrl)
      .buffer(true)
      .parse((resStream, callback) => {
        const chunks = [];
        resStream.on('data', (chunk) => chunks.push(chunk));
        resStream.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    assert.equal(res.status, 200);
    assert.equal(res.headers['content-type'], 'image/png');
    assert.equal(res.headers['cross-origin-resource-policy'], 'cross-origin');
    assert.match(res.headers['cache-control'], /immutable/);
    assert.deepEqual(res.body, validPngBuffer);
  });

  await t.test('GET /api/files/:id rejects invalid ObjectId with 400', async () => {
    const res = await request(app).get('/api/files/not-a-valid-id');
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'INVALID_FILE_ID');
  });

  await t.test('GET /api/files/:id returns 404 for non-existent ObjectId', async () => {
    const res = await request(app).get('/api/files/000000000000000000000000');
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'FILE_NOT_FOUND');
  });

  await t.test('deleteFileById removes file from GridFS', async () => {
    const deleted = await deleteFileById(uploadedFileId);
    assert.equal(deleted, true);

    const res = await request(app).get(uploadedFileUrl);
    assert.equal(res.status, 404);
  });

  await t.test('DELETE /api/admin/drivers/:id cleans up associated GridFS files', async () => {
    const uploadRes = await request(app)
      .post('/api/drivers/upload-docs')
      .attach('licensePhoto', validPngBuffer, { filename: 'lic.png', contentType: 'image/png' });
    assert.equal(uploadRes.status, 200);
    const licenseUrl = uploadRes.body.urls.licensePhoto;

    const uniqueSeed = Date.now().toString().slice(-6);
    const createRes = await request(app)
      .post('/api/admin/drivers')
      .set('x-admin-key', adminKey)
      .send({
        name: 'GridFS Cleanup Driver',
        phone: `95${uniqueSeed}03`.slice(0, 10),
        licenseNo: `TS092024${uniqueSeed}3`,
        aadhaarNo: `1111 2222 ${uniqueSeed.slice(0, 4)}`.slice(0, 14),
        driverType: 'freelance',
        location: 'Gachibowli',
        licensePhoto: licenseUrl,
      });

    assert.equal(createRes.status, 201);
    const driverId = createRes.body.driver.id;

    const beforeDelete = await request(app).get(licenseUrl);
    assert.equal(beforeDelete.status, 200);

    const delRes = await request(app)
      .delete(`/api/admin/drivers/${driverId}`)
      .set('x-admin-key', adminKey);
    assert.equal(delRes.status, 200);

    const afterDelete = await request(app).get(licenseUrl);
    assert.equal(afterDelete.status, 404);
  });
});
