# PROJECT: Mana Drivers (GoDrive) — Full-Stack MERN Platform

> **Production-ready, high-performance web platform connecting car owners with professional, background-verified private drivers across Hyderabad with 30-minute doorstep arrival, zero platform commission on rides, and transparent association-standard pricing.**

---

## 1. Project Overview

**Mana Drivers (GoDrive)** is a modern Full-Stack MERN (MongoDB, Express, React, Node.js) web application designed specifically for Hyderabad's metropolitan car owner community. The platform streamlines private car driver hiring across three core service models:

1. **City Hourly / Temporary Duties**: Flexible short-term driver bookings (4, 6, or 8 hours) with standard base fares and transparent night surcharges for trips past 10:00 PM.
2. **Outstation Trips**: Single-day or multi-day intrastate and interstate round-trips with flat daily pricing and driver meal allowances.
3. **Monthly / Permanent Drivers**: Dedicated monthly drivers for daily office commutes, family chores, and luxury vehicle handling across 4-hour, 8-hour, 10-hour, and 12-hour shifts.

### Core Value Propositions & Architectural Pillars

* **100% Dynamic Data (Zero Dummy/Mock Fallbacks)**: All displayed drivers, customer ratings, booking histories, and pricing tiers are queried directly from MongoDB Atlas / local MongoDB collections. If zero drivers are available in a locality, a responsive and clean empty-state UI is rendered.
* **Direct Driver Payment (0% Ride Commission)**: Car owners pay the driver directly at the end of the trip via cash or UPI. Drivers retain 100% of their trip earnings.
* **Driver Subscription Model**: Drivers gain access to customer booking requests via flexible low-cost subscription plans (Free 90-day trial, Freelance ₹49/month, Permanent ₹99/month, Combination ₹149/month) processed through Razorpay.
* **Two-Factor Authentication (2FA) Admin Portal**: Super-admin authentication is secured by a two-step verification mechanism featuring cryptographically generated 6-digit numeric OTPs dispatched via the Resend API to the administrator's authorized Gmail account.
* **Sub-100ms Database Performance**: Fully indexed MongoDB collections (single & compound indexes on status, creation dates, driver IDs, and booking dates) paired with parallel aggregation pipelines (`Promise.all()`) and Mongoose lean projections.
* **KYC & Review Integrity**: Drivers upload Aadhaar cards, driver licenses, and profile photos via Multer/Cloudinary. Reviews cannot be falsified: customers must provide a private 4-digit verification OTP issued specifically for the driver's trip.

---

## 2. Full Technology Stack

### Frontend Ecosystem
* **Core Framework**: React 19 (`v19.2.8`), React DOM (`v19.2.8`)
* **Build System & Dev Server**: Vite 8 (`v8.3.0`) with `@vitejs/plugin-react` (`v6.1.1`)
* **Styling & Design System**: Tailwind CSS v4 (`v4.3.3`) via `@tailwindcss/vite` (`v4.3.3`)
* **Client Routing**: React Router DOM v7 (`v7.18.4`) with code-split `React.lazy()` and `Suspense`
* **3D Visualizations & Canvas**: Three.js (`v0.186.1`), React Three Fiber (`@react-three/fiber` `v9.8.1`), React Three Drei (`@react-three/drei` `v10.7.9`)
* **Data Fetching & Caching**: TanStack React Query (`v5.103.1`), Axios (`v1.20.0`)
* **Form Management & Schema Validation**: React Hook Form (`v7.88.0`), Zod (`v4.6.5`), `@hookform/resolvers` (`v5.9.1`)
* **Notifications & Feedback**: Sonner (`v2.0.8`) toast engine, Canvas Confetti (`v1.9.4`)
* **Icons & UI Utilities**: Lucide React (`v1.47.0`), clsx (`v2.1.1`), tailwind-merge (`v3.7.0`), date-fns (`v4.4.0`)
* **Observability**: `@sentry/react` (`v11.7.0`)
* **Frontend Testing**: Vitest (`v5.1.0`), `@testing-library/react` (`v16.3.3`), `@testing-library/jest-dom` (`v7.0.1`), JSDOM (`v29.1.1`), `punycode` (`v2.3.1`)

