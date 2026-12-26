import { z } from 'zod';

export const updateFareSettingsSchema = z.object({
  baseFare: z.coerce.number().nonnegative().max(5000),
  perKmFare: z.coerce.number().nonnegative().max(500),
  minFare: z.coerce.number().nonnegative().max(5000),
  coPassengerFee: z.coerce.number().nonnegative().max(500).default(0),
});

export const createOfferSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(3, 'Offer code must be at least 3 characters')
      .max(40)
      .regex(/^[A-Z0-9_-]+$/, 'Code may contain only letters, numbers, - and _'),
    title: z.string().trim().min(3).max(120),
    festivalName: z.string().trim().min(2).max(80),
    description: z.string().trim().max(500).optional(),
    discountType: z.enum(['percentage', 'flat']),
    discountValue: z.coerce.number().positive(),
    maxDiscount: z.coerce.number().positive().nullable().optional(),
    minRideFare: z.coerce.number().nonnegative().default(0),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().min(1, 'End date is required'),
    usageLimit: z.coerce.number().int().positive().nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .refine(
    (data) => data.discountType !== 'percentage' || data.discountValue <= 100,
    {
      message: 'Percentage discount cannot exceed 100%',
      path: ['discountValue'],
    }
  )
  .refine(
    (data) => new Date(data.endDate).getTime() > new Date(data.startDate).getTime(),
    {
      message: 'endDate must be after startDate',
      path: ['endDate'],
    }
  );

export const updateOfferSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(3)
      .max(40)
      .regex(/^[A-Z0-9_-]+$/)
      .optional(),
    title: z.string().trim().min(3).max(120).optional(),
    festivalName: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    discountType: z.enum(['percentage', 'flat']).optional(),
    discountValue: z.coerce.number().positive().optional(),
    maxDiscount: z.coerce.number().positive().nullable().optional(),
    minRideFare: z.coerce.number().nonnegative().optional(),
    startDate: z.string().min(1).optional(),
    endDate: z.string().min(1).optional(),
    usageLimit: z.coerce.number().int().positive().nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.discountType !== 'percentage' ||
      data.discountValue === undefined ||
      data.discountValue <= 100,
    {
      message: 'Percentage discount cannot exceed 100%',
      path: ['discountValue'],
    }
  );

export const validateOfferSchema = z.object({
  code: z.string().trim().toUpperCase().min(1, 'Offer code is required'),
  rideFare: z.coerce.number().nonnegative(),
});
