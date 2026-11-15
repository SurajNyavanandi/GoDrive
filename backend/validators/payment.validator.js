const { z } = require('zod');

const paymentOrderSchema = z
  .object({
    amount: z.coerce.number().positive('Amount must be greater than 0'),
    currency: z.string().default('INR'),
    receipt: z.string().optional(),
    notes: z.record(z.any()).optional(),
  })
  .strict();

const paymentVerifySchema = z
  .object({
    razorpay_order_id: z.string().min(1, 'Order ID is required'),
    razorpay_payment_id: z.string().min(1, 'Payment ID is required'),
    razorpay_signature: z.string().optional(),
  })
  .strict();

module.exports = {
  paymentOrderSchema,
  paymentVerifySchema,
};
