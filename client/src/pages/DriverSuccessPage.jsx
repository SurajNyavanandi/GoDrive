import SEO from '../components/SEO';
import ConversionSuccessView from '../components/ConversionSuccessView';

export default function DriverSuccessPage({ onBackToHome, onOpenDriverLogin }) {
  return (
    <>
      <SEO
        title="Driver Registration Submitted | Mana Drivers Hyderabad"
        description="Your Mana Drivers partner application has been submitted for verification."
      />
      <ConversionSuccessView
        type="driver"
        onBackToHome={onBackToHome}
        onOpenDriverLogin={onOpenDriverLogin}
      />
    </>
  );
}
