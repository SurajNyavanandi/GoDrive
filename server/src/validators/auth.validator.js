const { z } = require('zod');

const authRegisterSchema = z
  .object({
    name: z.string().min(1, 'Name is required').max(100),
    email: z.string().email('Invalid email address'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    phone: z.string().optional(),
    mobile: z.string().optional(),
  })
  .strict();

const authLoginSchema = z
  .object({
    email: z.string().email('Invalid email address'),
    password: z.string().min(1, 'Password is required'),
  })
  .strict();

const authRefreshSchema = z
  .object({
    refreshToken: z.string().min(1, 'Refresh token is required').optional(),
  })
  .strict();

module.exports = {
  authRegisterSchema,
  authLoginSchema,
  authRefreshSchema,
};
