# Mana Drivers (GoDrive26)

A full-stack driver-hiring and KYC verification marketplace connecting car owners with verified hourly, outstation, and permanent private drivers, backed by an admin moderation & pricing portal.

---

## Part 1: Project README

### 1. Overview

**Problem Solved:** Hiring private drivers locally often lacks transparent pricing, verified KYC documentation, and reliable booking tracking. **Mana Drivers** streamlines this by letting customers browse approved drivers, estimate fares, and submit bookings, while drivers self-onboard with client-side OCR + cropped KYC uploads and Razorpay subscription plans, and admins moderate applications with full audit history.

**Core Features:**
- **Customer Portal:** Browse approved drivers with pagination, category/locality filtering, and search; view live OTP-verified ratings & reviews; estimate hourly/outstation/monthly fares; submit bookings.
- **Driver Portal:** Self-registration with client-side Aadhaar/Driving License OCR (`tesseract.js` + `jsqr`), image cropping/compression, KYC document upload to MongoDB GridFS, Razorpay subscription checkout, profile editing, and availability toggling (`Available`, `Busy`, `Offline`).
- **Admin Portal:** Password + Resend email 2FA OTP login (or `x-admin-key`), driver approval/rejection/blocking, CRUD + soft-restore via `AdminHistory` snapshots, dynamic pricing management, booking oversight, and stats.

**Target Users:**
1. **Car Owners / Customers** booking hourly, outstation, or permanent drivers.
2. **Private Drivers** registering, uploading KYC documents, and subscribing to listing plans.
3. **Platform Administrators** verifying KYC documents, managing listings, and configuring pricing.

---

### 2. Tech Stack Table

| Technology | Role | Why It Was Chosen |
|---|---|---|
| **React 19 + Vite 8** | Frontend SPA & bundler | Fast HMR, `React.lazy` code-splitting, and built-in `/api` dev proxy (`client/vite.config.js`). |
| **React Router v7** | Client-side routing | Clean URL mapping (`/hourly`, `/driver/signup`, `/admin`) with SPA fallback. |
| **Tailwind CSS v4** | Utility-first styling | Rapid responsive UI development without maintaining large custom CSS files. |
| **Axios** | HTTP client | Interceptors for automatic Bearer JWT injection, `withCredentials: true`, and global `401` handling. |
| **Tesseract.js + jsQR** | Client-side OCR & QR | Parses Aadhaar/DL fields in the browser before upload, reducing server CPU load. |
| **Node.js (≥20) + Express 5** | Backend REST API | Lightweight, async-friendly HTTP layer with native Promise rejection handling in Express 5. |
| **MongoDB + Mongoose 9** | Primary database + ODM | Flexible document schemas (`Driver`, `Booking`, `User`, `Review`, `PricingSettings`, `AdminHistory`) with schema validation and indexes. |
| **MongoDB GridFS (`GridFSBucket`)** | File / KYC media storage | Stores driver avatars and Aadhaar/DL images directly in MongoDB (`uploads.files` / `uploads.chunks`) with zero external media vendor lock-in. |
| **Multer 2 (MemoryStorage)** | Multipart upload parsing | Buffers uploads in memory (5 MB cap, max 3 files) for magic-byte inspection before streaming to GridFS. |
| **Zod 4** | Request & env validation | Strict `.strict()` payload schemas and fail-fast startup validation in `server/src/config/env.js`. |
| **JWT + bcryptjs** | Auth & password hashing | Stateless access/refresh tokens (`7d` / `30d`) paired with salted password hashes. |
| **Razorpay** | Payment orders & verification | Standard Indian UPI/card checkout with server-side HMAC-SHA256 verification. |
| **Resend** | Transactional & 2FA email | Delivers Admin 2FA OTPs and admin-triggered notifications. |
| **MSG91** | SMS OTP | Sends/verifies mobile OTPs with an automatic dev/test sandbox fallback when keys are omitted. |
| **Helmet, CORS, Pino, Rate Limit** | Security & observability | HTTP security headers, strict origin checks, PII-masked structured JSON logs, and brute-force throttling. |
| **Node Test Runner + Supertest + Vitest** | Automated testing | Full HTTP + `mongodb-memory-server` backend integration tests and React Testing Library frontend tests. |

---

### 3. Architecture

```mermaid
flowchart LR
  User["Customer / Driver / Admin Browser"] -->|"HTTPS (React SPA + Axios)"| Vercel["Frontend (Vercel / Static Dist)"]
  Vercel -->|"/api/* (withCredentials + Bearer JWT)"| API["Express 5 API (Render)"]

  subgraph Backend["server/src"]
    MW["Helmet, CORS, Rate Limiter, NoSQL Sanitizer, Zod"]
    Auth["JWT + httpOnly Cookies + Admin 2FA"]
    Ctrl["Controllers -> Services -> Models"]
    GridFS["GridFSBucket (uploads)"]
  end

  API --> MW --> Auth --> Ctrl
  Ctrl -->|"Mongoose"| Mongo[("MongoDB Atlas")]
  Ctrl -->|"Upload / Stream /api/files/:id"| GridFS --> Mongo
  Ctrl -->|"Orders / HMAC Verify"| Razorpay["Razorpay API"]
  Ctrl -->|"Admin 2FA / Alerts"| Resend["Resend Email API"]
  Ctrl -->|"SMS OTP"| MSG91["MSG91 API"]
```

