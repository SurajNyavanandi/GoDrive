# Project Overview — Mana Drivers (GoDrive26)

> Complete beginner-friendly walkthrough of the project architecture, stack, folder structure, and deployment setup.

---

## 1. Project Name & Purpose
- **Name:** Mana Drivers (`GoDrive26`)
- **Purpose:** A hyper-local personal driver marketplace for Greater Hyderabad. Car owners browse background-verified drivers, preview transparent city/outstation/monthly fares, capture GPS or manual pickup addresses, book drivers, and leave OTP-verified reviews. Drivers onboard digitally with browser-side ID card cropping/OCR and manage subscriptions; Admins review KYC documents and manage platform pricing securely.

---

## 2. Project Type & Why
- **Type:** **DYNAMIC** Full-Stack Application (**React 19 + Express 5 + MongoDB**).
- **Why:** Drivers register dynamically with photo uploads, admins approve/reject/block accounts with audit undo snapshots, bookings persist with real-time duplicate protection, and Razorpay payments activate driver subscriptions in MongoDB.

---

## 3. Full Tech Stack & Purpose

### Frontend (`client/`)
- `react` & `react-dom` (`^19.2.8`) — Interactive UI components and modal state.
- `react-router-dom` (`^7.18.4`) — Multi-page SPA routing (`/`, `/driver/signup`, `/admin`, etc.).
- `axios` (`^1.20.0`) — Centralized HTTP client (`apiClient.js`) with cookies, tokens, and 401 refresh handling.
- `tesseract.js` (`^7.0.0`) & `jsqr` (`^1.4.0`) — Client-side OCR and QR code scanning for Aadhaar & Driving License photos.
- `lucide-react` (`^1.47.0`) — Clean SVG icons.
- `sonner` (`^2.0.8`) — Non-blocking toast alerts.
- `clsx` & `tailwind-merge` + `tailwindcss` — Utility CSS styling with class merging (`cn()`).
- `canvas-confetti` (`^1.9.4`) — Visual reward animation after payment completion.
- `vite`, `vitest`, `@testing-library/react`, `eslint` — Fast bundler, test suite, and static code checks.

### Backend (`server/`)
- `express` (`^5.2.1`) — REST API router and middleware pipeline.
- `mongoose` (`^9.12.1`) — Schema modeling, validation hooks, compound indexes, and connection pooling for MongoDB.
- `zod` (`^4.6.7`) — Strict input and `.env` schema validation (`.strict()` blocks extra injected fields).
- `jsonwebtoken` (`^9.0.3`) & `bcryptjs` (`^3.0.3`) — Stateless JWT sessions and salted password hashing.
- `helmet`, `cors`, `compression`, `express-rate-limit` — HTTP security headers, origin controls, gzip shrinking, and anti-abuse throttling.
- `multer` (`^2.5.0`) & MongoDB `GridFSBucket` — In-memory upload validation (binary Magic Bytes) and persistent GridFS media storage.
- `resend` (`^6.41.0`) & `pino` (`^9.6.0`) — Transactional/2FA emails and PII-masked JSON server logs.
- `dotenv` (`^18.0.1`) — Environment config loader.
- `supertest` & `mongodb-memory-server` — Full HTTP + database integration tests.

---

## 4. Where Data Is Stored
- **MongoDB Atlas / Local MongoDB (`server/src/models/`):**
  - `Drivers` (KYC profiles, approval state, ratings, subscription expiry)
  - `Bookings` (customer bookings + 2-minute duplicate index)
  - `Users` (hashed passwords, roles, Admin 2FA OTP lockout fields)
  - `Reviews` (OTP-verified ratings & comments)
  - `PricingSettings` (dynamic fare & plan pricing)
  - `AdminHistory` (audit log + `previousState` restore snapshots)
- **MongoDB GridFS (`uploads.files` / `uploads.chunks`):** Driver profile photos and Aadhaar/License images served via `GET /api/files/:id`.
- **Browser Storage:** Auth tokens (`localStorage` + `HttpOnly` cookies) and marketing UTM attribution tags (`sessionStorage`).

---

## 5. Folder Structure Explained