### Backend Ecosystem
* **Runtime**: Node.js (`>=20.0.0` / v24+ compatible)
* **Web Framework**: Express 5 (`v5.2.1`)
* **Database & ODM**: MongoDB (Atlas / Community Server `v7.0+`), Mongoose (`v9.12.1`)
* **Security & Hardening**:
  * Helmet (`v8.3.0`): HTTP security headers with customized Permissions-Policy for Razorpay Checkout
  * CORS (`v2.8.6`): Dynamically mapped origins supporting multi-domain production environments and local proxies
  * Express Rate Limit (`v8.7.0`): Dedicated limiters for general browsing, authentication attempts, and OTP dispatches
  * Custom NoSQL Injection Filter: Recursive stripping of `$` and `.` MongoDB operator keys from incoming payloads
  * Body Parser Limit: `10mb` explicit payload cap (`express.json({ limit: '10mb' })` and `express.urlencoded({ limit: '10mb', extended: true })`) to avoid `413 Payload Too Large` on document uploads
* **Authentication & Cryptography**:
  * JSON Web Token (`jsonwebtoken` `v9.0.3`): HS256 signed access tokens with custom expiration (`7d`)
  * Password Hashing: `bcryptjs` (`v3.0.3`) with 12 salt rounds
  * Secure Randomness: Native Node.js `crypto.randomInt` and `crypto.createHash('sha256')` for OTP security
* **Validation**: Zod (`v4.6.7`) schema validation middleware across `body`, `query`, and `params`
* **Performance & Utilities**:
  * Compression (`compression` `v1.8.2`): Gzip response compression with 1KB threshold
  * Logging: Pino (`v9.6.0`) structured JSON logger with ISO timestamping
  * File Upload Handling: Multer (`v2.5.0`) with disk storage and memory buffering
* **Third-Party APIs & Services**:
  * **Resend API**: Transactional HTML email service for Admin 2FA OTP login
  * **Razorpay**: Payment gateway for driver subscription renewals and webhook verification
  * **MSG91**: High-throughput transactional SMS gateway for mobile OTP and booking alerts
  * **Cloudinary**: Cloud-based storage for driver KYC licenses, Aadhaar proofs, and profile photos
* **Backend Testing**: Node.js Native Test Runner (`node --test`), Supertest (`v7.3.2`), `mongodb-memory-server` (`v11.3.0`)

---

## 3. High-Level Architecture & Request Flow

```mermaid
flowchart TD
    subgraph Client["Client Tier (Frontend - React 19 + Vite @ Port 3000)"]
        UI["Customer UI / Driver Portal / Admin Dashboard"]
        Axios["Axios API Client (/api with Bearer Auth Interceptor)"]
        UI --> Axios
    end

    subgraph Gateway["Vite Reverse Proxy / Reverse Proxy Tier"]
        Axios -->|/api/* Requests| Proxy["Proxy Server / Port Forwarder"]
    end

    subgraph Server["Backend Tier (Express 5 @ Port 5000)"]
        Proxy --> Middleware["Security & Rate Limiting Middlewares\n(Helmet, CORS, Compression, General Limiter, NoSQL Sanitizer)"]
        Middleware --> Router["API Router (/api)"]

        Router --> AuthR["/api/auth (Customer / Admin Auth)"]
        Router --> DriverR["/api/drivers (Driver Onboarding & Public Roster)"]
        Router --> AdminR["/api/admin (Protected Roster, Stats, 2FA OTP, Pricing)"]
        Router --> BookingR["/api/bookings (Trip Booking Flow)"]
        Router --> OtpR["/api/otp (MSG91 SMS Verification)"]
        Router --> PayR["/api/payment (Razorpay Subscriptions)"]
        Router --> HealthR["/api/health (Liveness & Readiness Probes)"]

        AuthR & DriverR & AdminR & BookingR & OtpR & PayR --> Services["Business Logic Service Layer\n(adminService, driverService, bookingService, authService, etc.)"]
        Services --> Mongoose["Mongoose Models & Connection Pool"]
    end

    subgraph Persistence["Data Tier"]
        Mongoose --> MongoDB[("MongoDB Atlas / Local DB\n(godrive_dev / manadrivers_db)")]
    end

    subgraph Integrations["External Services Tier"]
        Services -->|2FA Admin OTP Emails| Resend["Resend Email API"]
        Services -->|SMS OTP & Booking Alerts| MSG91["MSG91 Gateway"]
        Services -->|Subscription Orders & Webhooks| Razorpay["Razorpay API"]
        Services -->|KYC Documents & Photos| Cloudinary["Cloudinary Storage"]
    end
```

---

## 4. Frontend Architecture & Implementation