---

### 4. Folder Structure

```text
GoDrive26/
├── client/                         # React 19 + Vite 8 frontend
│   ├── public/                     # Static assets (favicon.svg, robots.txt, sitemap.xml)
│   ├── src/
│   │   ├── api/                    # apiClient.js (Axios + interceptors), index.js (REST wrappers), locationApi.js
│   │   ├── components/             # AdminPortal, DriverPortal, CustomerView, BookingModal, ReviewModal, common/, layout/
│   │   ├── context/                # AuthContext.jsx (user, token, login, register, logout)
│   │   ├── data/                   # hyderabadLocalities.js
│   │   ├── pages/                  # Route wrapper pages (HomePage, DriverPortalPage, AdminPortalPage, etc.)
│   │   ├── routes/                 # AppRoutes.jsx (React.lazy + Suspense)
│   │   ├── tests/                  # Vitest + RTL tests (33 tests)
│   │   └── utils/                  # documentOcrScanner.js, imageCompressor.js, helpers.js
│   ├── .env.example
│   ├── vercel.json                 # Vercel build, SPA rewrites, security & cache headers
│   └── vite.config.js              # Chunk splitting + /api and /health dev proxy
├── server/                         # Express 5 + Mongoose 9 backend
│   ├── scripts/                    # seed.js, verifyAllEndpoints.js
│   ├── src/
│   │   ├── config/                 # db.js (retry + fallback), env.js (Zod env checks), constants.js
│   │   ├── controllers/            # Thin HTTP handlers (auth, driver, admin, booking, payment, file, otp, email, health)
│   │   ├── middlewares/            # authMiddleware.js, rateLimiter.js, validateMiddleware.js
│   │   ├── models/                 # Driver, Booking, User, Review, PricingSettings, AdminHistory
│   │   ├── routes/                 # Express routers mounted under /api
│   │   ├── services/               # Business logic, memoryStore, gridfsService, razorpayService, resendService, msg91Service
│   │   ├── utils/                  # apiResponse, cookies, errorHandler, formatters, logger, securityHelpers, upload
│   │   ├── validators/             # Strict Zod schemas
│   │   ├── app.js                  # Express middleware & route wiring
│   │   └── server.js               # DB boot, HTTP bind, graceful shutdown
│   ├── tests/                      # Node test runner + Supertest + mongodb-memory-server (104 tests)
│   ├── .env.example
│   └── Dockerfile
├── scripts/dev.js                  # Concurrent local dev runner
└── README.md
```

---

### 5. Frontend

- **Routing (`client/src/routes/AppRoutes.jsx`):** Uses `React.lazy` + `Suspense` for code-splitting across `/`, `/hourly`, `/city`, `/outstation`, `/monthly`, `/permanent`, `/book`, `/reviews`, `/driver`, `/apply`, `/driver/signup`, `/driver/success`, `/booking-success`, `/admin`, and `*` (`NotFoundPage`).
- **State Management:** React local/lifted state (`useState`, `useEffect`) in top-level views plus `AuthContext` (`client/src/context/AuthContext.jsx`) for user auth state. No Redux/Zustand store is used.
- **API Layer (`client/src/api/apiClient.js` & `index.js`):**
  - Resolves `baseURL` from `VITE_API_URL` (defaults to `/api`; forces relative `/api` on localhost when pointing to localhost).
  - Sets `withCredentials: true` so `httpOnly` cookies are sent automatically.
  - Request interceptor attaches `Authorization: Bearer <token>` from `localStorage` (`mana_admin_token`, `vt_auth_token`, `token`, or `godrive_admin_token`).
  - Response interceptor listens for `401` and dispatches `auth:unauthorized` to clear local auth state.
- **Key Components:** `DriverPortal.jsx` (KYC upload, OCR, Razorpay checkout), `AdminPortal.jsx` (2FA login, driver moderation, KYC modal preview, pricing/history), `CustomerView.jsx`, `BookingModal.jsx`, `ReviewModal.jsx`, `DocumentCropper.jsx`.

---

### 6. Backend

- **Server Setup (`server/src/server.js` & `app.js`):**
  - `server.js` connects to MongoDB via `connectDB()` (with retry logic and in-memory fallback in non-production), initializes `createApp()`, binds `PORT`, and handles `SIGINT`/`SIGTERM` graceful shutdown.
  - `app.js` configures `trust proxy`, `helmet` (`contentSecurityPolicy: false`, `crossOriginEmbedderPolicy: false`), `Permissions-Policy`, `compression`, dynamic `cors` delegate, `express.json({ limit: '10mb' })`, recursive `$` / `.` NoSQL operator sanitization on `body`/`query`/`params`, `/api/api/*` prefix normalization, `X-Request-Id` tracing, rate limiting, `/api` routes, and production static serving of `client/dist`.
