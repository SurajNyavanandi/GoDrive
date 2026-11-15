import SEO from '../components/SEO';
import ConversionSuccessView from '../components/ConversionSuccessView';

export default function BookingSuccessPage({ booking, onBackToHome, onOpenBookings }) {
  return (
    <>
      <SEO
        title="Booking Confirmed | Mana Drivers Hyderabad"
        description="Your personal car driver booking in Hyderabad is confirmed."
      />
      <ConversionSuccessView
        type="booking"
        booking={booking}
        onBackToHome={onBackToHome}
        onOpenBookings={onOpenBookings}
      />
    </>
  );
}
