const jwt = require('../backend/node_modules/jsonwebtoken');

async function testEndpoints() {
  const baseUrls = ['http://localhost:5000', 'http://localhost:3000'];
  // Valid 1x1 transparent PNG buffer
  const validPngBuffer = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  );

  const adminToken = jwt.sign(
    { id: 'admin_test_user', email: 'kanusuraj15@gmail.com', role: 'admin' },
    'your_jwt_secret',
    { expiresIn: '1h' }
  );

  for (const base of baseUrls) {
    console.log(`\n========================================`);
    console.log(`Testing target: ${base}`);
    console.log(`========================================`);
    
    // 1. /api/drivers
    let t0 = Date.now();
    let res = await fetch(`${base}/api/drivers`);
    let data = await res.json();
    let duration = Date.now() - t0;
    console.log(`GET /api/drivers -> Status: ${res.status} | Items: ${Array.isArray(data.data) ? data.data.length : (Array.isArray(data) ? data.length : 0)} | Latency: ${duration}ms`);
    
    // Headers check
    console.log(`Permissions-Policy: ${res.headers.get('permissions-policy')}`);
    console.log(`Access-Control-Expose-Headers: ${res.headers.get('access-control-expose-headers')}`);

    // 2. /api/admin/bookings (unauthorized)
    t0 = Date.now();
    res = await fetch(`${base}/api/admin/bookings`);
    console.log(`GET /api/admin/bookings (unauth) -> Status: ${res.status} (Expected 401 unauth) | Latency: ${Date.now() - t0}ms`);

    // 3. /api/admin/bookings (authorized Bearer)
    t0 = Date.now();
    res = await fetch(`${base}/api/admin/bookings`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const bookingsData = await res.json();
    console.log(`GET /api/admin/bookings (authorized Bearer) -> Status: ${res.status} | Success: ${bookingsData.success} | Latency: ${Date.now() - t0}ms`);

    // 4. /api/admin/pricing (unauthorized)
    t0 = Date.now();
    res = await fetch(`${base}/api/admin/pricing`);
    console.log(`GET /api/admin/pricing (unauth) -> Status: ${res.status} (Expected 401 unauth) | Latency: ${Date.now() - t0}ms`);

    // 5. /api/admin/pricing (authorized with x-admin-key)
    t0 = Date.now();
    res = await fetch(`${base}/api/admin/pricing`, {
      headers: { 'x-admin-key': 'your_jwt_secret' }
    });
    const pricingData = await res.json();
    console.log(`GET /api/admin/pricing (authorized x-admin-key) -> Status: ${res.status} | Success: ${pricingData.success} | Latency: ${Date.now() - t0}ms`);

    // 6. /api/drivers/upload-docs
    t0 = Date.now();
    const formData = new FormData();
    const blob = new Blob([validPngBuffer], { type: 'image/png' });
    formData.append('licensePhoto', blob, 'license.png');
    formData.append('aadhaarPhoto', blob, 'aadhaar.png');
    formData.append('photo', blob, 'profile.png');
    res = await fetch(`${base}/api/drivers/upload-docs`, {
      method: 'POST',
      body: formData
    });
    const docData = await res.json();
    console.log(`POST /api/drivers/upload-docs -> Status: ${res.status} | Success: ${docData.success} | Latency: ${Date.now() - t0}ms`);

    // 7. /api/drivers/register
    t0 = Date.now();
    const randomSuffix = Math.floor(10000000 + Math.random() * 90000000);
    const testDriver = {
      name: 'Verification Test Driver',
      phone: '+9198' + randomSuffix,
      licenseNo: 'TS09' + randomSuffix,
      aadhaarNo: '5566' + randomSuffix,
      experience: 5,
      driverType: 'freelance',
      location: 'Madhapur, Hyderabad',
      languages: 'Telugu, Hindi, English',
      licensePhoto: docData.data?.licensePhoto || 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
      aadhaarPhoto: docData.data?.aadhaarPhoto || 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
      photo: docData.data?.photo || 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
      workingPreference: 'Hourly Freelance (Standard Rates)',
      isApproved: false
    };
    res = await fetch(`${base}/api/drivers/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testDriver)
    });
    const regData = await res.json();
    console.log(`POST /api/drivers/register -> Status: ${res.status} | Success: ${regData.success} | Latency: ${Date.now() - t0}ms`);

    // 8. /api/payment/order
    t0 = Date.now();
    res = await fetch(`${base}/api/payment/order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 500, currency: 'INR' })
    });
    const orderData = await res.json();
    console.log(`POST /api/payment/order -> Status: ${res.status} | OrderId: ${orderData.id || orderData.orderId || 'created'} | Latency: ${Date.now() - t0}ms`);
  }
}

testEndpoints().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
