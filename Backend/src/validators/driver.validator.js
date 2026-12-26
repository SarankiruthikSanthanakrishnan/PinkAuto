import { z } from 'zod';

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const currentYear = new Date().getFullYear();

const booleanFromInput = z.preprocess((val) => {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true' || lower === '1') return true;
    if (lower === 'false' || lower === '0') return false;
  }
  return val;
}, z.boolean());

export const updateDriverProfileSchema = z.object({
  licenseNumber: z.string().trim().min(5).max(64).optional(),
  licenseExpiry: z
    .string()
    .trim()
    .regex(dateRegex, 'licenseExpiry must be in YYYY-MM-DD format')
    .optional(),
});

export const createVehicleSchema = z.object({
  vehicleType: z.enum(['auto']).default('auto'),
  registrationNumber: z
    .string()
    .trim()
    .toUpperCase()
    .min(5, 'Registration number is too short')
    .max(32),
  make: z.string().trim().min(2).max(64),
  model: z.string().trim().min(1).max(64),
  year: z.coerce
    .number()
    .int()
    .min(1995, 'Vehicle year must be 1995 or later')
    .max(currentYear + 1, `Vehicle year cannot exceed ${currentYear + 1}`),
  color: z.string().trim().min(2).max(40),
  rcNumber: z.string().trim().toUpperCase().min(5, 'RC number is too short').max(64),
  rcExpiry: z
    .string()
    .trim()
    .regex(dateRegex, 'rcExpiry must be in YYYY-MM-DD format')
    .optional(),
  insuranceNumber: z.string().trim().min(5).max(64).optional(),
  insuranceExpiry: z
    .string()
    .trim()
    .regex(dateRegex, 'insuranceExpiry must be in YYYY-MM-DD format')
    .optional(),
  isPrimary: booleanFromInput.optional(),
});

export const updateVehicleSchema = createVehicleSchema.partial();

export const vehicleIdParamSchema = z.object({
  vehicleId: z.coerce.number().int().positive(),
});

export const availabilitySchema = z.object({
  isOnline: z.boolean(),
  currentLat: z.coerce.number().min(-90).max(90).optional(),
  currentLng: z.coerce.number().min(-180).max(180).optional(),
});

export const updateLocationSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export const onlineDriversQuerySchema = z.object({
  pickupLat: z.coerce.number().min(-90).max(90).optional(),
  pickupLng: z.coerce.number().min(-180).max(180).optional(),
});
