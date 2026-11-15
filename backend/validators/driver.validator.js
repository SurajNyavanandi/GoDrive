const { z } = require('zod');

const driverLoginSchema = z
  .object({
    phone: z.string().min(10, 'Mobile number is required'),
    otp: z.string().optional(),
  })
  .strict();

const driverRegisterSchema = z
  .object({
    name: z.string().min(1, 'Name is required').max(100),
    phone: z.string().min(10, 'Valid mobile number required'),
    licenseNo: z.string().min(5, 'Valid driving license required').max(30),
    aadhaarNo: z.string().min(12, '12-digit Aadhaar required').max(20),
    driverType: z.string().optional(),
    hourlyRate: z.coerce.number().min(0).optional(),
    monthlySalary: z.coerce.number().min(0).optional(),
    location: z.string().optional(),
    experience: z.coerce.number().min(0).optional(),
    languages: z.string().optional(),
    photo: z.string().optional(),
    licensePhoto: z.string().optional(),
    aadhaarPhoto: z.string().optional(),
    bio: z.string().optional(),
    status: z.enum(['Available', 'Busy', 'Offline', 'Blocked']).optional(),
    subscriptionPlan: z.string().optional(),
    listingStatus: z.string().optional(),
    isApproved: z.boolean().optional(),
    workingPreference: z.string().optional(),
  })
  .strict();

const driverProfileUpdateSchema = z
  .object({
    name: z.string().max(100).optional(),
    phone: z.string().optional(),
    driverType: z.string().optional(),
    hourlyRate: z.coerce.number().min(0).optional(),
    monthlySalary: z.coerce.number().min(0).optional(),
    location: z.string().optional(),
    experience: z.coerce.number().min(0).optional(),
    languages: z.string().optional(),
    photo: z.string().optional(),
    licensePhoto: z.string().optional(),
    aadhaarPhoto: z.string().optional(),
    bio: z.string().optional(),
    licenseNo: z.string().optional(),
    aadhaarNo: z.string().optional(),
    status: z.string().optional(),
    subscriptionPlan: z.string().optional(),
    isApproved: z.boolean().optional(),
    workingPreference: z.string().optional(),
  })
  .strict();

const driverStatusSchema = z
  .object({
    status: z.enum(['Available', 'Busy', 'Offline', 'Blocked']),
  })
  .strict();

const driverSubscribeSchema = z
  .object({
    plan: z.string().min(1),
    paymentDetails: z.any().optional(),
  })
  .strict();

const driverReviewSchema = z
  .object({
    author: z.string().min(1, 'Author is required').max(100),
    rating: z.coerce.number().min(1).max(5),
    title: z.string().min(1, 'Title is required').max(150),
    quote: z.string().min(1, 'Review quote is required').max(1000),
    driverId: z.string().optional(),
    driverName: z.string().max(120).optional(),
    initials: z.string().max(10).optional(),
    carAndArea: z.string().max(120).optional(),
    tripType: z.string().max(80).optional(),
    date: z.string().max(40).optional(),
    otp: z.string().optional(),
  })
  .strict();

module.exports = {
  driverLoginSchema,
  driverRegisterSchema,
  driverProfileUpdateSchema,
  driverStatusSchema,
  driverSubscribeSchema,
  driverReviewSchema,
};
