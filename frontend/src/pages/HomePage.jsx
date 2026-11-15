import SEO from '../components/SEO';
import CustomerView from '../components/CustomerView';

export default function HomePage({
  drivers,
  driversLoading,
  driversError,
  onRetryDrivers,
  initialService = 'all',
  onOpenBooking,
  onSwitchToDriver,
  pricingSettings,
}) {
  return (
    <>
      <SEO
        title="Mana Drivers - Personal Car Drivers in Hyderabad"
        description="Book verified drivers for your personal car in Hyderabad. Hourly freelance drivers and monthly permanent drivers across Hitec City, Gachibowli, Jubilee Hills, and RGIA Airport."
      />
      <CustomerView
        drivers={drivers}
        driversLoading={driversLoading}
        driversError={driversError}
        onRetryDrivers={onRetryDrivers}
        initialService={initialService}
        onOpenBooking={onOpenBooking}
        onSwitchToDriver={onSwitchToDriver}
        pricingSettings={pricingSettings}
      />
    </>
  );
}
