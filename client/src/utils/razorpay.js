import confetti from 'canvas-confetti';
import { toast } from 'sonner';
import { createPaymentOrderApi, verifyPaymentApi } from '../api';

/**
 * Validates if a registered Razorpay key ID is provided
 */
function isRealRazorpayKey(key) {
  if (!key || typeof key !== 'string') return false;
  const isMatch = /^rzp_(test|live)_[a-zA-Z0-9]{10,}$/.test(key);
  const isPlaceholder =
    key.includes('placeholder') ||
    key.includes('your_') ||
    key.includes('mock');
  return isMatch && !isPlaceholder;
}

/**
 * Dynamically loads the official Razorpay Checkout SDK
 */
function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/**
 * Driver Onboarding Registration Payment
 * Calls backend /api/payment/order and verifies via /api/payment/verify
 */
export async function triggerDriverRegistrationRazorpay({
  driverName = 'Driver',
  driverType = 'freelance',
  fee = 49,
  onPaymentSuccess,
  onPaymentError,
}) {
  const amountInPaise = fee * 100;
  const typeLabel =
    driverType === 'permanent'
      ? 'Permanent Driver'
      : driverType === 'combined'
      ? 'Combination Driver'
      : 'Freelance Driver';

  const completePayment = (paymentDetails = {}) => {
    confetti({
      particleCount: 120,
      spread: 90,
      origin: { y: 0.55 },
      colors: ['#FF5500', '#10B981', '#2563EB', '#F59E0B'],
    });
    toast.success(
      `Payment of ₹${fee} verified! ${driverName} is registered as a ${typeLabel} on the Mana Drivers homepage.`
    );
    if (typeof onPaymentSuccess === 'function') {
      onPaymentSuccess(paymentDetails);
    }
  };

  // 1. Initialize order strictly via Backend API (/api/payment/order)
  let serverOrder;
  try {
    const orderJson = await createPaymentOrderApi({
      amount: fee,
      currency: 'INR',
      receipt: `reg_${Date.now()}`,
      notes: { driverName, typeLabel },
    });
    if (!orderJson?.success || !orderJson.data?.order?.id) {
      const msg = orderJson?.message || 'Unable to create payment order on server.';
      toast.error(msg);
      if (typeof onPaymentError === 'function') onPaymentError(new Error(msg));
      return;
    }
    serverOrder = orderJson.data;
  } catch (err) {
    const msg = err?.message || 'Unable to connect to payment backend.';
    toast.error(msg);
    if (typeof onPaymentError === 'function') onPaymentError(err);
    return;
  }

  const orderId = serverOrder.order.id;

  // 2. If backend runs in sandbox simulation mode (no Razorpay keys on server),
  // verify sandbox order via backend /api/payment/verify
  if (serverOrder.simulated || serverOrder.order.simulated) {
    const verifyRes = await verifyPaymentApi({
      razorpay_order_id: orderId,
      razorpay_payment_id: `pay_sim_${Date.now()}`,
      razorpay_signature: 'sandbox',
    });
    if (!verifyRes?.success) {
      const msg = verifyRes?.message || 'Payment verification failed on server.';
      toast.error(msg);
      if (typeof onPaymentError === 'function') onPaymentError(new Error(msg));
      return;
    }
    completePayment(verifyRes.data || verifyRes);
    return;
  }

  const configuredKey = serverOrder.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID || '';

  if (!isRealRazorpayKey(configuredKey)) {
    const msg = 'Payment gateway key is not configured.';
    toast.error(msg);
    if (typeof onPaymentError === 'function') onPaymentError(new Error(msg));
    return;
  }

  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    const msg = 'Failed to load Razorpay Checkout SDK.';
    toast.error(msg);
    if (typeof onPaymentError === 'function') onPaymentError(new Error(msg));
    return;
  }

  try {
    const options = {
      key: configuredKey,
      amount: serverOrder.order.amount || amountInPaise,
      currency: serverOrder.order.currency || 'INR',
      order_id: orderId,
      name: 'Mana Drivers Hyderabad',
      description: `${typeLabel} Registration Fee (₹${fee})`,
      image: 'https://cdn.razorpay.com/static/assets/logo/rzp.svg',
      theme: {
        color: '#FF5500',
      },
      prefill: {
        name: driverName,
      },
      handler: async function (response) {
        const verifyRes = await verifyPaymentApi({
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
        });
        if (verifyRes?.success) {
          completePayment(verifyRes.data || response);
        } else {
          const msg = verifyRes?.message || 'Payment signature verification failed.';
          toast.error(msg);
          if (typeof onPaymentError === 'function') onPaymentError(new Error(msg));
        }
      },
      modal: {
        ondismiss: function () {
          toast.info('Driver registration payment cancelled.');
          if (typeof onPaymentError === 'function') onPaymentError(new Error('Payment cancelled'));
        },
      },
    };

    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', function (response) {
      const msg = response?.error?.description || 'Payment failed. Please try again.';
      toast.error(msg);
      if (typeof onPaymentError === 'function') onPaymentError(new Error(msg));
    });
    rzp.open();
  } catch (err) {
    toast.error(err?.message || 'Could not initialize Razorpay checkout.');
    if (typeof onPaymentError === 'function') onPaymentError(err);
  }
}

/**
 * Monthly Homepage Listing Subscription renewal via backend payment endpoints
 */
export async function triggerDriverSubscriptionRazorpay({
  driverName = 'Driver',
  fee = 99,
  onPaymentSuccess,
  onPaymentError,
}) {
  return triggerDriverRegistrationRazorpay({
    driverName,
    driverType: 'permanent',
    fee,
    onPaymentSuccess,
    onPaymentError,
  });
}
