# Mana Drivers (GoDrive26)

Verified personal car driver marketplace for Greater Hyderabad — connecting car owners with background-checked hourly, outstation, and permanent monthly drivers.

---

## How Frontend (`client/`) & Backend (`server/`) Connect

```text
Browser (React 19 + Vite in client/)
   │
   ├─ UI actions call functions in client/src/api/ (Axios client with cookies + JWT)
   │
   ▼  (Vite dev proxy /api -> http://127.0.0.1:5000, or VITE_API_URL in production)
Express 5 REST API (server/src/app.js & server/src/server.js)
   │
   ├─ Routes -> Validators (Zod) -> Middlewares (JWT / Rate Limit / IDOR) -> Controllers -> Services
   │
   ▼
MongoDB Atlas (Driver, Booking, User, Review, PricingSettings, AdminHistory)
   + Cloudinary (KYC/Avatar storage), Razorpay (Payments), Resend (Email/2FA), MSG91 (SMS OTP)
```

---

## Folder Layout

- `client/` — React + Vite web application (`src/api`, `components`, `pages`, `routes`, `context`, `data`, `utils`, `constants`)
- `server/` — Express 5 + Mongoose backend API (`src/config`, `controllers`, `models`, `routes`, `middlewares`, `validators`, `services`, `utils`)
- `scripts/dev.js` — Concurrent runner starting both `server` (`5000`) and `client` (`3000`)
- `docs/` — Reserved project documentation folder

---

## Running Locally

1. **Install dependencies** in both `client/` and `server/`:
   ```bash
   cd server && npm install
   cd ../client && npm install
   ```
2. **Configure environment files** using `.env.example` templates in `client/.env.example` and `server/.env.example`.
3. **Start both together** (from repo root) or individually:
   ```bash
   # Option A — Run both from project root
   node scripts/dev.js

   # Option B — Run separately in two terminals
   cd server && npm run dev
   cd client && npm run dev
   ```
4. **Run automated checks**:
   ```bash
   cd server && npm test && npm run lint
   cd client && npm run lint && npm test && npm run build
   ```

---

## Environment Variables Explained

### `client/.env` (see `client/.env.example`)
- `VITE_API_URL` — Base API path (`/api` in local Vite proxy mode, or deployed Render URL `https://.../api` on Vercel).
- `VITE_BACKEND_API_URL` — Dev server target used by Vite proxy (`http://127.0.0.1:5000`).
- `VITE_RAZORPAY_KEY_ID` — Public Razorpay Checkout key ID for driver plan payments.

### `server/.env` (see `server/.env.example`)
- `PORT` — Server listening port (`5000` local, assigned automatically on cloud hosts).
- `NODE_ENV` — `development`, `production`, or `test`.
- `LOG_LEVEL` — Pino log verbosity (`debug`, `info`, `silent`).
- `CLIENT_URL` — Allowed frontend origin(s) for strict CORS in production.
- `MONGO_URI` — MongoDB connection string (Atlas or local).
- `JWT_SECRET`, `JWT_EXPIRE`, `JWT_REFRESH_EXPIRE` — Token signing secret (32+ chars in prod) and lifetimes (`7d` / `30d`).
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_API_KEY` — Admin access configuration.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — Cloud storage for avatars and KYC documents.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` — Payment order creation and HMAC signature verification.
- `RESEND_API_KEY`, `RESEND_FROM_EMAIL` — Transactional emails and Admin 2FA OTP delivery.
- `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` — SMS OTP provider settings (uses safe in-memory sandbox in dev/test when omitted).
