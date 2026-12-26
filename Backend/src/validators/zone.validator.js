import { z } from 'zod';

export const createZoneSchema = z.object({
  name: z.string().trim().min(2, 'Zone name is required.').max(120),
  city: z.string().trim().min(2, 'City name is required.').max(80).default('Tiruchirappalli'),
  centerLat: z.coerce.number().min(-90).max(90),
  centerLng: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().positive('Radius must be greater than 0 km.').max(200),
  description: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().max(500).nullable().optional()
  ),
  isActive: z.boolean().default(true),
});

export const updateZoneSchema = createZoneSchema.partial();

export const checkZoneQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});
