import { z } from 'zod';

export const createReviewSchema = z
  .object({
    reviewType: z.enum(['ride', 'platform']).default('ride'),
    rideId: z.coerce.number().int().positive().optional().nullable(),
    rating: z.coerce
      .number()
      .int()
      .min(1, 'Please select a rating between 1 and 5 stars.')
      .max(5, 'Rating cannot exceed 5 stars.'),
    comment: z.string().trim().max(1000).optional().default(''),
  })
  .refine(
    (data) => data.reviewType !== 'ride' || Boolean(data.rideId),
    {
      message: 'rideId is required for a ride review.',
      path: ['rideId'],
    }
  );

export const contactMessageSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your name.').max(120),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(160),
  phone: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().max(24).nullable().optional()
  ),
  subject: z.string().trim().min(3, 'Please enter a subject.').max(160),
  message: z.string().trim().min(10, 'Please write at least 10 characters.').max(2000),
});

export const updateContactStatusSchema = z.object({
  status: z.enum(['new', 'read', 'resolved']),
});
