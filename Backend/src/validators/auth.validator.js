import { z } from 'zod';

const phoneRegex = /^[+]?[0-9]{10,15}$/;

export const signupSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120, 'Full name must be at most 120 characters'),
  email: z.string().trim().toLowerCase().email('Please provide a valid email address'),
  phone: z
    .string()
    .trim()
    .regex(phoneRegex, 'Phone number must contain 10 to 15 digits (optional leading +)'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(100, 'Password is too long'),
  userType: z.enum(['passenger', 'driver'], {
    error: 'userType must be either "passenger" or "driver"',
  }),
  gender: z.enum(['female', 'male', 'other'], {
    error: 'gender must be "female", "male", or "other"',
  }),
  // Optional passenger fields
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: z
    .string()
    .trim()
    .regex(phoneRegex, 'Emergency contact phone must contain 10 to 15 digits')
    .optional(),
  preferredPickupAddress: z.string().trim().max(255).optional(),
  // Optional driver fields (can also be added/updated after signup)
  licenseNumber: z.string().trim().min(5).max(64).optional(),
  licenseExpiry: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'licenseExpiry must be in YYYY-MM-DD format')
    .optional(),
});

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Valid email required').optional(),
    phone: z.string().trim().regex(phoneRegex, 'Valid phone number required').optional(),
    password: z.string().min(1, 'Password is required'),
    userType: z.enum(['passenger', 'driver', 'admin']).optional(),
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: 'Either email or phone is required to log in',
    path: ['email'],
  });