- **Flow:** `Route` → `RateLimiter` / `AuthMiddleware` → `validate(zodSchema)` → `Controller` (`asyncHandler`) → `Service` → `Mongoose Model` (or `memoryStore` fallback if DB is offline in dev/test).
- **Error Handling:** `asyncHandler` forwards thrown errors to `errorHandler` in `server/src/utils/errorHandler.js`, returning standardized JSON `{ success: false, message, code }`.

---

### 7. Authentication Flow

1. **User Register / Login (`POST /api/auth/register`, `POST /api/auth/login`):**
   - Validates credentials with Zod (`authRegisterSchema`, `authLoginSchema`).
   - Passwords are hashed with `bcryptjs` (`User` model).
   - Issues a signed JWT access token (`JWT_EXPIRE`, default `7d`) and refresh token (`JWT_REFRESH_EXPIRE`, default `30d`) signed with `JWT_SECRET`.
   - Sets `httpOnly` cookies (`setAuthCookies`) **and** returns `{ token, refreshToken, user }` in JSON.
2. **Driver Login (`POST /api/drivers/login`):**
   - Authenticates approved drivers by phone (+ OTP when configured) and issues a JWT with `role: 'driver'`.
3. **Admin Login (`POST /api/admin/login` → `POST /api/admin/verify-otp`):**
   - Verifies email/password, dispatches a 2FA OTP via Resend email, and upon `verify-otp` issues an admin JWT + cookie. Alternatively, `x-admin-key` header is accepted via constant-time `safeEqual` comparison (`ADMIN_API_KEY`).
4. **Refresh Strategy (`POST /api/auth/refresh`):**
   - Reads `refreshToken` from `req.body.refreshToken`, `x-refresh-token` header, or `refreshToken` cookie, verifies it, and issues a new access token.
5. **Storage Location & Tradeoff:**
   - Tokens are stored in **both** `httpOnly` cookies (protects against XSS token theft) and `localStorage` (`vt_auth_token`, `vt_refresh_token`, `mana_admin_token`) for Bearer header compatibility across cross-origin deployments. Storing a copy in `localStorage` trades strict XSS immunity for simpler SPA state hydration.
6. **Logout & Invalidation (`POST /api/auth/logout`):**
   - Clears auth cookies server-side (`clearAuthCookies`) and clears `localStorage` on the client (`clearAuthSession()`).
   - *Note:* No server-side JWT blocklist exists (see Gaps).
7. **Protected Routes:**
   - Backend: `protect` (verifies Bearer/cookie JWT), `authorize(...roles)`, `verifyDriverOwnership` (prevents IDOR on `/api/drivers/:id/*`), and `protectAdmin` (admin JWT or `x-admin-key`).
   - Frontend: `AuthContext` checks `/api/auth/me` on mount; `AdminPortal` and `DriverPortal` gate views behind login state.

---

### 8. Integrations

#### 8.1 Razorpay (`server/src/controllers/paymentController.js`, `server/src/services/razorpayService.js`)
- **Public Key:** `GET /api/payment/key` returns `RAZORPAY_KEY_ID` for client Checkout initialization.
- **Order Creation (`POST /api/payment/order`):** Accepts `{ amount, currency = 'INR', receipt, notes }`. Values `< 1000` are multiplied by `100` to convert INR to **paise**. If `razorpay` SDK or live/test keys are absent, returns a `simulated: true` mock order (`order_sim_*`).
- **Checkout & Signature Verification (`POST /api/payment/verify`):** Receives `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` from Razorpay Checkout's success handler and verifies HMAC-SHA256 of `${orderId}|${paymentId}` using `RAZORPAY_KEY_SECRET` via `safeEqual` (timing-safe comparison).
- **Webhook (`POST /api/payment/webhook`):** Verifies `x-razorpay-signature` against `RAZORPAY_WEBHOOK_SECRET` and logs the event (`200 { received: true, event }`).
- **Test vs Live Keys:** Controlled via `RAZORPAY_KEY_ID` (`rzp_test_*` vs `rzp_live_*`) and `RAZORPAY_KEY_SECRET`. Placeholder values (`rzp_test_xxx*`, `your_razorpay_key_id`) automatically activate sandbox simulation.
- **Payment Persistence, Idempotency & Refunds:** Currently `verify` and `webhook` do not persist a separate `Payment` collection or handle refunds (driver subscription activation happens via `POST /api/drivers/:id/subscribe` after payment). See *Gaps to fix before interview*.

#### 8.2 MongoDB GridFS (`server/src/services/gridfsService.js`, `server/src/controllers/fileController.js`)
- **Upload (`POST /api/drivers/upload-docs`):** `multer.memoryStorage()` accepts up to 3 files (`aadhaarPhoto`, `licensePhoto`, `photo`, max 5 MB each, JPEG/PNG/WebP/PDF). `validateFileSignature()` checks binary magic bytes to block spoofed extensions. `uploadDocument()` streams buffers into MongoDB `GridFSBucket` (`uploads`) with UUID filenames and returns `/api/files/:id` URLs (falling back to Base64 data URLs only if MongoDB is offline).
- **Retrieval (`GET /api/files/:id`):** Validates `ObjectId` (`400` if invalid, `404` if missing) and streams the file with `Content-Type`, `Cross-Origin-Resource-Policy: cross-origin`, `X-Content-Type-Options: nosniff`, and immutable caching (`max-age=31536000`).
- **Cleanup:** `deleteDriverByAdmin`, `updateDriverByAdmin`, and `updateDriverSelfProfile` in `driverService.js` automatically delete replaced or orphaned GridFS files.

