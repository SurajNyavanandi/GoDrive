const { z } = require('zod');

const otpSendSchema = z
  .object({
    mobile: z.string().min(10, 'Mobile must be at least 10 digits'),
    templateId: z.string().optional(),
    otp: z.string().optional(),
    otpExpiry: z.coerce.number().optional(),
  })
  .strict();

const otpRetrySchema = z
  .object({
    mobile: z.string().min(10, 'Mobile must be at least 10 digits'),
    retryType: z.enum(['text', 'voice']).optional(),
  })
  .strict();

const otpVerifySchema = z
  .object({
    mobile: z.string().min(10, 'Mobile must be at least 10 digits'),
    otp: z.string().min(4, 'OTP must be 4 to 6 digits').max(6),
  })
  .strict();

module.exports = {
  otpSendSchema,
  otpRetrySchema,
  otpVerifySchema,
};
