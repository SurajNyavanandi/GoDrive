import SEO from '../components/SEO';
import AdminPortal from '../components/AdminPortal';

export default function AdminPortalPage({ onBackToHome, pricingSettings, onPricingUpdated }) {
  return (
    <>
      <SEO
        title="Operations Console | Mana Drivers Hyderabad"
        description="Mana Drivers administration portal for driver KYC verification, subscription management, bookings, and dynamic pricing controls."
      />
      <AdminPortal
        onBackToHome={onBackToHome}
        pricingSettings={pricingSettings}
        onPricingUpdated={onPricingUpdated}
      />
    </>
  );
}