#### 8.3 Resend Email (`server/src/services/resendService.js`)
- Sends Admin 2FA login OTPs and admin-triggered emails (`POST /api/email/send`, `POST /api/email/template`, both protected by `protectAdmin`). Uses `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (with sandbox logging when unconfigured).

#### 8.4 MSG91 SMS OTP (`server/src/services/msg91Service.js`)
- Powers `/api/otp/send`, `/api/otp/retry`, and `/api/otp/verify` (rate-limited by `otpLimiter`: 10 req / 15 min) using `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID`, with an in-memory sandbox fallback in dev/test.

---

### 9. API Reference

All routes are prefixed with `/api` (except `/health*` root aliases). Standard error format: `{ success: false, message, code }`.

| Method | Path | Auth | Request Body / Query | Success Response | Common Error Codes |
|---|---|---|---|---|---|
| `GET` | `/health` | Public | — | `200` status, uptime, DB state | `500` |
| `GET` | `/api/health/live` | Public | — | `200` liveness | — |
| `GET` | `/api/health/ready` | Public | — | `200` / `503` DB readiness | `503` |
| `POST` | `/api/auth/register` | Public (`authLimiter`) | `{ name, email, password }` | `201` `{ token, refreshToken, user }` + cookies | `400`, `409`, `429` |
| `POST` | `/api/auth/login` | Public (`authLimiter`) | `{ email, password }` | `200` `{ token, refreshToken, user }` + cookies | `400`, `401`, `429` |
| `POST` | `/api/auth/refresh` | Public (`authLimiter`) | `{ refreshToken }` or cookie/header | `200` `{ token }` + cookie | `400`, `401` |
| `POST` | `/api/auth/logout` | Public | — | `200` clears auth cookies | — |
| `GET` | `/api/auth/me` | `protect` (JWT/cookie) | — | `200` `{ user }` | `401` (`UNAUTHORIZED`, `INVALID_TOKEN`) |
| `GET` | `/api/drivers` | Public | Query: `page, limit, driverType, location, status, search` | `200` paginated approved drivers | `400` |
| `POST` | `/api/drivers/upload-docs` | Public | `multipart/form-data` (`aadhaarPhoto`, `licensePhoto`, `photo`) | `200` `{ urls, data, storage }` | `400` (`NO_FILES`, `INVALID_FILE_CONTENT`), `413` (`FILE_TOO_LARGE`) |
| `POST` | `/api/drivers/login` | Public (`authLimiter`) | `{ phone, otp? }` | `200` `{ token, driver }` or `PENDING_APPROVAL` | `404` (`UNREGISTERED`), `400` |
| `POST` | `/api/drivers/register` | Public (`authLimiter`) | Driver KYC + profile fields | `201` `{ driver }` | `400` (`INVALID_PHONE`), `409` |
| `POST` | `/api/drivers/:id/subscribe` | `verifyDriverOwnership` | `{ plan, paymentDetails? }` | `200` `{ driver }` | `401`, `403`, `404` |
| `PUT/PATCH` | `/api/drivers/:id/profile` | `verifyDriverOwnership` | Driver profile update fields | `200` `{ driver }` | `401`, `403`, `404` |
| `PUT/PATCH` | `/api/drivers/:id/status` | `verifyDriverOwnership` | `{ status }` (`Available`/`Busy`/`Offline`/`Blocked`) | `200` `{ driver }` | `401`, `403`, `404` |
| `GET` | `/api/drivers/reviews` | Public | Query: `page, limit` | `200` paginated reviews | `400` |
| `POST` | `/api/drivers/reviews` | Public | Review + OTP payload | `201` `{ review }` | `400`, `404` |
| `GET` | `/api/files/:id` | Public | Param: `id` (24-char hex ObjectId) | `200` binary stream + headers | `400` (`INVALID_FILE_ID`), `404` (`FILE_NOT_FOUND`) |
| `POST` | `/api/bookings` | Public | Customer & trip booking payload | `201` `{ booking }` | `400`, `409` |
| `GET` | `/api/bookings` | Public | Query filters (phone/driverId/etc.) | `200` bookings list | `400` |
| `GET` | `/api/payment/key` | Public | — | `200` `{ keyId }` | — |
| `POST` | `/api/payment/order` | Public | `{ amount, currency?, receipt?, notes? }` | `201` `{ order, keyId, simulated }` | `400` |
| `POST` | `/api/payment/verify` | Public | `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` | `200` `{ isValid: true }` | `400` |
| `POST` | `/api/payment/webhook` | Razorpay Signature | Raw Razorpay event + `x-razorpay-signature` | `200` `{ received: true, event }` | `400` |
| `POST` | `/api/otp/send` | Public (`otpLimiter`) | `{ phone }` | `200` OTP sent | `400`, `429` |
| `POST` | `/api/otp/retry` | Public (`otpLimiter`) | `{ phone, retryType? }` | `200` OTP retried | `400`, `429` |
| `POST` | `/api/otp/verify` | Public (`otpLimiter`) | `{ phone, otp }` | `200` verified | `400`, `429` |
| `POST` | `/api/email/send` | `protectAdmin` | `{ to, subject, html/text }` | `200` sent | `401`, `403`, `400` |
| `POST` | `/api/email/template` | `protectAdmin` | `{ to, template, data }` | `200` sent | `401`, `403`, `400` |
| `GET` | `/api/pricing` | Public | — | `200` current pricing settings | — |
| `POST` | `/api/admin/login` | Public (`authLimiter`) | `{ email, password }` | `200` 2FA OTP dispatched | `401`, `429` |
| `POST` | `/api/admin/verify-otp` | Public (`authLimiter`) | `{ email, otp }` | `200` admin JWT + cookie | `400`, `401` |
| `POST` | `/api/admin/resend-otp` | Public (`authLimiter`) | `{ email }` | `200` OTP resent | `400`, `429` |
| `POST` | `/api/admin/request-password-setup` | Public (`authLimiter`) | `{ email }` | `200` setup OTP sent | `400` |
| `POST` | `/api/admin/set-password` | Public (`authLimiter`) | `{ email, otp, password }` | `200` password updated | `400`, `401` |
| `GET` | `/api/admin/stats` | `protectAdmin` | — | `200` dashboard stats | `401`, `403` |
| `GET/POST/PUT/PATCH/DELETE` | `/api/admin/drivers*` | `protectAdmin` | Driver CRUD, `approve`, `reject`, `block`, `unblock`, `subscription`, `restore` | `200` / `201` | `401`, `403`, `404` |
| `GET` | `/api/admin/history` | `protectAdmin` | Query: `page, limit` | `200` audit history | `401`, `403` |
| `PUT/PATCH` | `/api/admin/pricing` | `protectAdmin` | Pricing fields | `200` updated pricing | `401`, `403`, `400` |
| `GET` | `/api/admin/bookings` | `protectAdmin` | Query: `page, limit` | `200` paginated bookings | `401`, `403` |

---

### 10. Environment Variables

#### Backend (`server/.env` — see `server/.env.example`)
| Variable | Purpose | Example Value |
|---|---|---|
| `PORT` | HTTP server port | `5000` |
| `NODE_ENV` | Runtime mode (`development`/`production`/`test`) | `development` |
| `LOG_LEVEL` | Pino log level (`debug`/`info`/`silent`) | `debug` |
| `CLIENT_URL` | Allowed frontend origin(s) for CORS | `http://localhost:3000` |
| `MONGO_URI` | MongoDB connection string (DB + GridFS) | `mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/manadrivers` |
| `JWT_SECRET` | JWT signing secret (32+ chars required in prod) | `replace_with_32_plus_char_random_secret` |
| `JWT_EXPIRE` | Access token lifetime | `7d` |
| `JWT_REFRESH_EXPIRE` | Refresh token lifetime | `30d` |
| `ADMIN_EMAIL` | Admin account email(s) | `admin@example.com` |
| `ADMIN_PASSWORD` | Fallback/initial admin password | `********` |
| `ADMIN_API_KEY` | Header key (`x-admin-key`) for admin API access | `********` |
| `RAZORPAY_KEY_ID` | Razorpay public key ID | `rzp_test_xxxxxxxxxxxx` |
| `RAZORPAY_KEY_SECRET` | Razorpay secret key (HMAC & orders) | `********` |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook HMAC secret | `********` |
| `RESEND_API_KEY` | Resend API key for 2FA & transactional email | `re_xxxxxxxxxxxx` |
| `RESEND_FROM_EMAIL` | Verified sender address | `support@manadrivers.com` |
| `MSG91_AUTH_KEY` | MSG91 SMS OTP auth key | `********` |
| `MSG91_TEMPLATE_ID` | MSG91 DLT template ID | `your_template_id` |

