import { z } from 'zod';

const passwordSchema = z
  .string({ required_error: 'Password is required.' })
  .min(8, 'Password must be at least 8 characters.')
  .refine(
    (val) => Buffer.byteLength(val, 'utf8') <= 72,
    'Password must be at most 72 bytes.'
  );

export const registerSchema = z.object({
  name: z
    .string({ required_error: 'Please enter your name.' })
    .trim()
    .min(1, 'Please enter your name.')
    .max(100, 'Name must be at most 100 characters.'),
  email: z
    .string({ required_error: 'Please enter your email.' })
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address.')
    .max(255, 'Email must be at most 255 characters.'),
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: z
    .string({ required_error: 'Please enter your email.' })
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address.'),
  password: z
    .string({ required_error: 'Please enter your password.' })
    .min(1, 'Please enter your password.')
    .refine(
      (val) => Buffer.byteLength(val, 'utf8') <= 72,
      'Password must be at most 72 bytes.'
    ),
});