### 4.1 Folder Organization (`frontend/src/`)
```
frontend/src/
├── assets/                  # Static visual assets (hero images, logos, vector icons)
├── components/              # Modular UI components & page sections
│   ├── common/              # Reusable design atoms (Button, Input, Card, Modal, Badge, ErrorBoundary)
│   ├── AdminPortal.jsx      # Admin login, 2FA OTP screen, driver roster, pricing, and audit log
│   ├── BookingModal.jsx     # Customer trip booking wizard with live pricing calculations
│   ├── CustomerView.jsx     # Homepage driver roster, service filtering, and testimonials
│   ├── DriverPortal.jsx     # Driver onboarding, KYC uploads, subscription plans, duty status toggle
│   ├── Header.jsx           # Global sticky navigation with role switcher & bookings sheet trigger
│   ├── Footer.jsx           # Platform footer, legal notices, phone support, and quick links
│   ├── HeroDriver3D.jsx     # Interactive Three.js / React Three Fiber 3D hero canvas
│   ├── MyBookingsSheet.jsx  # Slide-over drawer displaying customer active/past trips
│   ├── ReviewModal.jsx      # OTP-gated driver review submission dialog
│   └── SEO.jsx              # Dynamic document title, meta descriptions, and OpenGraph tags
├── context/                 # React Context providers (AuthContext for user state)
├── hooks/                   # Custom React hooks (useAuth, useLocalStorage, useRazorpay, useFetch)
├── pages/                   # Route-level view wrappers loaded via React.lazy()
│   ├── HomePage.jsx
│   ├── DriverPortalPage.jsx
│   ├── AdminPortalPage.jsx
│   ├── BookingSuccessPage.jsx
│   ├── DriverSuccessPage.jsx
│   └── NotFoundPage.jsx
├── routes/                  # Client-side router definition (AppRoutes.jsx)
├── services/                # Base Axios client instance with response interceptors (api.js)
├── styles/ & index.css      # Tailwind v4 configuration, color tokens, and custom scrollbars
├── tests/                   # Component and integration test suites (Vitest + Testing Library)
└── utils/                   # Business logic utilities (pricingEngine, imageCompressor, locationHelper)
```

### 4.2 Client-Side Routing (`AppRoutes.jsx`)
The application uses React Router DOM v7 with code-split views wrapped in `Suspense`:
* `/` : `HomePage` (Customer discovery, service highlights, verified driver roster)
* `/hourly`, `/city` : `HomePage` with City Duty pre-selected
* `/outstation` : `HomePage` with Outstation pre-selected
* `/monthly`, `/permanent` : `HomePage` with Monthly Commute pre-selected
* `/driver`, `/apply`, `/driver/signup` : `DriverPortalPage` (Driver registration & self-service)
* `/driver/success` : `DriverSuccessPage` (Post-registration confirmation)
* `/booking-success` : `BookingSuccessPage` (Booking confirmation with driver assignment details)
* `/admin` : `AdminPortalPage` (Secure Admin Dashboard)
* `*` : `NotFoundPage` (404 error page with accessible navigation back to home)

### 4.3 State Management & Auth Flow
1. **Global Auth State (`AuthContext.jsx`)**:
   * Tracks authenticated user object, bearer token, and loading status.
   * Intercepts `401 Unauthorized` events globally via `auth:unauthorized` window dispatch to clear stored tokens (`mana_admin_token`, `vt_auth_token`) and trigger seamless session redirects.
2. **Local Storage Synchronization**:
   * Storing JWT access tokens under standardized storage keys (`mana_admin_token`, `vt_auth_token`).
   * Bookings and preferred search locations cached locally via `useLocalStorage` for offline resilience.
3. **Admin 2FA Authentication Flow in `AdminPortal.jsx`**:
   * **State `authMode === 'login'`**: Admin enters email and password -> calls `adminLoginApi()`.
   * Backend returns `{ requireOtp: true, message: 'OTP sent to your email' }`.
   * **State `authMode === 'otp_verify'`**: Admin enters the 6-digit code -> calls `verifyAdminOtpApi({ email, otp })`.
   * On success, sets `adminToken` in localStorage and mounts the secure dashboard.
   * Includes rate-limited resend trigger (`resendAdminOtpApi(email)`).

### 4.4 Association-Standard Pricing Engine (`pricingEngine.js`)
The pricing engine computes accurate trip charges on both client and server:
* **Temporary / City Duty**:
  * Allowed Durations: Strictly 4, 6, or 8 hours.
  * Base Rate: ₹700 for the initial 4 hours.
  * Additional Hours: ₹100/hr (6 hrs = ₹900, 8 hrs = ₹1,100).
  * Night Surcharge: ₹150/hr for duty hours running between 10:00 PM and 6:00 AM.
