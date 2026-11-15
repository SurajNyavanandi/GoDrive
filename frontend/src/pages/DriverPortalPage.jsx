import SEO from '../components/SEO';
import DriverPortal from '../components/DriverPortal';

export default function DriverPortalPage({ onBackToHome, pricingSettings }) {
  return (
    <>
      <SEO
        title="Driver Partner Portal | Mana Drivers Hyderabad"
        description="Register or sign in to the Mana Drivers Partner Portal. Verify your Aadhaar & Driving License and receive a 90-day free trial."
      />
      <DriverPortal onBackToHome={onBackToHome} pricingSettings={pricingSettings} />
    </>
  );
}