#### Frontend (`client/.env` — see `client/.env.example`)
| Variable | Purpose | Example Value |
|---|---|---|
| `VITE_API_URL` | API base URL (`/api` locally, or `https://api.example.com/api` in split deploy) | `/api` |
| `VITE_BACKEND_API_URL` | Local Vite dev proxy target | `http://127.0.0.1:5000` |
| `VITE_RAZORPAY_KEY_ID` | Public Razorpay Checkout key ID | `rzp_test_xxxxxxxxxxxx` |

---

### 11. Local Setup

```bash
# 1. Install dependencies
cd server && npm install
cd ../client && npm install

# 2. Configure env files
cp server/.env.example server/.env
cp client/.env.example client/.env

# 3. Run both frontend and backend concurrently (from repo root)
node scripts/dev.js

# Or run separately in two terminals:
cd server && npm run dev
cd client && npm run dev

# 4. Run tests and linters
cd server && npm test && npm run lint
cd ../client && npm run lint && npm test && npm run build
```

---

### 12. Deployment

- **Frontend (Vercel — configured in `client/vercel.json`):**
  - Root Directory: `client`
  - Build Command: `npm run build`
  - Output Directory: `dist`
  - SPA Rewrites: `/(.*) -> /index.html`
  - Env Vars: `VITE_API_URL=https://<your-render-backend>.onrender.com/api`, `VITE_RAZORPAY_KEY_ID=<key>`
  - `[ASSUMPTION]` Set a Vercel rewrite `/api/(.*) -> https://<your-render-backend>.onrender.com/api/$1` if you want `/api/files/:id` relative image URLs to resolve seamlessly without prefixing `VITE_API_URL` in `<img>` tags, **or** keep same-origin hosting by serving `client/dist` directly from Render.