* **Outstation Duty**:
  * Single Day (Return by midnight): Flat ₹2,000 + food expenses.
  * Multi-Day or Interstate: ₹2,500/day + food & night room accommodation.
* **Monthly Personal Driver**:
  * Standard 8-Hour Daily Shift: ₹25,000/month.
  * Extended 10-Hour Daily Shift: ₹28,000/month.
  * Premium 12-Hour Daily Shift: ₹30,000/month.

### 4.5 Styling & Design System
* Built on **Tailwind CSS v4** utilizing modern CSS variables:
  * Brand Primary: `--accent-orange: #ff5500;` (Hover: `#e04b00;`)
  * Canvas Neutral: `--bg-canvas: #faf9f6;`
  * Typography: Inter (`--font-sans`), SF Mono (`--font-mono`)
* **Apple-Style 3D Perspective**: Custom CSS classes (`.perspective-1000`, `.preserve-3d`) paired with dynamic hover tilt on driver showcase cards.
* **Responsive Loading Skeletons**: CSS pulse animations for driver roster and admin tables to guarantee zero cumulative layout shifts (CLS).

---

## 5. Backend Architecture & API Specifications

### 5.1 Architecture Patterns
The backend is structured around a modular **Controller-Service-Repository** pattern:
* **Entry Point (`server.js`)**: Initializes Express, connects MongoDB with connection pooling, sets up security middleware, registers routes, and binds the global error handler.
* **Config (`config/`)**: Environment validation (`env.js` with Zod), constants (`constants.js`), and database configuration (`db.js`).
* **Controllers (`controllers/`)**: Handle HTTP request extraction, call respective services, and format standardized responses (`apiResponse.js`).
* **Services (`services/`)**: Encapsulate all database operations, external integrations, hashing, OTP generation, and business logic.
* **Middleware (`middlewares/`)**: Role-based access control (`authMiddleware.js`), rate limiting (`rateLimiter.js`), and Zod request schema validation (`validateMiddleware.js`).
* **Validators (`validators/`)**: Strongly typed Zod schemas enforcing strict validation on request body, query params, and route parameters.

### 5.2 Complete API Route Directory

#### 1. Public Health & Observability (`/api/health`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Full system health, uptime, environment, and MongoDB connection status |
| `GET` | `/api/health/live` | Public | Kubernetes / Render liveness probe |
| `GET` | `/api/health/ready` | Public | Readiness probe (verifies database read/write capability) |

#### 2. Authentication & User Management (`/api/auth`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public (Rate Limited) | Register a new customer account |
| `POST` | `/api/auth/login` | Public (Rate Limited) | Authenticate user via email & password (returns JWT & refresh token) |
| `POST` | `/api/auth/refresh` | Public (Rate Limited) | Exchange refresh token for a new access token |
| `POST` | `/api/auth/logout` | Public | Invalidate auth session |
| `GET` | `/api/auth/me` | User / Admin | Retrieve current authenticated user profile |

#### 3. Public & Self-Service Driver Endpoints (`/api/drivers`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/drivers` | Public | Get approved, active drivers with pagination & category filters |
| `POST` | `/api/drivers/upload-docs` | Public | Multipart upload for Aadhaar, Driving License, and Driver Photo (max 5MB) |
| `POST` | `/api/drivers/register` | Public (Rate Limited) | Submit new driver onboarding profile with KYC document URLs |
| `POST` | `/api/drivers/login` | Public (Rate Limited) | Authenticate driver via registered phone number & SMS OTP |
| `PUT` | `/api/drivers/:id/profile` | Driver Self | Update personal details, hourly rate, and experience |
| `PATCH` | `/api/drivers/:id/status` | Driver Self | Toggle driver availability (`Available`, `Busy`, `Offline`) |
| `POST` | `/api/drivers/:id/subscribe` | Driver Self | Initiate or renew driver subscription plan |
| `GET` | `/api/drivers/reviews` | Public | Fetch paginated verified customer reviews |
| `POST` | `/api/drivers/reviews` | Public | Submit review verified against driver's private 4-digit `reviewOtp` |

