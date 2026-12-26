import { z } from 'zod';

export const createRideSchema = z.object({
  pickupAddress: z.string().trim().min(3).max(255),
  pickupLat: z.coerce.number().min(-90).max(90),
  pickupLng: z.coerce.number().min(-180).max(180),
  dropoffAddress: z.string().trim().min(3).max(255),
  dropoffLat: z.coerce.number().min(-90).max(90),
  dropoffLng: z.coerce.number().min(-180).max(180),
  vehicleType: z.enum(['auto']).default('auto'),
  coPassengerCount: z.coerce
    .number()
    .int()
    .min(0, 'coPassengerCount must be between 0 and 2')
    .max(2, 'Maximum 2 co-passengers (3 total riders) allowed in an auto')
    .default(0),
  paymentMethod: z.enum(['cash', 'upi', 'card', 'wallet']).default('cash'),
  offerCode: z.string().trim().toUpperCase().max(40).optional(),
  notes: z.string().trim().max(500).optional(),
  scheduledAt: z
    .string()
    .datetime({ offset: true, message: 'scheduledAt must be a valid ISO datetime' })
    .optional(),
});

export const rideIdParamSchema = z.object({
  rideId: z.coerce.number().int().positive(),
});

export const acceptRideSchema = z.object({
  vehicleId: z.coerce.number().int().positive().optional(),
});

export const updateRideStatusSchema = z.object({
  status: z.enum(['arrived', 'started', 'completed', 'cancelled']),
  otp: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'OTP must be a 4-digit code')
    .optional(),
  finalFare: z.coerce.number().positive().max(100000).optional(),
  paymentStatus: z.enum(['pending', 'paid', 'refunded']).optional(),
  reason: z.string().trim().max(400).optional(),
  note: z.string().trim().max(400).optional(),
});

export const listRidesQuerySchema = z.object({
  status: z
    .enum(['requested', 'accepted', 'arrived', 'started', 'completed', 'cancelled'])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
