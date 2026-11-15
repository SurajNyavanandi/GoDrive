import { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';

const HomePage = lazy(() => import('../pages/HomePage'));
const DriverPortalPage = lazy(() => import('../pages/DriverPortalPage'));
const AdminPortalPage = lazy(() => import('../pages/AdminPortalPage'));
const BookingSuccessPage = lazy(() => import('../pages/BookingSuccessPage'));
const DriverSuccessPage = lazy(() => import('../pages/DriverSuccessPage'));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'));

function RouteLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center pt-24 bg-[#FAF9F6]">
      <div className="w-8 h-8 border-2 border-neutral-300 border-t-neutral-950 rounded-full animate-spin" />
    </div>
  );
}

export default function AppRoutes({
  drivers,
  driversLoading,
  driversError,
  onRetryDrivers,
  initialService,
  onOpenBooking,
  onSwitchToDriver,
  onBackToHome,
  onOpenDriverLogin,
  pricingSettings,
  onPricingUpdated,
  lastConfirmedBooking,
  onOpenBookings,
}) {
  const homeElement = (serviceOverride) => (
    <HomePage
      drivers={drivers}
      driversLoading={driversLoading}
      driversError={driversError}
      onRetryDrivers={onRetryDrivers}
      initialService={serviceOverride || initialService}
      onOpenBooking={onOpenBooking}
      onSwitchToDriver={onSwitchToDriver}
      pricingSettings={pricingSettings}
    />
  );

  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        <Route path="/" element={homeElement()} />
        <Route path="/hourly" element={homeElement('hourly')} />
        <Route path="/city" element={homeElement('hourly')} />
        <Route path="/outstation" element={homeElement('outstation')} />
        <Route path="/monthly" element={homeElement('monthly')} />
        <Route path="/permanent" element={homeElement('monthly')} />
        <Route path="/book" element={homeElement()} />
        <Route path="/reviews" element={homeElement()} />
        <Route
          path="/driver"
          element={<DriverPortalPage onBackToHome={onBackToHome} pricingSettings={pricingSettings} />}
        />
        <Route
          path="/apply"
          element={<DriverPortalPage onBackToHome={onBackToHome} pricingSettings={pricingSettings} />}
        />
        <Route
          path="/driver/signup"
          element={<DriverPortalPage onBackToHome={onBackToHome} pricingSettings={pricingSettings} />}
        />
        <Route
          path="/driver/success"
          element={<DriverSuccessPage onBackToHome={onBackToHome} onOpenDriverLogin={onOpenDriverLogin} />}
        />
        <Route
          path="/booking-success"
          element={
            <BookingSuccessPage
              booking={lastConfirmedBooking}
              onBackToHome={onBackToHome}
              onOpenBookings={onOpenBookings}
            />
          }
        />
        <Route
          path="/admin"
          element={
            <AdminPortalPage
              onBackToHome={onBackToHome}
              pricingSettings={pricingSettings}
              onPricingUpdated={onPricingUpdated}
            />
          }
        />
        <Route path="*" element={<NotFoundPage onBackHome={onBackToHome} />} />
      </Routes>
    </Suspense>
  );
}
