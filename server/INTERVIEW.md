# Server Interview Guide — Mana Drivers (GoDrive26)

> Plain-English screen-share guide for the **Node.js + Express 5 + MongoDB** API in `server/`.

---

## 1. What the API Does
The backend powers user and driver authentication, customer booking creation with duplicate-booking protection, KYC image validation and Cloudinary uploads, admin 2FA email OTP approvals with undo history snapshots, OTP SMS/email delivery, Razorpay subscription checkout verification, and dynamic fare configuration.

---

## 2. Main API Endpoints (`/api/*` & `/health*`)

- **Health:** `GET /health`, `GET /health/live`, `GET /health/ready`
- **Auth:** `/api/auth/*` (user register/login/logout/me, token refresh)
- **Drivers:** `/api/drivers/*` (public paged listing with `includeReviewOtp: false`, register with KYC files, driver login, profile/status updates guarded by IDOR ownership checks, driver bookings)
- **Bookings & Pricing:** `/api/bookings/*` (create booking with 2-minute duplicate guard, lookup bookings), `/api/pricing` (60s RAM cached fare rules)
- **Reviews:** `/api/reviews/*` (OTP-verified driver reviews)
- **Payments:** `/api/payments/*` (Razorpay paise orders, HMAC-SHA256 signature verification, webhooks)
- **OTP & Email:** `/api/otp/*` (MSG91 / sandbox OTPs), `/api/email/*` (Resend emails)
- **Admin:** `/api/admin/*` (2FA Email OTP login, dashboard `$group` stats, approve/reject/block/unblock/restore driver, pricing updates, audit history)

---

## 3. Libraries Used & Why

| Package (`server/package.json`) | Simple Purpose | Why Chosen |
|---|---|---|
| `express` (`^5.2.1`) | HTTP web server and routing pipeline. | Native async error forwarding keeps controllers clean. |
| `mongoose` (`^9.12.1`) | MongoDB ODM for schemas, compound indexes, and `.lean()`. | Enforces structured models and fast indexed read queries. |
| `zod` (`^4.6.7`) | Strict runtime payload and `.env` validation. | `.strict()` stops Mass Assignment attacks before controllers run. |
| `jsonwebtoken` (`^9.0.3`) | Signs and verifies stateless JWT login tokens. | Enables secure role-based access (`customer`, `driver`, `admin`). |
| `bcryptjs` (`^3.0.3`) | Hashes passwords with salt rounds (`10` prod / `4` test). | Never stores plain-text passwords in MongoDB. |
| `helmet`, `cors`, `compression` | Security headers, origin allowlist, and gzip compression (>1 KB). | Hardens Express and shrinks JSON payloads. |
| `express-rate-limit` (`^8.7.0`) | Caps IP request velocity (`10/15m` auth/OTP, `100/15m` general). | Prevents brute-force logins and SMS/email OTP bombing. |
| `multer` (`^2.5.0`) | Reads multipart file uploads safely in RAM (`memoryStorage`). | Allows binary Magic Byte inspection before streaming to Cloudinary. |
| `cloudinary` (`^2.11.0`) | Streams driver KYC images and avatars to cloud storage. | Avoids losing uploads on ephemeral cloud container restarts. |
| `resend` (`^6.41.0`) | Sends transactional & Admin 2FA OTP emails (`support@manadrivers.com`). | Reliable email delivery with test simulation mode. |
| `pino` (`^9.6.0`) | Fast structured JSON logger with automatic PII redaction. | Masks passwords, OTPs, tokens, and Aadhaar numbers from server logs. |
| `dotenv` (`^18.0.1`) | Loads environment variables cleanly at startup (`src/config/env.js`). | Separates secrets from source code. |
| `supertest` + `mongodb-memory-server` | Automated API + in-memory Mongo integration test suite (`97` tests). | Verifies real HTTP middleware and DB constraints without touching production data. |

---

## 4. Folder Structure & Request Flow