#### 4. Admin Management & 2FA (`/api/admin`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/admin/login` | Public (Rate Limited) | Step 1: Validate email & password, dispatch 6-digit OTP via Resend |
| `POST` | `/api/admin/verify-otp` | Public (Rate Limited) | Step 2: Validate 6-digit OTP, issue signed Admin JWT token |
| `POST` | `/api/admin/resend-otp` | Public (Rate Limited) | Re-dispatch fresh OTP to admin Gmail (max 3 per 15 mins) |
| `GET` | `/api/admin/stats` | Admin Only | Optimized parallel aggregation for total drivers, revenue, and bookings |
| `GET` | `/api/admin/drivers` | Admin Only | Full driver roster (including pending, approved, and blocked drivers) |
| `POST` | `/api/admin/drivers` | Admin Only | Directly create and approve a new driver profile |
| `PUT` | `/api/admin/drivers/:id` | Admin Only | Modify driver records |
| `DELETE` | `/api/admin/drivers/:id` | Admin Only | Remove driver from active directory |
| `PUT` | `/api/admin/drivers/:id/approve` | Admin Only | Approve pending driver application |
| `PUT` | `/api/admin/drivers/:id/reject` | Admin Only | Reject driver application with audit reason |
| `PUT` | `/api/admin/drivers/:id/block` | Admin Only | Block driver from accepting bookings |
| `PUT` | `/api/admin/drivers/:id/unblock` | Admin Only | Restore blocked driver to Available |
| `PUT` | `/api/admin/drivers/:id/subscription` | Admin Only | Manually extend driver subscription days |
| `POST` | `/api/admin/drivers/restore` | Admin Only | Restore soft-deleted driver profile |
| `GET` | `/api/admin/pricing` | Public / Admin | Fetch current association pricing settings |
| `PUT` | `/api/admin/pricing` | Admin Only | Update city fares, outstation rates, or monthly salary baselines |
| `GET` | `/api/admin/bookings` | Admin Only | View all platform bookings with status filtering |
| `GET` | `/api/admin/history` | Admin Only | Retrieve administrative action audit trail |

#### 5. Bookings (`/api/bookings`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/bookings` | Public | Create new driver booking with validated duty type & address |
| `GET` | `/api/bookings` | Public / Filtered | Query customer bookings by phone number |

#### 6. OTP & Communications (`/api/otp` & `/api/email`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/otp/send` | Public (Rate Limited) | Generate & dispatch SMS OTP via MSG91 |
| `POST` | `/api/otp/retry` | Public (Rate Limited) | Resend mobile SMS OTP |
| `POST` | `/api/otp/verify` | Public (Rate Limited) | Verify mobile OTP code |
| `POST` | `/api/email/send` | Admin Only | Dispatch custom transactional email via Resend |
| `POST` | `/api/email/template` | Admin Only | Dispatch pre-formatted template email |

#### 7. Payments (`/api/payment`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/payment/key` | Public | Retrieve public Razorpay Key ID |
| `POST` | `/api/payment/order` | Public | Create new Razorpay order for driver subscription |
| `POST` | `/api/payment/verify` | Public | Verify Razorpay HMAC-SHA256 signature and activate subscription |
| `POST` | `/api/payment/webhook` | Public | Razorpay webhook listener for asynchronous payment settlement |

---

## 6. Database Models & Schema Specifications

The MongoDB database (`godrive_dev` / `manadrivers_db`) utilizes 6 primary Mongoose schemas:

### 1. `Driver` Collection (`backend/models/Driver.js`)
* `id` (String, unique, indexed): Unique slug ID (e.g., `drv-1795245288182`).
* `name`, `phone` (indexed), `rawPhone` (indexed), `languages`, `location` (indexed).
* `driverType` (Enum: `'freelance'`, `'permanent'`, `'combined'`).
* `hourlyRate`, `monthlySalary`, `experience`, `rating`, `trips`.
* `photo`, `licensePhoto`, `aadhaarPhoto` (Cloudinary URLs or verified sandbox paths).
* `licenseNo`, `aadhaarNo` (indexed for identity uniqueness).
* `status` (Enum: `'Available'`, `'Busy'`, `'Offline'`, `'Blocked'`).
* `isApproved` (Boolean, indexed): Admin approval flag.
* `reviewOtp` (String, selected: false): Secret 4-digit code issued for customer feedback.
* **Performance Indexes**:
  * Compound: `{ isApproved: 1, status: 1, rating: -1, trips: -1 }` (Public discovery)
  * Compound: `{ isApproved: 1, createdAt: -1 }` (Admin onboarding triage)
  * Compound: `{ driverType: 1, isApproved: 1 }`, `{ isApproved: 1, location: 1 }`

