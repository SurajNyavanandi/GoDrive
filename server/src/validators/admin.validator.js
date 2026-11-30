const { z } = require('zod');

const adminSubscriptionSchema = z
  .object({
    days: z.coerce.number().int().min(1).max(365).default(30),
  })
  .strict();

const adminReasonSchema = z
  .object({
    reason: z.string().optional(),
  })
  .strict();

const adminPricingSchema = z
  .object({
    freelanceSubscriptionPrice: z.coerce.number().min(0).optional(),
    permanentSubscriptionPrice: z.coerce.number().min(0).optional(),
    combinationSubscriptionPrice: z.coerce.number().min(0).optional(),
    cityBaseHours: z.coerce.number().min(1).max(24).optional(),
    cityBaseFare: z.coerce.number().min(0).optional(),
    cityExtraHourlyRate: z.coerce.number().min(0).optional(),
    nightSurchargePerHour: z.coerce.number().min(0).optional(),
    outstationFlatRate: z.coerce.number().min(0).optional(),
    outstationInterstateRate: z.coerce.number().min(0).optional(),
    monthly4hMinSalary: z.coerce.number().min(0).optional(),
    monthly4hMaxSalary: z.coerce.number().min(0).optional(),
    monthly8hMinSalary: z.coerce.number().min(0).optional(),
    monthly8hMaxSalary: z.coerce.number().min(0).optional(),
    monthly12hMinSalary: z.coerce.number().min(0).optional(),
    monthly12hMaxSalary: z.coerce.number().min(0).optional(),
    monthly8hSalary: z.coerce.number().min(0).optional(),
    monthly10hSalary: z.coerce.number().min(0).optional(),
    monthly12hSalary: z.coerce.number().min(0).optional(),
  })
  .strict();

const adminRestoreSchema = z
  .object({
    driver: z.record(z.any()).refine((d) => d && d.id, {
      message: 'Driver snapshot with valid id is required for restoration',
    }),
  })
  .strict();

const adminLoginSchema = z
  .object({
    email: z.string().email('Valid email is required'),
    password: z.string().min(1, 'Password is required'),
  })
  .strict();

const adminRequestPasswordSetupSchema = z
  .object({
    email: z.string().email('Valid email is required'),
  })
  .strict();

const adminSetPasswordSchema = z
  .object({
    email: z.string().email('Valid email is required'),
    token: z.string().min(4, 'Verification code is required').max(100),
    password: z.string().min(6, 'Password must be at least 6 characters'),
  })
  .strict();

const adminVerifyOtpSchema = z
  .object({
    email: z.string().email('Valid email is required'),
    otp: z.string().length(6, 'Verification code must be exactly 6 digits'),
  })
  .strict();

const adminResendOtpSchema = z
  .object({
    email: z.string().email('Valid email is required'),
  })
  .strict();

module.exports = {
  adminSubscriptionSchema,
  adminReasonSchema,
  adminPricingSchema,
  adminRestoreSchema,
  adminLoginSchema,
  adminVerifyOtpSchema,
  adminResendOtpSchema,
  adminRequestPasswordSetupSchema,
  adminSetPasswordSchema,
};
