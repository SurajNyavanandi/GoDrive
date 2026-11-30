const { z } = require('zod');

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  driverId: z.string().optional(),
  driverType: z.string().max(40).optional(),
  location: z.string().max(100).optional(),
  status: z.string().max(40).optional(),
  search: z.string().max(100).optional(),
});

const idParamSchema = z.object({
  id: z.string().min(1, 'Identifier parameter is required').max(100),
});

module.exports = {
  paginationQuerySchema,
  idParamSchema,
};