### 2. `Booking` Collection (`backend/models/Booking.js`)
* `id` (String, unique): Formatted booking ID (e.g., `BK-89421`).
* `driverId` (String, indexed), `driverName`, `driverPhone`.
* `customerName`, `customerPhone` (indexed).
* `pickupAddress`, `pickupLocation`, `coords`, `mapsUrl`.
* `dutyCategory` (`'hourly'`, `'outstation'`, `'monthly'`), `hours`, `totalCost`.
* `bookingDate`, `bookingTime`, `passengerNotes`.
* `status` (Enum: `'Confirmed'`, `'In Progress'`, `'Completed'`, `'Cancelled'`).
* **Performance Indexes**:
  * Compound: `{ driverId: 1, customerPhone: 1, createdAt: -1 }`
  * Compound: `{ driverId: 1, status: 1, createdAt: -1 }`
  * Compound: `{ status: 1, bookingDate: 1 }`

### 3. `User` Collection (`backend/models/User.js`)
* `name`, `email` (unique, lowercase), `password` (bcrypt hashed, `select: false`).
* `role` (Enum: `'user'`, `'admin'`).
* `phone` (sparse, unique).
* **Admin 2FA OTP Fields**:
  * `adminOtp` (SHA-256 hashed code, `select: false`).
  * `adminOtpExpire` (Date, 10-minute validity).
  * `adminOtpAttempts` (Failed attempt counter, lockout threshold = 5).
  * `adminOtpResends` (Resend counter, maximum 3 per window).
  * `adminOtpFirstSentAt` (Window timestamp tracking).

### 4. `PricingSettings` Collection (`backend/models/PricingSettings.js`)
* Singleton configuration document (`key: 'global_pricing'`).
* City Duty parameters: `cityBaseHours` (4), `cityBaseFare` (700), `cityExtraHourlyRate` (100), `nightSurchargePerHour` (150).
* Outstation parameters: `outstationFlatRate` (2000), `outstationInterstateRate` (2500).
* Monthly parameters: `monthly8hSalary` (25000), `monthly10hSalary` (28000), `monthly12hSalary` (30000).
* Driver Subscriptions: `freelanceSubscriptionPrice` (49), `permanentSubscriptionPrice` (99), `combinationSubscriptionPrice` (149).

### 5. `Review` Collection (`backend/models/Review.js`)
* `id` (String, unique), `driverId` (indexed), `driverName`, `author`, `carAndArea`, `tripType`.
* `rating` (Number, 1 to 5), `title`, `quote`.
* `verifiedByOtp` (Boolean): Flag proving review was verified with driver OTP.

### 6. `AdminHistory` Collection (`backend/models/AdminHistory.js`)
* Full audit trail logging admin actions:
* `actionType` (e.g., `'ADMIN_LOGIN_2FA'`, `'APPROVE_DRIVER'`, `'UPDATE_PRICING'`, `'BLOCK_DRIVER'`).
* `targetType` (`'DRIVER'`, `'PRICING'`, `'BOOKING'`, `'SYSTEM'`, `'USER'`).
* `targetId`, `targetName`, `details`, `previousState`, `timestamp`.

---

## 7. Environment Variables Reference

### Backend Configuration (`backend/.env`)

```env
# Server & Runtime
PORT=5000                                          # Backend API port
NODE_ENV=development                              # 'development' | 'production' | 'test'
LOG_LEVEL=debug                                   # 'fatal' | 'error' | 'warn' | 'info' | 'debug'

# CORS Origins (Use * for local development; comma-separated URLs in production)
CLIENT_URL=http://localhost:3000

# MongoDB Connection String
MONGO_URI=mongodb://127.0.0.1:27017/godrive_dev

# JWT Authentication
JWT_SECRET=dev_jwt_secret_mana_drivers_local_only_32chars_test_key_12345
JWT_EXPIRE=7d
JWT_REFRESH_EXPIRE=30d

# Super Admin Credentials & API Keys
ADMIN_EMAIL=kanusuraj15@gmail.com,kanukulashekhar15@gmail.com
ADMIN_PASSWORD=Admin@123456
ADMIN_API_KEY=dev_admin_api_key_test_12345

# Cloudinary Media Storage (Driver KYC & Photos)
CLOUDINARY_CLOUD_NAME=dummy_cloud
CLOUDINARY_API_KEY=dummy_api_key
CLOUDINARY_API_SECRET=dummy_api_secret

# Razorpay Payment Gateway
RAZORPAY_KEY_ID=rzp_test_dummy1234567890
RAZORPAY_KEY_SECRET=dummy_secret_1234567890
RAZORPAY_WEBHOOK_SECRET=dummy_webhook_secret_12345

# Resend Transactional Email (Admin 2FA OTP)
RESEND_API_KEY=re_dummy_test_api_key
RESEND_FROM_EMAIL=support@manadrivers.com

# MSG91 SMS Service (Customer & Driver Mobile OTP)
MSG91_AUTH_KEY=dummy_msg91_auth_key
MSG91_TEMPLATE_ID=dummy_template_id
```

