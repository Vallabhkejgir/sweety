import { z } from 'zod';
import { getTodayInTimezone, isValidCalendarDate } from '../../utils/date.js';

export const reportQuerySchema = z.object({
  date: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v === undefined || v === '' ? getTodayInTimezone() : v))
    .refine((v) => isValidCalendarDate(v), 'Please enter a valid date (YYYY-MM-DD).'),
});