```text
GoDrive26/
├── client/                  # React + Vite frontend
│   ├── public/              # Static assets (favicon, robots, sitemap)
│   ├── src/
│   │   ├── api/             # Axios instance (apiClient.js), REST endpoints (index.js), geocode helper (locationApi.js)
│   │   ├── assets/          # Global stylesheet (index.css)
│   │   ├── components/
│   │   │   ├── common/      # Reusable atoms & cropper (Button, Badge, DocumentCropper, SearchableSelect, etc.)
│   │   │   └── layout/      # Navbar.jsx & Footer.jsx
│   │   ├── pages/           # One wrapper file per route
│   │   ├── routes/          # AppRoutes.jsx with React.lazy splitting
│   │   ├── context/         # AuthContext session provider
│   │   ├── hooks/           # Custom React hooks (.gitkeep)
│   │   ├── data/            # Hyderabad locality/zone lists (hyderabadLocalities.js)
│   │   ├── utils/           # Pure browser helpers (OCR scanner, image compressor, fare math, validators)
│   │   ├── constants/       # Fixed app config and route paths
│   │   └── tests/           # Vitest frontend test suite (33 tests)
│   ├── vite.config.js       # Vite build chunks & /api dev proxy
│   ├── .env.example         # Frontend environment variable template
│   └── INTERVIEW.md         # Frontend screen-share interview guide
├── server/                  # Express 5 backend API
│   ├── src/
│   │   ├── config/          # DB connection (db.js), Zod env checks (env.js), constants
│   │   ├── controllers/     # Thin HTTP handlers
│   │   ├── models/          # Mongoose schemas & indexes
│   │   ├── routes/          # Express route definitions
│   │   ├── middlewares/     # JWT/Admin/IDOR auth, rate limiter, Zod validation
│   │   ├── validators/      # Strict Zod payload schemas
│   │   ├── services/        # Business logic, DB queries & Razorpay/GridFS/Resend/MSG91
│   │   ├── utils/           # Error handler, PII-masked Pino logger, Magic Byte upload guard, crypto helpers
│   │   ├── app.js           # Express middleware & route wiring
│   │   └── server.js        # Database boot, HTTP bind, graceful shutdown
│   ├── tests/               # Node test runner + supertest integration tests (97 tests)
│   ├── .env.example         # Backend environment variable template
│   └── INTERVIEW.md         # Backend screen-share interview guide
├── docs/                    # Additional project docs (.gitkeep)
├── scripts/dev.js           # Runs server + client together locally
├── README.md                # Quick architecture & setup guide
├── PROJECT_OVERVIEW.md      # Beginner full-project overview
└── .gitignore               # Ignores node_modules, dist, .env, logs
```

---

## 6. Setup Steps

1. Clone repo and copy `server/.env.example` -> `server/.env` and `client/.env.example` -> `client/.env`.
2. Fill in `MONGO_URI`, `JWT_SECRET`, and integration keys (`CLOUDINARY_*`, `RAZORPAY_*`, `RESEND_*`).
3. Install dependencies in `server/` and `client/` (`npm install`).
4. Optionally seed initial pricing and admin user: `cd server && npm run seed`.
5. Run `node scripts/dev.js` from the root (opens Client on `http://localhost:3000` proxying `/api` to Server on `http://localhost:5000`).

---

## 7. Deployment Options

- **Split Cloud (Recommended — Vercel + Render + Atlas):**
  - Deploy `client/` to **Vercel** (set Root Directory = `client`, Build Command = `npm run build`, Output Directory = `dist`, set `VITE_API_URL=https://<your-render-api>.onrender.com/api`). `client/vercel.json` handles SPA rewrites and asset caching headers.
  - Deploy `server/` to **Render** (set Root Directory = `server`, Build Command = `npm install`, Start Command = `npm start`, set `CLIENT_URL=https://<your-vercel-app>.vercel.app`, `NODE_ENV=production`, `MONGO_URI`, and 32+ char `JWT_SECRET`).
- **Docker Container:** `server/Dockerfile` builds a lightweight Node 22 Alpine container running `node src/server.js` with a built-in `/health` check.
