import { z } from 'zod';

const phoneRegex = /^[+]?[0-9]{10,15}$/;

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const userIdParamSchema = z.object({
  userId: z.coerce.number().int().positive(),
});

export const driverIdParamSchema = z.object({
  driverId: z.coerce.number().int().positive(),
});

export const vehicleIdParamSchema = z.object({
  vehicleId: z.coerce.number().int().positive(),
});

export const listUsersQuerySchema = z.object({
  userType: z.enum(['passenger', 'driver', 'admin']).optional(),
  faceVerificationStatus: z.enum(['pending', 'verified', 'rejected']).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().trim().max(300).optional(),
});

export const listFaceVerificationsQuerySchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const reviewFaceVerificationSchema = z
  .object({
    status: z.enum(['approved', 'rejected']),
    detectedGender: z.enum(['female', 'male', 'other']).optional(),
    rejectionReason: z.string().trim().max(400).optional(),
  })
  .refine(
    (data) => data.status !== 'rejected' || Boolean(data.rejectionReason?.trim()),
    {
      message: 'rejectionReason is required when rejecting face verification',
      path: ['rejectionReason'],
    }
  );

export const listDriversQuerySchema = z.object({
  verificationStatus: z.enum(['pending', 'approved', 'rejected']).optional(),
  isOnline: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const verifyEntitySchema = z
  .object({
    status: z.enum(['approved', 'rejected']),
    rejectionReason: z.string().trim().max(400).optional(),
  })
  .refine(
    (data) => data.status !== 'rejected' || Boolean(data.rejectionReason?.trim()),
    {
      message: 'rejectionReason is required when rejecting',
      path: ['rejectionReason'],
    }
  );

export const adminUpdateRideStatusSchema = z.object({
  status: z.enum(['requested', 'accepted', 'arrived', 'started', 'completed', 'cancelled']),
  driverId: z.coerce.number().int().positive().optional(),
  vehicleId: z.coerce.number().int().positive().optional(),
  finalFare: z.coerce.number().positive().max(100000).optional(),
  paymentStatus: z.enum(['pending', 'paid', 'refunded']).optional(),
  reason: z.string().trim().max(400).optional(),
});

export const createAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email('Valid email required'),
  phone: z.string().trim().regex(phoneRegex, 'Valid phone number required'),
  password: z.string().min(8).max(100),
  department: z.string().trim().min(2).max(80).default('Operations'),
  designation: z.string().trim().min(2).max(80).default('Admin'),
  isSuperAdmin: z.boolean().default(false),
  permissions: z.array(z.string().trim().min(1)).default([]),
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