**Clean Layered Flow:**
`HTTP Request` -> `src/app.js` (security/CORS/sanitize/rate-limit) -> `src/routes/` -> `src/validators/` (Zod) -> `src/middlewares/` (Auth/IDOR) -> `src/controllers/` -> `src/services/` (business logic & DB queries) -> `src/models/` -> `MongoDB` -> `JSON Response`

- `src/app.js` — Builds Express middleware, CORS, health routes, API router, SPA fallback, and global error handlers.
- `src/server.js` — Connects MongoDB, boots `createApp()`, binds HTTP server (`keepAliveTimeout: 65000`), and runs graceful shutdown (`SIGTERM`/`SIGINT`).
- `src/config/` — Startup Zod env checks (`env.js`), DB pool (`db.js`), and server constants (`constants.js`).
- `src/routes/` — Maps URLs and binds validation + auth middlewares.
- `src/validators/` — Zod `.strict()` payload schemas.
- `src/middlewares/` — JWT/Admin/IDOR ownership checks (`authMiddleware.js`), rate limits (`rateLimiter.js`), Zod/ObjectId validation (`validateMiddleware.js`).
- `src/controllers/` — Reads HTTP request data, calls Services, formats JSON response (zero direct DB queries).
- `src/services/` — All database operations and 3rd-party integrations (Cloudinary, Razorpay, Resend, MSG91).
- `src/models/` — Mongoose schemas and compound indexes (`Driver`, `Booking`, `User`, `Review`, `PricingSettings`, `AdminHistory`).
- `src/utils/` — `errorHandler.js`, `apiResponse.js`, `logger.js`, `upload.js`, `cookies.js`, `securityHelpers.js`, `formatters.js`.

---

## 5. Auth & Error Handling Summary

- **Auth (`src/middlewares/authMiddleware.js`):** Extracts tokens from both `Authorization: Bearer ...` headers and `HttpOnly` cookies; verifies ObjectIds cleanly; protects Admin routes with `Cache-Control: no-store` and `safeEqual` (`crypto.timingSafeEqual`); prevents IDOR edits via `verifyDriverOwnership`.
- **Error Handling (`src/utils/errorHandler.js`):** Global middleware maps `entity.too.large` (`413`), `MulterError` (`400`/`413`), `CastError` (`400`), Mongo `11000` duplicates (`409`), DB down (`503`), CORS (`403`), and JWT errors (`401`) cleanly while hiding stack traces in production.

---

## 6. Likely Backend Interview Questions & Short Answers

1. **Why separate `src/app.js` from `src/server.js`?**
   `app.js` builds the Express pipeline without opening a network port, while `server.js` connects MongoDB, binds the HTTP port, sets reverse-proxy timeouts (`65s`), and handles graceful shutdown.
2. **How do you prevent fake image or script uploads during KYC registration?**
   `multer.memoryStorage()` buffers up to `5 MB` max, blocks `.svg` (Stored XSS), and `validateFileSignature()` checks real binary **Magic Bytes** (JPEG/PNG/PDF/WebP) before streaming to Cloudinary.
3. **How is Admin login secured beyond passwords?**
   Admin 2FA generates a `6-digit` OTP with `crypto.randomInt()`, stores only its **SHA-256 hash** (`10m` expiry, max `5` wrong tries, max `3` resends/15m), emails it via Resend, and compares secrets with `crypto.timingSafeEqual` (`safeEqual`).
4. **How are Razorpay payment callbacks protected from tampering?**
   `razorpayService.js` multiplies INR by `100` (paise), recomputes `HMAC-SHA256(order_id + "|" + payment_id)` using `RAZORPAY_KEY_SECRET`, and verifies via constant-time `safeEqual`.
5. **What optimizations keep MongoDB fast?**
   Compound indexes on `Driver` and `Booking`, `bufferCommands: false`, `autoIndex: false` in production, `maxPoolSize: 10`, `.lean()` on read queries, `Promise.all` + `$group` for dashboard stats, and a 60s pricing cache with immediate invalidation on updates.

---

## 7. How to Run It

```bash
cd server
npm install
npm run dev      # Watch mode via node --watch src/server.js
npm test         # 97 integration & security tests (in-memory MongoDB)
npm run lint     # ESLint check
npm start        # Production server
```
