const { z } = require('zod');

const bookingCreateSchema = z
  .object({
    id: z.string().max(100).optional(),
    driverId: z.string().min(1, 'Driver ID is required'),
    driverName: z.string().max(120).optional(),
    driverPhone: z.string().max(30).optional(),
    pickupAddress: z.string().optional(),
    pickupLocation: z.string().optional(),
    mapsUrl: z.string().max(500).optional(),
    coords: z
      .object({
        lat: z.coerce.number().optional(),
        lng: z.coerce.number().optional(),
      })
      .nullable()
      .optional(),
    customerName: z.string().max(120).optional(),
    customerPhone: z.string().max(30).optional(),
    totalCost: z.coerce.number().min(0).max(200000).optional(),
    date: z.string().max(40).optional(),
    time: z.string().max(40).optional(),
    bookingDate: z.string().max(40).optional(),
    bookingTime: z.string().max(40).optional(),
    dutyCategory: z.string().max(50).optional(),
    hours: z.union([z.string(), z.number()]).optional(),
    driverType: z.string().max(50).optional(),
    duration: z.any().optional(),
    carType: z.string().max(60).optional(),
    transmission: z.string().max(60).optional(),
    passengerNotes: z.string().max(300).optional(),
    adAttribution: z.record(z.any()).optional(),
    createdAt: z.string().optional(),
    status: z.string().optional(),
  })
  .strict();

const bookingQuerySchema = z.object({
  phone: z.string().optional(),
  driverId: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = {
  bookingCreateSchema,
  bookingQuerySchema,
};