- **Backend (Render — `server/`):**
  - Service Type: Web Service (Node.js or Docker via `server/Dockerfile`)
  - Root Directory: `server`
  - Build Command: `npm install`
  - Start Command: `npm start` (`node src/server.js`)
  - Health Check Path: `/api/health/ready`
  - Env Vars: All `server/.env` variables with `NODE_ENV=production`, `CLIENT_URL=https://<your-vercel-domain>.vercel.app`, strong 32+ char `JWT_SECRET`, and `MONGO_URI`.
  - Cross-Origin Cookies & CORS: `CLIENT_URL` must match the exact Vercel origin (no trailing slash). `cookies.js` sets `httpOnly`, `sameSite` (`none` in production cross-origin `[ASSUMPTION]` — verify `server/src/utils/cookies.js` before split-domain deploy), and `secure` in production.
  - Webhook URL: `https://<your-render-backend>.onrender.com/api/payment/webhook`
- **Post-Deploy Checklist:**
  1. Hit `GET /api/health/ready` and confirm `200` with MongoDB connected.
  2. Upload a test KYC image via Driver Portal and confirm `GET /api/files/:id` renders it.
  3. Trigger a Razorpay test payment and verify `/api/payment/verify` returns `isValid: true`.
  4. Test Admin 2FA login via `/admin`.

---

### 13. Security

