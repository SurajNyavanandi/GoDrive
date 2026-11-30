/**
 * Application-wide fixed configuration, driver roles, and customer route constants.
 */
export const APP_CONFIG = {
  name: 'Mana Drivers',
  tagline: 'Verified Private Drivers for Your Own Car in Hyderabad',
  apiUrl: import.meta.env?.VITE_API_URL || '/api',
};

export const DRIVER_TYPES = [
  { id: 'all', label: 'All Drivers' },
  { id: 'freelance', label: 'Temporary / City Duty (₹700 for 4 hrs)' },
  { id: 'permanent', label: 'Permanent / Monthly Duty (₹25k – ₹30k/mo)' },
];

export const KNOWN_CUSTOMER_PATHS = new Set([
  '/',
  '/hourly',
  '/city',
  '/outstation',
  '/monthly',
  '/permanent',
  '/book',
  '/reviews',
]);
