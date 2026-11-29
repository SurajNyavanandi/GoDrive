import { useState, useEffect, useCallback, useMemo, lazy, Suspense } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Toaster, toast } from 'sonner';
import Header from './components/Header';
import Footer from './components/Footer';
import AppRoutes from './routes/AppRoutes';
import { createBookingApi, fetchPublicDrivers, fetchPricingSettingsApi } from './utils/api';

const BookingModal = lazy(() => import('./components/BookingModal'));
const MyBookingsSheet = lazy(() => import('./components/MyBookingsSheet'));
const ReviewModal = lazy(() => import('./components/ReviewModal'));

const KNOWN_CUSTOMER_PATHS = new Set([
  '/',
  '/hourly',
  '/city',
  '/outstation',
  '/monthly',
  '/permanent',
  '/book',
  '/reviews',
]);

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname.toLowerCase();

  const activeRole = useMemo(() => {
    if (currentPath === '/admin') return 'admin';
    if (currentPath === '/driver' || currentPath === '/apply' || currentPath === '/driver/signup') {
      return 'driver';
    }
    if (!KNOWN_CUSTOMER_PATHS.has(currentPath)) {
      return 'neutral';
    }
    return 'customer';
  }, [currentPath]);

  const [drivers, setDrivers] = useState([]);
  const [driversLoading, setDriversLoading] = useState(true);
  const [driversError, setDriversError] = useState('');
  const [bookings, setBookings] = useState([]);
  const [pricingSettings, setPricingSettings] = useState(null);
  const [selectedDriverForBooking, setSelectedDriverForBooking] = useState(null);
  const [isBookingsSheetOpen, setIsBookingsSheetOpen] = useState(false);
  const [lastConfirmedBooking, setLastConfirmedBooking] = useState(null);

  const routeAction = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return (params.get('action') || '').toLowerCase();
  }, [location.search]);

  const activeBookingDriver = useMemo(() => {
    if (selectedDriverForBooking) return selectedDriverForBooking;
    if (currentPath === '/book' || routeAction === 'book' || location.hash === '#book') {
      return drivers[0] || null;
    }
    return null;
  }, [selectedDriverForBooking, currentPath, routeAction, location.hash, drivers]);

  const isReviewRouteOpen = currentPath === '/reviews';

  const initialService = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const serviceParam = params.get('service');
    if (serviceParam) return serviceParam.toLowerCase();
    if (currentPath === '/hourly' || currentPath === '/city') return 'hourly';
    if (currentPath === '/outstation') return 'outstation';
    if (currentPath === '/monthly' || currentPath === '/permanent') return 'monthly';
    return 'all';
  }, [currentPath, location.search]);

  const loadInitialData = useCallback(async () => {
    setDriversLoading(true);
    setDriversError('');
    try {
      const [driversData, pricingData] = await Promise.all([
        fetchPublicDrivers(),
        fetchPricingSettingsApi().catch(() => null),
      ]);
      if (Array.isArray(driversData)) {
        setDrivers(driversData);
      }
      if (pricingData) {
        setPricingSettings(pricingData);
      }
    } catch (err) {
      const msg = err?.message || 'Unable to load available drivers right now.';
      setDriversError(msg);
      toast.error(msg);
    } finally {
      setDriversLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchPublicDrivers({ signal: controller.signal }),
      fetchPricingSettingsApi({ signal: controller.signal }).catch(() => null),
    ])
      .then(([driversData, pricingData]) => {
        if (controller.signal.aborted) return;
        if (Array.isArray(driversData)) {
          setDrivers(driversData);
        }
        if (pricingData) {
          setPricingSettings(pricingData);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        const msg = err?.message || 'Unable to load available drivers right now.';
        setDriversError(msg);
        toast.error(msg);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDriversLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const handleForbidden = (event) => {
      toast.error(event?.detail?.message || 'Not allowed: insufficient permissions.');
    };
    window.addEventListener('auth:forbidden', handleForbidden);
    return () => window.removeEventListener('auth:forbidden', handleForbidden);
  }, []);

  // Capture ad attribution & route query actions
  useEffect(() => {
    const urlParams = new URLSearchParams(location.search);
    const utmSource = urlParams.get('utm_source');
    const gclid = urlParams.get('gclid');
    const fbclid = urlParams.get('fbclid');

    if (utmSource || gclid || fbclid) {
      const attribution = {
        utm_source: utmSource || '',
        utm_medium: urlParams.get('utm_medium') || '',
        utm_campaign: urlParams.get('utm_campaign') || '',
        utm_term: urlParams.get('utm_term') || '',
        utm_content: urlParams.get('utm_content') || '',
        gclid: gclid || '',
        fbclid: fbclid || '',
        timestamp: new Date().toISOString(),
        landingUrl: window.location.href,
      };
      sessionStorage.setItem('mana_ad_attribution', JSON.stringify(attribution));
    }

    const action = urlParams.get('action');
    const roleParam = urlParams.get('role');
    if (roleParam === 'driver' || action === 'apply') {
      navigate('/driver/signup', { replace: true });
      return;
    }
    if (roleParam === 'admin') {
      navigate('/admin', { replace: true });
      return;
    }
  }, [location.search, navigate]);

  // Global keyboard shortcut: Ctrl/Cmd + Shift + S to toggle Admin Console
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'S' || e.key === 's')) {
        e.preventDefault();
        if (currentPath === '/admin') {
          navigate('/');
          toast.success('Switched to Customer View');
        } else {
          navigate('/admin');
          toast.success('Admin Console unlocked');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentPath, navigate]);

  const scrollToSection = useCallback((hash) => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setTimeout(() => {
      const target = document.querySelector(hash);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 80);
  }, []);

  const handleRoleChange = useCallback(
    (role, sectionHash = '') => {
      if (role === 'driver') {
        navigate('/driver/signup');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (role === 'admin') {
        navigate('/admin');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        navigate('/');
        scrollToSection(sectionHash);
      }
    },
    [navigate, scrollToSection]
  );

  const handleNavigateSection = useCallback(
    (hash) => {
      if (currentPath !== '/') {
        navigate('/');
      }
      scrollToSection(hash);
    },
    [currentPath, navigate, scrollToSection]
  );

  const handleOpenBooking = useCallback(
    (driver) => {
      const targetDriver = driver || drivers[0] || null;
      if (!targetDriver) {
        toast.info('No active drivers are currently available. Drivers appear here as soon as they are approved.');
        handleNavigateSection('#drivers');
        return;
      }
      setSelectedDriverForBooking(targetDriver);
      if (currentPath !== '/book') {
        navigate('/book');
      }
    },
    [drivers, currentPath, navigate, handleNavigateSection]
  );

  const handleCloseBooking = useCallback(() => {
    setSelectedDriverForBooking(null);
    const livePath =
      typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : currentPath;
    if (livePath === '/booking-success') {
      return;
    }
    if (livePath === '/book' || routeAction === 'book' || location.hash === '#book') {
      navigate('/');
    }
  }, [currentPath, routeAction, location.hash, navigate]);

  const handleBookingConfirmed = async (newBooking) => {
    try {
      const bookingWithAttribution = { ...newBooking };
      try {
        const storedAttribution = sessionStorage.getItem('mana_ad_attribution');
        if (storedAttribution) {
          bookingWithAttribution.adAttribution = JSON.parse(storedAttribution);
        }
      } catch {
        // ignore storage errors
      }

      if (typeof window !== 'undefined') {
        if (typeof window.gtag === 'function') {
          window.gtag('event', 'conversion', {
            event_category: 'DriverBooking',
            event_label: newBooking.tripType || 'Driver Booking',
            value: newBooking.estimatedFare || 700,
            currency: 'INR',
          });
        }
        if (typeof window.fbq === 'function') {
          window.fbq('track', 'Purchase', {
            content_name: newBooking.tripType || 'Driver Booking',
            currency: 'INR',
            value: newBooking.estimatedFare || 700,
          });
        }
      }

      const res = await createBookingApi(bookingWithAttribution);
      if (!res.success) {
        toast.error(res.message || 'Failed to confirm booking.');
        return res;
      }

      const savedBooking = res.booking || bookingWithAttribution;
      setBookings((prev) => [savedBooking, ...prev]);
      setLastConfirmedBooking(savedBooking);

      navigate('/booking-success');
      toast.success('Your driver booking has been confirmed!');
      return res;
    } catch (err) {
      const msg = err?.message || 'Network error confirming booking.';
      toast.error(msg);
      return { success: false, message: msg };
    }
  };

  const handleCancelBooking = (bookingId) => {
    setBookings((prev) => prev.filter((b) => b.id !== bookingId));
    toast.info(`Booking ${bookingId} has been cancelled.`);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#111111] flex flex-col selection:bg-neutral-900 selection:text-white font-sans">
      <Toaster position="top-right" richColors closeButton theme="light" />

      <Header
        activeRole={activeRole}
        onRoleChange={handleRoleChange}
        bookingsCount={bookings.length}
        onOpenBookings={() => setIsBookingsSheetOpen(true)}
      />

      <main className="flex-1 w-full pt-0">
        <AppRoutes
          drivers={drivers}
          driversLoading={driversLoading}
          driversError={driversError}
          onRetryDrivers={loadInitialData}
          initialService={initialService}
          onOpenBooking={handleOpenBooking}
          onSwitchToDriver={() => handleRoleChange('driver')}
          onBackToHome={() => handleRoleChange('customer')}
          onOpenDriverLogin={() => handleRoleChange('driver')}
          pricingSettings={pricingSettings}
          onPricingUpdated={(newPricing) => setPricingSettings(newPricing)}
          lastConfirmedBooking={lastConfirmedBooking}
          onOpenBookings={() => setIsBookingsSheetOpen(true)}
        />
      </main>

      <Footer
        onSwitchToDriver={() => handleRoleChange('driver')}
        onNavigateSection={handleNavigateSection}
      />

      {Boolean(activeBookingDriver) && (
        <Suspense fallback={null}>
          <BookingModal
            driver={activeBookingDriver}
            isOpen={true}
            onClose={handleCloseBooking}
            onBookingConfirmed={handleBookingConfirmed}
            pricingSettings={pricingSettings}
          />
        </Suspense>
      )}

      {isReviewRouteOpen && (
        <Suspense fallback={null}>
          <ReviewModal
            isOpen={true}
            onClose={() => navigate('/')}
            drivers={drivers}
            onReviewSubmitted={() => {
              toast.success('Your driver review was submitted successfully!');
            }}
          />
        </Suspense>
      )}

      {isBookingsSheetOpen && (
        <Suspense fallback={null}>
          <MyBookingsSheet
            isOpen={true}
            onClose={() => setIsBookingsSheetOpen(false)}
            bookings={bookings}
            onCancelBooking={handleCancelBooking}
          />
        </Suspense>
      )}
    </div>
  );
}
