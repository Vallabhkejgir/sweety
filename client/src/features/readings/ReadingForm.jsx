import { useEffect, useState } from 'react';
import { z } from 'zod';
import {
  GLUCOSE_MAX,
  GLUCOSE_MIN,
  TIME_SLOTS,
  TIME_SLOT_LABELS,
} from '../../constants/readings.js';
import { getLocalToday, isFutureDate } from '../../utils/date.js';

function buildReadingFormSchema(today) {
  return z.object({
    readingDate: z
      .string()
      .trim()
      .min(1, 'Please enter a valid date.')
      .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v), 'Please enter a valid date.')
      .refine((v) => !isFutureDate(v, today), 'Date cannot be in the future.'),
    timeSlot: z.enum(TIME_SLOTS, {
      errorMap: () => ({ message: 'Please select a valid time slot.' }),
    }),
    glucoseValue: z
      .string()
      .superRefine((raw, ctx) => {
        const trimmed = raw.trim();
        if (trimmed === '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Please enter a glucose value.',
          });
          return;
        }
        const num = Number(trimmed);
        if (!Number.isFinite(num) || !Number.isInteger(num)) {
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
      .transform((raw) => Number(raw.trim())),
  });
}

export function ReadingForm({
  initialValues,
  mode = 'create',
  occupiedSlots = [],
  today = getLocalToday(),
  isSubmitting = false,
  serverError = '',
  serverFieldErrors = null,
  onSubmit,
  onCancel,
}) {
  const [readingDate, setReadingDate] = useState(initialValues?.readingDate || today);
  const [timeSlot, setTimeSlot] = useState(initialValues?.timeSlot || TIME_SLOTS[0]);
  const [glucoseValue, setGlucoseValue] = useState(
    initialValues?.glucoseValue !== undefined && initialValues?.glucoseValue !== null
      ? String(initialValues.glucoseValue)
      : ''
  );
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    setReadingDate(initialValues?.readingDate || today);
    setTimeSlot(initialValues?.timeSlot || TIME_SLOTS[0]);
    setGlucoseValue(
      initialValues?.glucoseValue !== undefined && initialValues?.glucoseValue !== null
        ? String(initialValues.glucoseValue)
        : ''
    );
    setFieldErrors({});
  }, [initialValues, today]);

  const mergedFieldErrors = { ...(serverFieldErrors || {}), ...fieldErrors };

  async function handleSubmit(e) {
    e.preventDefault();
    setFieldErrors({});

    const schema = buildReadingFormSchema(today);
    const parsed = schema.safeParse({ readingDate, timeSlot, glucoseValue });

    if (!parsed.success) {
      const next = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        if (!next[key]) next[key] = issue.message;
      }
      setFieldErrors(next);
      return;
    }

    await onSubmit(parsed.data);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {serverError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          {serverError}
        </div>
      )}

      <div>
        <label htmlFor="reading-date" className="block text-sm font-medium text-slate-700 mb-1">
          Date
        </label>
        <input
          id="reading-date"
          name="readingDate"
          type="date"
          max={today}
          value={readingDate}
          onChange={(e) => setReadingDate(e.target.value)}
          aria-invalid={Boolean(mergedFieldErrors.readingDate)}
          aria-describedby={mergedFieldErrors.readingDate ? 'reading-date-error' : undefined}
          className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
        />
        {mergedFieldErrors.readingDate && (
          <p id="reading-date-error" className="mt-1 text-xs text-red-600">
            {mergedFieldErrors.readingDate}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="reading-slot" className="block text-sm font-medium text-slate-700 mb-1">
          Time slot
        </label>
        <select
          id="reading-slot"
          name="timeSlot"
          value={timeSlot}
          onChange={(e) => setTimeSlot(e.target.value)}
          aria-invalid={Boolean(mergedFieldErrors.timeSlot)}
          aria-describedby={mergedFieldErrors.timeSlot ? 'reading-slot-error' : undefined}
          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
        >
          {TIME_SLOTS.map((slot) => {
            const isOccupied =
              mode === 'create' &&
              readingDate === (initialValues?.readingDate || today) &&
              occupiedSlots.includes(slot);
            return (
              <option key={slot} value={slot}>
                {TIME_SLOT_LABELS[slot]}
                {isOccupied ? ' (already recorded)' : ''}
              </option>
            );
          })}
        </select>
        {mergedFieldErrors.timeSlot && (
          <p id="reading-slot-error" className="mt-1 text-xs text-red-600">
            {mergedFieldErrors.timeSlot}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="reading-value" className="block text-sm font-medium text-slate-700 mb-1">
          Glucose value (mg/dl)
        </label>
        <div className="relative">
          <input
            id="reading-value"
            name="glucoseValue"
            type="number"
            step="any"
            inputMode="numeric"
            value={glucoseValue}
            onChange={(e) => setGlucoseValue(e.target.value)}
            aria-invalid={Boolean(mergedFieldErrors.glucoseValue)}
            aria-describedby={mergedFieldErrors.glucoseValue ? 'reading-value-error' : undefined}
            placeholder="e.g. 125"
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2 pr-16 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
            mg/dl
          </span>
        </div>
        {mergedFieldErrors.glucoseValue && (
          <p id="reading-value-error" className="mt-1 text-xs text-red-600">
            {mergedFieldErrors.glucoseValue}
          </p>
        )}
      </div>

      <div className="flex items-center justify-end gap-2.5 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-60 transition cursor-pointer"
        >
          {isSubmitting
            ? 'Saving...'
            : mode === 'edit'
              ? 'Update reading'
              : 'Save reading'}
        </button>
      </div>
    </form>
  );
}
