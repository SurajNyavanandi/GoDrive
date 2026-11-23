import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CustomerView from '../components/CustomerView';
import BookingModal from '../components/BookingModal';
import * as apiUtils from '../utils/api';

vi.mock('../utils/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchReviewsApi: vi.fn(),
    submitReviewApi: vi.fn(),
  };
});

const SAMPLE_BACKEND_DRIVERS = [
  {
    id: 'DRV-101',
    name: 'Ramesh Goud',
    phone: '+91 98765 00001',
    driverType: 'freelance',
    location: 'Hitec City',
    experience: 6,
    languages: 'Telugu, Hindi',
    bio: 'Punctual chauffeur for city and airport trips.',
    rating: 4.9,
    trips: 42,
    status: 'Available',
    isApproved: true,
    subscriptionPlan: 'free_trial',
  },
  {
    id: 'DRV-102',
    name: 'Suresh Naik',
    phone: '+91 98765 00002',
    driverType: 'permanent',
    location: 'Jubilee Hills',
    experience: 9,
    languages: 'Telugu, English',
    bio: 'Experienced monthly family car driver.',
    rating: 4.8,
    trips: 80,
    status: 'Busy',
    isApproved: true,
    subscriptionPlan: 'free_trial',
  },
];

describe('Customer View & Booking / Review Flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders loading skeletons when driversLoading is true', async () => {
    apiUtils.fetchReviewsApi.mockResolvedValue([]);

    render(
      <CustomerView
        drivers={[]}
        driversLoading={true}
        driversError=""
        onOpenBooking={vi.fn()}
        onSwitchToDriver={vi.fn()}
      />
    );

    expect(screen.getByText('—')).toBeInTheDocument();
    await waitFor(() => {
      expect(apiUtils.fetchReviewsApi).toHaveBeenCalledTimes(1);
    });
  });

  it('renders error banner and retry callback when driver fetch fails', async () => {
    apiUtils.fetchReviewsApi.mockResolvedValue([]);
    const onRetry = vi.fn();

    render(
      <CustomerView
        drivers={[]}
        driversLoading={false}
        driversError="Unable to reach backend API"
        onRetryDrivers={onRetry}
        onOpenBooking={vi.fn()}
        onSwitchToDriver={vi.fn()}
      />
    );

    expect(screen.getByText('Could Not Load Drivers')).toBeInTheDocument();
    expect(screen.getByText('Unable to reach backend API')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Retry Loading Drivers/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(apiUtils.fetchReviewsApi).toHaveBeenCalledTimes(1);
    });
  });

  it('renders clean empty state UI when backend returns zero drivers and zero reviews', async () => {
    apiUtils.fetchReviewsApi.mockResolvedValue([]);
    const onSwitchToDriver = vi.fn();

    render(
      <CustomerView
        drivers={[]}
        driversLoading={false}
        driversError=""
        onOpenBooking={vi.fn()}
        onSwitchToDriver={onSwitchToDriver}
      />
    );

    expect(screen.getByText('No verified drivers currently available in this locality')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('No Verified Reviews Yet')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Register as a Driver/i }));
    expect(onSwitchToDriver).toHaveBeenCalledTimes(1);
  });

  it('renders drivers, filters by category & search, and computes live rating from fetched reviews', async () => {
    apiUtils.fetchReviewsApi.mockResolvedValue([
      {
        id: 'REV-1',
        driverId: 'DRV-101',
        rating: 5,
        title: 'Super punctual',
        quote: 'Arrived 10 minutes early at Hitec City.',
        author: 'Anil Kumar',
        carAndArea: 'Hitec City · Creta',
        tripType: '4-Hr City Duty',
      },
      {
        id: 'REV-2',
        driverId: 'DRV-102',
        rating: 4,
        title: 'Smooth highway ride',
        quote: 'Very calm and respectful.',
        author: 'Priya Sharma',
        carAndArea: 'Jubilee Hills · Innova',
        tripType: '8-Hr Full Day',
      },
    ]);

    const onOpenBooking = vi.fn();
    render(
      <CustomerView
        drivers={SAMPLE_BACKEND_DRIVERS}
        driversLoading={false}
        driversError=""
        onOpenBooking={onOpenBooking}
        onSwitchToDriver={vi.fn()}
      />
    );

    expect(screen.getByText('Ramesh Goud')).toBeInTheDocument();
    expect(screen.getByText('Suresh Naik')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('4.5/5 Rating')).toBeInTheDocument();
      expect(screen.getByText('2 Verified Reviews')).toBeInTheDocument();
    });

    // Filter by Monthly Personal
    fireEvent.click(screen.getByRole('button', { name: 'Monthly Personal' }));
    expect(screen.queryByText('Ramesh Goud')).not.toBeInTheDocument();
    expect(screen.getByText('Suresh Naik')).toBeInTheDocument();

    // Reset to All Drivers and test search query
    fireEvent.click(screen.getByRole('button', { name: /^All Drivers \(/i }));
    const searchInput = screen.getByPlaceholderText(/Search driver by name, area, or language/i);
    fireEvent.change(searchInput, { target: { value: 'Ramesh' } });

    expect(screen.getByText('Ramesh Goud')).toBeInTheDocument();
    expect(screen.queryByText('Suresh Naik')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Book Driver' }));
    expect(onOpenBooking).toHaveBeenCalledWith(SAMPLE_BACKEND_DRIVERS[0]);
  });

  it('opens ReviewModal from driver card and submits OTP-verified review', async () => {
    apiUtils.fetchReviewsApi.mockResolvedValue([]);
    apiUtils.submitReviewApi.mockResolvedValue({
      success: true,
      data: {
        id: 'REV-99',
        driverId: 'DRV-101',
        rating: 5,
        title: 'Great ride',
        quote: 'Safe driving throughout.',
        author: 'Vikram Rao',
      },
    });

    render(
      <CustomerView
        drivers={[SAMPLE_BACKEND_DRIVERS[0]]}
        driversLoading={false}
        driversError=""
        onOpenBooking={vi.fn()}
        onSwitchToDriver={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    expect(screen.getByText('Verified Driver Feedback')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Enter 4-digit OTP'), {
      target: { value: '7391' },
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. Vikram Reddy'), {
      target: { value: 'Vikram Rao' },
    });
    fireEvent.change(
      screen.getByPlaceholderText(/Punctual, polite and excellent driving/i),
      { target: { value: 'Great ride' } }
    );
    fireEvent.change(
      screen.getByPlaceholderText(/Tell others about the driver/i),
      { target: { value: 'Safe driving throughout.' } }
    );

    fireEvent.click(screen.getByRole('button', { name: /Submit Verified Review/i }));

    await waitFor(() => {
      expect(apiUtils.submitReviewApi).toHaveBeenCalledWith(
        expect.objectContaining({
          driverId: 'DRV-101',
          otp: '7391',
          author: 'Vikram Rao',
          title: 'Great ride',
        })
      );
    });
  });

  it('submits BookingModal with validated fields and pickup address', async () => {
    apiUtils.fetchReviewsApi.mockResolvedValue([]);
    const onBookingConfirmed = vi.fn().mockResolvedValue({
      success: true,
      booking: { id: 'BK-999' },
    });
    const onClose = vi.fn();

    render(
      <BookingModal
        driver={{ ...SAMPLE_BACKEND_DRIVERS[0], rawPhone: '' }}
        isOpen={true}
        onClose={onClose}
        onBookingConfirmed={onBookingConfirmed}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('e.g. Vikram Reddy'), {
      target: { value: 'Kiran Reddy' },
    });
    fireEvent.change(screen.getByPlaceholderText('98765 43210'), {
      target: { value: '9876543210' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Flat G1, Radha Krishna Towers/i), {
      target: { value: 'Flat 302, Green Park' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Road No 36, Near Police Station/i), {
      target: { value: 'Road No 12, Near Metro' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Confirm Booking/i }));

    await waitFor(() => {
      expect(onBookingConfirmed).toHaveBeenCalledWith(
        expect.objectContaining({
          driverId: 'DRV-101',
          customerName: 'Kiran Reddy',
          dutyCategory: 'city',
          totalCost: 700,
        })
      );
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
