import { z } from 'zod';

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalTrimmed = (max) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().max(max).nullable().optional()
  );

export const updateFinancialDetailsSchema = z.object({
  bankAccountName: optionalTrimmed(120),
  bankAccountNumber: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{6,34}$/, 'Bank account number must be 6-34 alphanumeric characters')
      .nullable()
      .optional()
  ),
  bankIfscCode: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : typeof v === 'string' ? v.trim().toUpperCase() : v),
    z
      .string()
      .trim()
      .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid 11-character IFSC code (e.g. SBIN0001234)')
      .nullable()
      .optional()
  ),
  bankName: optionalTrimmed(120),
  upiId: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,40}$/, 'Enter a valid UPI ID (e.g. name@okaxis)')
      .nullable()
      .optional()
  ),
});

export const settlementDateQuerySchema = z.object({
  date: z
    .string()
    .trim()
    .regex(dateRegex, 'date must be in YYYY-MM-DD format')
    .optional(),
  driverId: z.coerce.number().int().positive().optional(),
});

export const createSettlementSchema = z.object({
  driverId: z.coerce.number().int().positive(),
  settlementDate: z.string().trim().regex(dateRegex, 'settlementDate must be in YYYY-MM-DD format'),
  commissionPercent: z.coerce
    .number()
    .min(0, 'Commission cannot be negative')
    .max(100, 'Commission cannot exceed 100%'),
  deductions: z.coerce.number().min(0, 'Deductions cannot be negative').max(100000).default(0),
  bonusAmount: z.coerce.number().min(0, 'Bonus cannot be negative').max(100000).default(0),
  paymentMethod: z.enum(['upi', 'bank_transfer', 'cash', 'other']).default('upi'),
  paymentReference: optionalTrimmed(120),
  notes: optionalTrimmed(1000),
});

export const updateSettlementSchema = z.object({
  commissionPercent: z.coerce
    .number()
    .min(0, 'Commission cannot be negative')
    .max(100, 'Commission cannot exceed 100%')
    .optional(),
  deductions: z.coerce.number().min(0, 'Deductions cannot be negative').max(100000).optional(),
  bonusAmount: z.coerce.number().min(0, 'Bonus cannot be negative').max(100000).optional(),
  paymentMethod: z.enum(['upi', 'bank_transfer', 'cash', 'other']).optional(),
  paymentReference: optionalTrimmed(120),
  notes: optionalTrimmed(1000),
  status: z.enum(['pending', 'settled']).optional(),
});