### Frontend Configuration (`frontend/.env`)

```env
# Backend API Base URL (/api uses Vite reverse proxy; or direct http://localhost:5000)
VITE_API_URL=/api
VITE_BACKEND_API_URL=http://localhost:5000

# Public Razorpay Test Key ID
VITE_RAZORPAY_KEY_ID=rzp_test_dummy1234567890
```

---

## 8. Setup and Installation

### Prerequisites
* **Node.js**: Version `20.0.0` or higher (`v24+` recommended).
* **NPM**: Version `10.0.0` or higher.
* **MongoDB**: A running local MongoDB instance on port `27017` or a MongoDB Atlas connection URI.

### Step 1: Clone Repository
```bash
git clone https://github.com/your-username/godrive.git
cd godrive
```

### Step 2: Install Backend Dependencies
```bash
cd backend
npm install
```

### Step 3: Install Frontend Dependencies
```bash
cd ../frontend
npm install
```

### Step 4: Configure Environment Files
1. Copy or create `backend/.env` according to the [Backend Configuration](#backend-configuration-backendenv) section.
2. Copy or create `frontend/.env` according to the [Frontend Configuration](#frontend-configuration-frontendenv) section.

### Step 5: (Optional) Seed Initial Database Records
To seed verified Hyderabad drivers, default pricing settings, and reviews:
```bash
cd ../backend
npm run seed
```

---

## 9. How to Run

### Method 1: Unified Dev Runner (Recommended)
Start both backend (port 5000) and frontend (port 3000) simultaneously using the custom runner:

```bash
# From the repository root:
node scripts/dev.js

# Or from the frontend directory:
npm run dev
```

* **Frontend Application**: [http://localhost:3000](http://localhost:3000)
* **Backend API Base**: [http://localhost:5000](http://localhost:5000)
* **API Health Check**: [http://localhost:5000/api/health](http://localhost:5000/api/health)
* **Admin Portal**: [http://localhost:3000/admin](http://localhost:3000/admin)

### Method 2: Running Independently

#### Terminal 1 — Backend:
```bash
cd backend
npm run dev
```

#### Terminal 2 — Frontend:
```bash
cd frontend
npm run dev
```

---

## 10. Automated Testing & Verification

The project includes automated test coverage for all backend endpoints and frontend components:

### Run Backend Tests
Tests verify RBAC, JWT validation, Resend 2FA OTP flow, rate limiters, Razorpay webhook validation, payload limits, and sub-100ms database aggregations:
```bash
cd backend
npm test
```
*Executes `node --test --test-concurrency=1 tests/*.test.js` (97/97 tests).*

### Run Frontend Tests
Tests verify component rendering, booking wizard interactions, OTP review submissions, and routing:
```bash
cd frontend
npm test
```
*Executes `vitest run` (24/24 tests).*

---

## 11. Complete Repository Folder Structure

```
GoDrive26/
├── backend/
│   ├── config/
│   │   ├── constants.js          # Centralized pricing, zones, and pagination constants
│   │   ├── db.js                 # MongoDB connection with connection pooling
│   │   └── env.js                # Zod environment variable validation
│   ├── controllers/
│   │   ├── adminController.js    # Admin login, 2FA OTP verification, and roster management
│   │   ├── authController.js     # User registration, JWT login, and token refresh
│   │   ├── bookingController.js  # Booking creation and customer booking queries
│   │   ├── driverController.js   # Public driver roster, registration, and KYC uploads
│   │   ├── emailController.js    # Resend email triggers
│   │   ├── healthController.js   # Uptime and readiness probes
│   │   ├── otpController.js      # MSG91 SMS OTP handling
│   │   └── paymentController.js  # Razorpay order generation and webhook processing
│   ├── middlewares/
│   │   ├── authMiddleware.js     # Bearer token verification and RBAC checks
│   │   ├── rateLimiter.js        # IP rate limiting (General, Auth, OTP)
│   │   └── validateMiddleware.js # Zod schema validation middleware
│   ├── models/
│   │   ├── AdminHistory.js       # Admin action audit trail schema
│   │   ├── Booking.js            # Customer trip booking schema with compound indexes
│   │   ├── Driver.js             # Driver profile, KYC, and rating schema
│   │   ├── PricingSettings.js    # Singleton platform pricing schema
│   │   ├── Review.js             # Customer review schema with OTP verification
│   │   └── User.js               # User and Admin authentication schema
│   ├── routes/
│   │   ├── adminRoutes.js        # /api/admin routes
│   │   ├── authRoutes.js         # /api/auth routes
│   │   ├── bookingRoutes.js      # /api/bookings routes
│   │   ├── driverRoutes.js       # /api/drivers routes
│   │   ├── emailRoutes.js        # /api/email routes
│   │   ├── healthRoutes.js       # /api/health routes
│   │   ├── index.js              # Central route aggregator
│   │   ├── otpRoutes.js          # /api/otp routes
│   │   └── paymentRoutes.js      # /api/payment routes
│   ├── services/
│   │   ├── adminService.js       # 2FA OTP dispatch, stats aggregation, and driver auditing
│   │   ├── authService.js        # Password hashing and token generation
│   │   ├── bookingService.js     # Booking persistence and driver assignment
│   │   ├── cloudinaryService.js  # Document and image upload service
│   │   ├── driverService.js      # Driver queries and state management
│   │   ├── msg91Service.js       # SMS gateway integration with sandbox simulation
│   │   ├── pricingService.js     # Pricing read/update logic
│   │   ├── razorpayService.js    # Razorpay integration and HMAC validation
│   │   ├── resendService.js      # Resend API integration for 2FA emails
│   │   └── reviewService.js      # Verified review handling
│   ├── tests/                    # 10 comprehensive backend test suites
│   ├── utils/
│   │   ├── apiResponse.js        # Standardized JSON response envelope
│   │   ├── errorHandler.js       # Centralized Express error handler (413, 500, 404)
│   │   ├── logger.js             # Pino structured logger
│   │   └── upload.js             # Multer upload configuration
│   ├── validators/               # Zod validation schemas
│   ├── .env                      # Backend environment variables
│   ├── package.json              # Backend dependencies and scripts
│   └── server.js                 # Express server entry point
├── frontend/
│   ├── public/                   # Static favicon, sitemap, and robots.txt
│   ├── src/
│   │   ├── assets/               # Brand imagery and SVG graphics
│   │   ├── components/           # UI components (AdminPortal, CustomerView, BookingModal, etc.)
│   │   ├── context/              # AuthContext and state providers
│   │   ├── hooks/                # Custom React hooks
│   │   ├── pages/                # Lazy-loaded route pages
│   │   ├── routes/               # AppRoutes client routing
│   │   ├── services/             # Central Axios client
│   │   ├── tests/                # Frontend Vitest test files
│   │   ├── utils/                # Pricing engine, helpers, and API utility functions
│   │   ├── App.jsx               # Root layout component
│   │   ├── index.css             # Tailwind v4 directives and design tokens
│   │   └── main.jsx              # React DOM render entry point
│   ├── .env                      # Frontend environment variables
│   ├── package.json              # Frontend dependencies and scripts
│   └── vite.config.js            # Vite build and proxy configuration
├── scripts/
│   └── dev.js                    # Concurrent dev runner script
├── PROJECT.md                    # In-depth architectural and operational documentation
└── README.md                     # Repository documentation
```

---

## 12. Security & Compliance Highlights

1. **Payload Protection**: Explicit body parsing limits (`10mb`) prevent memory exhaustion attacks while permitting driver license and Aadhaar document uploads.
2. **Strict Identity Verification**: KYC documents (Aadhaar number and Driving License) are uniquely indexed in MongoDB to prevent duplicate or fraudulent driver onboarding.
3. **NoSQL Sanitization**: Deep recursive filtering removes malicious `$gt`, `$ne`, and `.` keys from incoming JSON payloads before controller execution.
4. **Resend 2FA Admin OTP**: Admin access requires possession of the registered Gmail account. OTPs are hashed using SHA-256 before database persistence and automatically expire after 10 minutes.
5. **Driver Review Authenticity**: Reviews require a 4-digit numeric OTP provided directly by the driver upon trip completion, preventing competitor sabotage or fabricated ratings.

---

## 13. License & Support

* **Project**: Mana Drivers / GoDrive Hyderabad
* **Support Email**: `supportmanadrivers@gmail.com`
* **Phone / WhatsApp**: `+91 91219 98699`
* **License**: Proprietary / Private commercial use. All rights reserved.
