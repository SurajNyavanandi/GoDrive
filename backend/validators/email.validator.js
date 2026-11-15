const { z } = require('zod');

const emailSendSchema = z
  .object({
    to: z.string().email('Valid recipient email required').or(z.array(z.string().email())),
    subject: z.string().min(1, 'Subject is required').max(200),
    html: z.string().optional(),
    text: z.string().optional(),
    from: z.string().email().optional(),
  })
  .strict();

const emailTemplateSchema = z
  .object({
    template: z.enum(['welcome', 'otp', 'reset', 'password_reset']),
    to: z.string().email('Valid recipient email required'),
    name: z.string().optional(),
    otp: z.string().optional(),
    resetUrl: z.string().url().optional(),
    appName: z.string().optional(),
  })
  .strict();

module.exports = {
  emailSendSchema,
  emailTemplateSchema,
};