- **Password Hashing:** `bcryptjs` salted hashes on `User` accounts.
- **Input Validation & Sanitization:** Strict Zod schemas (`.strict()` rejects unexpected fields) + recursive stripping of `$` and `.` keys in `app.js` to block NoSQL operator injection.
- **File Upload Guard:** `multer.memoryStorage()` (5 MB limit, max 3 files) + binary magic-byte verification (`validateFileSignature` in `server/src/utils/upload.js`) + SVG disallowed to prevent Stored XSS.
- **Rate Limiting:** `authLimiter` (10 req/15 min), `otpLimiter` (10 req/15 min), `generalLimiter` (100 req/15 min).
- **HTTP Headers & CORS:** `helmet`, `Permissions-Policy`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: cross-origin` on `/api/files/:id`, and strict `CLIENT_URL` CORS allowlist in production.
- **Payment Verification:** Timing-safe (`safeEqual`) HMAC-SHA256 verification of `order_id|payment_id` and webhook signatures.
- **PII Masking:** Pino logger redacts/masks sensitive fields in server logs.

---

### 14. Known Limitations & Gaps to Fix Before Interview

- **Gaps to fix before interview:**
  1. **Razorpay SDK not installed in `server/package.json`:** `razorpayService.js` wraps `require('razorpay')` in `try/catch` and falls back to sandbox simulation unless `npm install razorpay` is run.
  2. **Webhook raw body & idempotency:** `app.js` applies `express.json()` globally before routes, so `paymentController.handleWebhook` hashes `JSON.stringify(req.body)` instead of the exact raw request buffer, and it does not persist a `Payment` record or deduplicate `x-razorpay-event-id`.
  3. **No refund endpoint or payment persistence model:** Payment status is not stored in its own `Payment` collection.
  4. **No server-side JWT revocation list:** `POST /api/auth/logout` clears cookies, but stolen stateless JWTs remain valid until expiry (`7d`/`30d`).
  5. **Relative `/api/files/:id` URLs on split domains:** If frontend (Vercel) and backend (Render) are on different domains without a `/api/*` rewrite in `vercel.json`, `<img src="/api/files/...">` needs the backend origin prepended.
  6. **Mock/sandbox fallbacks:** Resend, MSG91, and Razorpay fall back to simulation mode when keys are absent, which is great for local dev but must be strictly configured in production.

---

## Part 2: Interview Preparation

### 15 Likely Interview Questions & Model Answers

1. **Why did you choose MongoDB GridFS over Cloudinary or S3 for KYC documents?**
   - GridFS keeps structured driver records and binary KYC files in the same MongoDB Atlas database, eliminating third-party media credentials, simplifying backup/deletion consistency (when a driver is deleted, `deleteFilesFromRecord` removes their GridFS chunks in the same DB), and staying zero-cost at MVP scale.
2. **How do you prevent malicious files (like disguised HTML/SVG/executables) from being uploaded?**
   - `multer` filters MIME/extensions and caps size at 5 MB (disallowing SVG to prevent Stored XSS), and `validateFileSignature` inspects actual binary magic bytes (`FF D8 FF` for JPEG, `89 50 4E 47` for PNG, `%PDF`, `RIFF...WEBP`) before streaming to GridFS.
3. **Why use `multer.memoryStorage()` instead of disk storage?**
   - Cloud hosts like Render have ephemeral filesystems. Buffering in memory lets us inspect magic bytes synchronously and stream directly to `GridFSBucket.openUploadStream()` without leaving temp files on disk.
4. **How does your frontend handle OCR without overloading the backend?**
   - `tesseract.js` and `jsqr` run entirely in the user's browser (`documentOcrScanner.js`), extracting Aadhaar/DL numbers locally and only sending compressed/cropped images to `/api/drivers/upload-docs`.
5. **How do you prevent IDOR (Insecure Direct Object Reference) on driver profile updates?**
   - `verifyDriverOwnership` middleware compares the authenticated `req.user.driverId` from the verified JWT against `req.params.id` (tested in `server/tests/drivers.test.js`), returning `403` if mismatched.
6. **How does Admin 2FA work?**
   - `POST /api/admin/login` validates email/password and emails a time-limited OTP via Resend; the admin must submit `POST /api/admin/verify-otp` to receive the admin JWT/cookie.
7. **How do you protect against NoSQL injection in Express 5?**
   - A recursive `sanitizeMongoOperators` middleware in `app.js` strips any object key starting with `$` or containing `.` across `req.body`, `req.query`, and `req.params`, paired with `.strict()` Zod schemas.
8. **How is Razorpay payment authenticity guaranteed?**
   - The server computes `HMAC-SHA256(orderId + '|' + paymentId, RAZORPAY_KEY_SECRET)` and compares it with `razorpay_signature` using constant-time `safeEqual` to prevent timing attacks.
9. **Why did you store JWTs in both `httpOnly` cookies and `localStorage`?**
   - `httpOnly` cookies protect against XSS, while `localStorage` + `Authorization: Bearer` supports split-origin SPA setups where third-party cookies may be blocked by browsers. The tradeoff is that `localStorage` is readable by JS if an XSS vulnerability existed.
10. **How does your app stay testable without a live MongoDB Atlas cluster?**
    - Backend integration tests (`npm test --prefix server`) spin up `mongodb-memory-server` per test suite (`tests/setup.js`), giving real Mongoose + GridFS behavior in CI/local runs.
11. **What happens if MongoDB is temporarily unavailable during local dev?**
    - `db.js` retries connection and falls back to `memoryStore` in non-production, while `gridfsService.js` falls back to Base64 data URLs. In production, `env.js` fails fast if `MONGO_URI` is missing.
12. **How do you handle accidental `/api/api/...` double prefixes from client config?**
    - `app.js` normalizes `^/api/api/` to `/api/` before routing, and `apiClient.js` normalizes `VITE_API_URL` trailing slashes.
13. **How do you keep PII out of server logs?**
    - The Pino logger (`server/src/utils/logger.js`) masks/redacts sensitive fields while preserving `X-Request-Id` correlation IDs.
14. **How do you ensure smooth UX on mobile for large React bundles?**
    - `AppRoutes.jsx` lazy-loads each page with `React.lazy` + `Suspense`, and `vite.config.js` splits heavy dependencies (`tesseract.js`, `jsqr`, `lucide-react`, `react`) into separate chunks.
15. **How would you prevent orphaned files in GridFS?**
    - `driverService.js` calls `deleteFilesFromRecord` on `deleteDriverByAdmin` and `cleanupReplacedMedia` whenever `photo`, `licensePhoto`, or `aadhaarPhoto` is updated.

### Hardest Technical Decision & Tradeoffs
- **Choosing MongoDB GridFS over S3/Cloudinary:**
  - *Pros:* Single database to manage/backup/delete, no extra vendor keys or CORS/bucket policies, atomic lifecycle cleanup with driver records.
  - *Cons:* Binary chunks consume MongoDB Atlas storage/RAM/bandwidth rather than a dedicated edge CDN, and streaming goes through the Node.js API server. At higher scale, migrating `gridfsService.js` behind an S3 + CloudFront adapter requires changing only that single service file.

### Scenario Answers
- **Duplicate Payment:** Enforce idempotency on `orderId`/`paymentId` using a unique index in a `Payment` collection and check whether the order is already `paid` before activating a driver's subscription.
- **Failed Webhook:** Razorpay retries webhooks automatically. Mount `express.raw({ type: 'application/json' })` on `/api/payment/webhook` so HMAC verifies the exact raw bytes, persist `x-razorpay-event-id` for idempotency, and use `/api/payment/verify` on checkout success as the primary synchronous path.
- **Leaked Token:** Shorten access token TTL (e.g., `15m`), rotate refresh tokens on use, and store a Redis/MongoDB `jti` revocation blocklist checked in `protect` middleware on logout or compromise.
- **Scaling to 10x Traffic:**
  1. Offload static/media delivery from GridFS to S3 + CloudFront CDN.
  2. Move `express-rate-limit` and OTP/session state from in-memory stores to Redis so multiple stateless Node instances can scale horizontally behind a load balancer.
  3. Add compound MongoDB indexes on `Driver` (`isApproved`, `driverType`, `location`) and read replicas for public driver listings.

### 60-Second Pitch
> "I built **Mana Drivers**, a full-stack driver-hiring and KYC verification marketplace using React 19, Vite, Tailwind, Express 5, and MongoDB. Car owners can filter verified drivers by locality and category, check OTP-verified reviews, and book rides. Drivers onboard through a self-service portal featuring browser-side Aadhaar/License OCR via Tesseract.js, magic-byte-validated document uploads stored in MongoDB GridFS, and Razorpay subscription checkout. Admins moderate applications with email 2FA, dynamic pricing, and audit-logged restore history. The codebase is backed by 104 backend integration tests and 33 frontend tests."

### 3-Minute Technical Walkthrough
1. **Frontend (`client/src`):** Explain `AppRoutes.jsx` lazy loading, `apiClient.js` Axios interceptors + `withCredentials`, `DriverPortal.jsx` client-side OCR + image cropping before `/api/drivers/upload-docs`, and `AdminPortal.jsx` 2FA + KYC modal.
2. **Backend (`server/src`):** Walk through `app.js` security pipeline (`helmet`, dynamic CORS, NoSQL key stripping, rate limiters) → Zod `validate` middleware → thin controllers → services (`driverService`, `gridfsService`, `razorpayService`).
3. **Storage & Auth:** Highlight `GridFSBucket` streaming (`GET /api/files/:id`) with magic-byte validation and automatic cleanup on driver delete/update, plus `protect`/`verifyDriverOwnership`/`protectAdmin` guards.
4. **Testing:** Mention `mongodb-memory-server` + Supertest (104 backend tests) and Vitest + RTL (33 frontend tests).

---

## Part 3: Quick Reference Card

- **Stack:** React 19 + Vite 8 + Tailwind v4 + Axios | Express 5 + Mongoose 9 + MongoDB GridFS + Zod 4 + JWT + Razorpay + Resend + MSG91
- **Core Endpoints:** `/api/health/*`, `/api/auth/{register,login,refresh,logout,me}`, `/api/drivers/{,upload-docs,login,register,:id/profile,:id/status,:id/subscribe,reviews}`, `/api/files/:id`, `/api/bookings`, `/api/payment/{key,order,verify,webhook}`, `/api/otp/{send,retry,verify}`, `/api/email/{send,template}`, `/api/pricing`, `/api/admin/*`
- **Auth Flow (5 bullets):**
  1. `POST /api/auth/login` (or `/api/admin/login` + `/verify-otp`, `/api/drivers/login`) verifies credentials.
  2. Server signs JWT access (`7d`) + refresh (`30d`) tokens with `JWT_SECRET`.
  3. Server sets `httpOnly` cookies and returns tokens in JSON; client stores in `localStorage`.
  4. `protect` / `protectAdmin` / `verifyDriverOwnership` verify Bearer header or cookie on protected routes.
  5. `POST /api/auth/refresh` renews access tokens; `POST /api/auth/logout` clears cookies and `localStorage`.
- **Razorpay Flow (5 bullets):**
  1. Client fetches public key from `GET /api/payment/key`.
  2. Client creates order via `POST /api/payment/order` (converts INR to paise).
  3. Razorpay Checkout modal collects payment and returns `order_id`, `payment_id`, `signature`.
  4. Client posts payload to `POST /api/payment/verify` for timing-safe HMAC-SHA256 verification.
  5. `POST /api/payment/webhook` verifies `x-razorpay-signature` for async Razorpay events.
- **Env Vars:** `PORT`, `NODE_ENV`, `CLIENT_URL`, `MONGO_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RESEND_API_KEY`, `MSG91_AUTH_KEY`, `VITE_API_URL`, `VITE_RAZORPAY_KEY_ID`
- **Deploy Commands:** Client `npm run build` (`dist`) | Server `npm install` & `npm start`

---

## Part 4: Deployment Quick Steps

### Vercel (Frontend)
1. Import repo in Vercel and set **Root Directory** to `client`.
2. Framework Preset: **Vite** | Build Command: `npm run build` | Output Directory: `dist`.
3. Add env vars: `VITE_API_URL=https://<render-app>.onrender.com/api` and `VITE_RAZORPAY_KEY_ID=<key>`.
4. Deploy (`client/vercel.json` automatically configures SPA rewrites and security headers).

### Render (Backend)
1. Create a **Web Service** in Render connected to the repo with **Root Directory** set to `server`.
2. Build Command: `npm install` | Start Command: `npm start` | Health Check Path: `/api/health/ready`.
3. Add all `server/.env` variables (`NODE_ENV=production`, `MONGO_URI`, 32+ char `JWT_SECRET`, `CLIENT_URL=https://<vercel-app>.vercel.app`, Razorpay/Resend/MSG91 keys).
4. Deploy and confirm `/api/health/ready` returns `200`.

### Connect & Test End-to-End
1. In Render, confirm `CLIENT_URL` matches your exact Vercel URL.
2. In Razorpay Dashboard → **Webhooks**, add `https://<render-app>.onrender.com/api/payment/webhook` with your `RAZORPAY_WEBHOOK_SECRET`.
3. Open the Vercel URL, test Driver Registration with a KYC image upload (verify `/api/files/:id` loads) and complete a Razorpay test-mode payment.
