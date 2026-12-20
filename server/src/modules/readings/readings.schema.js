import { z } from 'zod';
import { GLUCOSE_MAX, GLUCOSE_MIN, TIME_SLOTS } from '../../constants/readings.js';
import { isFutureDate, isValidCalendarDate } from '../../utils/date.js';

const glucoseValueSchema = z
  .any()
  .superRefine((raw, ctx) => {
    if (
      raw === undefined ||
      raw === null ||
      (typeof raw === 'string' && raw.trim() === '')
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please enter a glucose value.',
      });
      return;
    }

    if (typeof raw === 'boolean' || typeof raw === 'object') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please enter a whole number.',
      });
      return;
    }

    const num = typeof raw === 'string' ? Number(raw.trim()) : raw;
    if (typeof num !== 'number' || !Number.isFinite(num) || !Number.isInteger(num)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please enter a whole number.',
      });
      return;
    }

    if (num < GLUCOSE_MIN || num > GLUCOSE_MAX) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Value must be between ${GLUCOSE_MIN} and ${GLUCOSE_MAX} mg/dl.`,
      });
    }
  })
  .transform((raw) => (typeof raw === 'string' ? Number(raw.trim()) : raw));

const readingDateSchema = z
  .string({ required_error: 'Please enter a reading date.' })
  .trim()
  .refine((val) => isValidCalendarDate(val), 'Please enter a valid date.')
  .refine((val) => !isFutureDate(val), 'Date cannot be in the future.');

const timeSlotSchema = z.enum(TIME_SLOTS, {
  errorMap: () => ({ message: 'Please select a valid time slot.' }),
});

export const readingIdSchema = z.string().uuid('Invalid reading ID.');

export const createReadingSchema = z.object({
  readingDate: readingDateSchema,
  timeSlot: timeSlotSchema,
  glucoseValue: glucoseValueSchema,
});

export const updateReadingSchema = z
  .object({
    readingDate: readingDateSchema.optional(),
    timeSlot: timeSlotSchema.optional(),
    glucoseValue: glucoseValueSchema.optional(),
  })
  .refine(
    (obj) =>
      obj.readingDate !== undefined ||
      obj.timeSlot !== undefined ||
      obj.glucoseValue !== undefined,
    { message: 'Provide at least one field to update.' }
  );

const optionalFilterDate = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v === '' ? undefined : v))
  .refine(
    (v) => v === undefined || isValidCalendarDate(v),
    'Please enter a valid filter date (YYYY-MM-DD).'
  );

export const listReadingsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    from: optionalFilterDate,
    to: optionalFilterDate,
    slot: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v === '' ? undefined : v))
      .refine(
        (v) => v === undefined || TIME_SLOTS.includes(v),
        'Please select a valid time slot.'
      ),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: 'Start date cannot be after end date.',
    path: ['from'],
  });
