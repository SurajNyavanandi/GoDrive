import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AuthProvider from '../context/AuthContext';
import App from '../App';
import * as apiUtils from '../api';

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchPublicDrivers: vi.fn(),
    fetchPricingSettingsApi: vi.fn(),
    fetchReviewsApi: vi.fn(),
    adminLoginApi: vi.fn(),
    loginDriverApi: vi.fn(),
    logoutApi: vi.fn(),
  };
});

function renderAtRoute(initialRoute) {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('App Routing, Portals & 404 Handling', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
    apiUtils.fetchPublicDrivers.mockResolvedValue([]);
    apiUtils.fetchPricingSettingsApi.mockResolvedValue(null);
    apiUtils.fetchReviewsApi.mockResolvedValue([]);
  });

  it('renders homepage on "/" with real empty backend state', async () => {
    renderAtRoute('/');

    expect(
      await screen.findByText(/Hire Verified Drivers for Your Own Car in/i, {}, { timeout: 5000 })
    ).toBeInTheDocument();

    await waitFor(
      () => {
        expect(screen.getByText('No verified drivers currently available in this locality')).toBeInTheDocument();
        expect(screen.getByText('No Verified Reviews Yet')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );
  });

  it('renders Driver Portal on "/driver/signup"', async () => {
    renderAtRoute('/driver/signup');

    expect(
      await screen.findByText(/Driver Portal Login/i, {}, { timeout: 5000 })
    ).toBeInTheDocument();
  });

  it('renders Admin Portal login form on "/admin" and authenticates via API', async () => {
    apiUtils.adminLoginApi.mockResolvedValue({
      success: false,
      message: 'Invalid admin credentials',
    });

    renderAtRoute('/admin');

    expect(
      await screen.findByText(/Enter your email and password to continue/i, {}, { timeout: 5000 })
    ).toBeInTheDocument();

    const emailField = screen.getByPlaceholderText(/name@gmail\.com/i);
    const passwordField = screen.getByPlaceholderText(/Enter Password/i);
    fireEvent.change(emailField, { target: { value: 'admin@manadrivers.com' } });
    fireEvent.change(passwordField, { target: { value: 'wrongpassword' } });

    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(apiUtils.adminLoginApi).toHaveBeenCalledWith({
        email: 'admin@manadrivers.com',
        password: 'wrongpassword',
      });
    });
  });

  it('renders accessible 404 NotFound page on unknown routes and returns home on click', async () => {
    renderAtRoute('/unknown-route-xyz');

    expect(await screen.findByText('404', {}, { timeout: 10000 })).toBeInTheDocument();
    const heading = screen.getByText('Page Not Found');
    expect(heading).toBeInTheDocument();
    expect(heading.className).toContain('text-neutral-950');

    fireEvent.click(screen.getByRole('button', { name: /Return to Homepage/i }));

    expect(
      await screen.findByText(/Hire Verified Drivers for Your Own Car in/i, {}, { timeout: 10000 })
    ).toBeInTheDocument();
  }, 15000);
});
