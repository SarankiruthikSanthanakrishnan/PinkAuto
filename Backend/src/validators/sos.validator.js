import { z } from 'zod';

export const triggerSosSchema = z.object({
  rideId: z.coerce.number().int().positive().optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  address: z.string().trim().max(255).optional(),
  message: z.string().trim().max(500).optional(),
});

export const listSosQuerySchema = z.object({
  status: z.enum(['active', 'acknowledged', 'resolved']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateSosStatusSchema = z.object({
  status: z.enum(['acknowledged', 'resolved']),
  resolutionNote: z.string().trim().max(400).optional(),
});
