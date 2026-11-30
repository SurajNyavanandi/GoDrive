# Client Interview Guide — Mana Drivers (GoDrive26)

> Plain-English screen-share guide for the **React + Vite** frontend in `client/`.

---

## 1. What the App Does
**Mana Drivers (GoDrive26)** helps car owners in Greater Hyderabad hire verified personal car drivers (Hourly city trips, Outstation trips, or Monthly permanent jobs) with transparent fares and direct WhatsApp confirmation. Drivers can register online with interactive Canvas photo cropping and browser-side Aadhaar / Driving License OCR + QR auto-fill, manage availability, and renew plans via Razorpay. Admins verify KYC documents and manage pricing through a 2FA-protected dashboard.

---

## 2. Libraries Used & Why

| Package (`client/package.json`) | Simple Purpose | Why Chosen |
|---|---|---|
| `react` & `react-dom` (`^19.2.8`) | Builds component-based UI screens and manages view state. | Keeps search filters, booking forms, and portals modular and fast. |
| `react-router-dom` (`^7.18.4`) | Handles client-side pages (`/`, `/hourly`, `/driver/signup`, `/admin`). | Instant navigation without reloading the page. |
| `axios` (`^1.20.0`) | Central HTTP client (`src/api/apiClient.js`) talking to `/api`. | Automatically attaches JWT/cookies, enforces timeouts, and queues 401 token refreshes cleanly. |
| `tesseract.js` (`^7.0.0`) | Runs optical character recognition (OCR) inside the browser. | Extracts Driving License / Aadhaar details locally without slowing down the server. |
| `jsqr` (`^1.4.0`) | Decodes QR codes inside Aadhaar photos. | Fast, offline QR decoding before OCR fallback. |
| `lucide-react` (`^1.47.0`) | Crisp SVG UI icons. | Lightweight and tree-shakable. |
| `sonner` (`^2.0.8`) | Clean toast notifications (`toast.success`, `toast.error`). | Friendly feedback instead of blocking browser `alert()` popups. |
| `clsx` + `tailwind-merge` | Clean conditional Tailwind CSS class helper `cn()`. | Avoids conflicting utility classes cleanly. |
| `canvas-confetti` (`^1.9.4`) | Celebration effect on successful Razorpay subscription payment. | Improves driver onboarding completion UX. |
| `tailwindcss` + `@tailwindcss/vite` | Utility-first styling compiled directly by Vite 8. | Fast styling with a tiny gzipped CSS output (`~13.5 kB`). |
| `vitest`, `@testing-library/react`, `jsdom` | Automated unit and UI integration test suite (`33` passing tests). | Catches regressions in routing, components, OCR parsing, and API interceptors. |

---

## 3. Folder Structure Explained

- `public/` — Static public assets served as-is (`favicon.svg`, `robots.txt`, `sitemap.xml`).
- `src/api/` — Central Axios instance (`apiClient.js`), backend API calls (`index.js`), and OpenStreetMap reverse geocoding (`locationApi.js`). Components never call raw `fetch()` directly.
- `src/assets/` — Global Tailwind CSS entry (`index.css`).
- `src/components/common/` — Reusable UI building blocks (`Button`, `Badge`, `ErrorBoundary`, `NotFound`, `SearchableSelect`, `LocationPermissionModal`, `DocumentCropper`).
- `src/components/layout/` — App shell framing (`Navbar.jsx`, `Footer.jsx`).
- `src/components/` — Feature workflows (`CustomerView.jsx`, `BookingModal.jsx`, `DriverPortal.jsx`, `AdminPortal.jsx`, `ReviewModal.jsx`, `MyBookingsSheet.jsx`, `HowToUseSection.jsx`, `WhyManaDriversSection.jsx`, `ConversionSuccessView.jsx`, `SEO.jsx`).
- `src/pages/` — One route wrapper per page (`HomePage`, `DriverPortalPage`, `AdminPortalPage`, `BookingSuccessPage`, `DriverSuccessPage`, `NotFoundPage`).
- `src/routes/` — React Router configuration (`AppRoutes.jsx`) with `React.lazy()` code-splitting.
- `src/context/` — Global authentication session state (`AuthContext.jsx`, `authContextInstance.js`).
- `src/hooks/` — Reserved folder for custom React hooks (`.gitkeep`).
- `src/data/` — Static Greater Hyderabad locality and zone lists (`hyderabadLocalities.js`).
- `src/utils/` — Pure browser helpers (`pricingEngine.js`, `helpers.js`, `imageCompressor.js`, `documentOcrScanner.js`, `locationHelper.js`, `razorpay.js`, `logger.js`).
- `src/constants/` — Fixed app config, driver filter labels, and route sets (`index.js`).
- `src/App.jsx` & `src/main.jsx` — Root application layout + React DOM boot entry.

---

## 4. How Routing & Data Display Work

1. `main.jsx` wraps `<App />` inside `ErrorBoundary`, `BrowserRouter`, and `AuthProvider`.
2. `App.jsx` loads public approved drivers and dynamic pricing settings cleanly via `AbortController` (preventing race conditions when navigating rapidly) and renders `<Navbar />`, `<AppRoutes />`, `<Footer />`, and lazy-loaded modals (`BookingModal`, `MyBookingsSheet`, `ReviewModal`).
3. `AppRoutes.jsx` uses `React.lazy` + `Suspense` so Admin Portal, Driver Portal, Canvas Cropper, and OCR libraries download **only when the user opens them**.
4. `CustomerView.jsx` uses `useMemo` to filter drivers across 300+ Hyderabad localities, category tabs, and live ratings without redundant re-renders.

---

## 5. Likely Frontend Interview Questions & Short Answers

1. **How did you organize API calls in React?**
   Every HTTP call goes through `src/api/apiClient.js` (Axios with `withCredentials: true`, Bearer header attachment, and queued 401 refresh) and typed helper functions in `src/api/index.js` — components never scatter `fetch()` calls.
2. **Why run Aadhaar/DL OCR inside the browser instead of the backend?**
   OCR (`tesseract.js` + `jsqr`) is CPU-heavy; running it on the driver's browser keeps backend response times fast for everyone and avoids sending uncropped images to third-party OCR servers.
3. **How did you keep the initial page load fast?**
   Route-level `React.lazy()` in `AppRoutes.jsx` plus manual Vite vendor splitting (`vite.config.js`), keeping initial entry JS around `36.5 kB` (`~10.3 kB` gzip) and deferring Cropper/OCR chunks until Driver Signup.
4. **How do you prevent stale data when users switch screens fast?**
   `App.jsx` and `BookingModal.jsx` attach `AbortController` signals to async API calls and abort in `useEffect` cleanup on unmount.
5. **Where are auth tokens and preferences stored?**
   Server sets `HttpOnly` cookies, and `apiClient.js` / `AuthContext.jsx` coordinate Bearer tokens in `localStorage` cleanly across cross-origin deployments while `sessionStorage` stores UTM/ad attribution tags.

---

## 6. How to Run It

```bash
cd client
npm install
npm run dev      # Starts Vite dev server at http://localhost:3000 with /api proxy
npm run lint     # ESLint check
npm test         # Vitest unit & UI suite (33 tests)
npm run build    # Production build into client/dist/
```
