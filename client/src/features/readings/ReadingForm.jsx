import { useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { Button } from '../../components/Button.jsx';
import {
  GLUCOSE_MAX,
  GLUCOSE_MIN,
  TIME_SLOTS,
  TIME_SLOT_LABELS,
} from '../../constants/readings.js';
import {
  getLocalToday,
  isFutureDate,
  isValidCalendarDate,
} from '../../utils/date.js';

function buildReadingFormSchema(today) {
  return z.object({
    readingDate: z
      .string()
      .trim()
      .min(1, 'Please enter a valid date.')
      .refine((v) => isValidCalendarDate(v), 'Please enter a valid date.')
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

function computeDisabledSlots({
  occupiedSlots,
  mode,
  readingDate,
  initialDate,
  initialSlot,
}) {
  return occupiedSlots.filter((slot) => {
    if (
      mode === 'edit' &&
      initialDate &&
      initialSlot &&
      readingDate === initialDate &&
      slot === initialSlot
    ) {
      return false;
    }
    return true;
  });
}

function pickInitialSlot({ preferredSlot, disabledSlots }) {
  if (preferredSlot && !disabledSlots.includes(preferredSlot)) {
    return preferredSlot;
  }
  return TIME_SLOTS.find((slot) => !disabledSlots.includes(slot)) || preferredSlot || TIME_SLOTS[0];
}

export function ReadingForm({
  initialValues,
  mode = 'create',
  occupiedSlots = [],
  today = getLocalToday(),
  isSubmitting = false,
  serverError = '',
  serverFieldErrors = null,
  onDateChange,
  onSubmit,
  onCancel,
}) {
  const initDate = initialValues?.readingDate || today;
  const initSlot = initialValues?.timeSlot || null;
  const initValue =
    initialValues?.glucoseValue !== undefined && initialValues?.glucoseValue !== null
      ? String(initialValues.glucoseValue)
      : '';

  const [readingDate, setReadingDate] = useState(initDate);
  const [timeSlot, setTimeSlot] = useState(() => {
    const initialDisabled = computeDisabledSlots({
      occupiedSlots,
      mode,
      readingDate: initDate,
      initialDate: initialValues?.readingDate,
      initialSlot: initialValues?.timeSlot,
    });
    return pickInitialSlot({ preferredSlot: initSlot, disabledSlots: initialDisabled });
  });
  const [glucoseValue, setGlucoseValue] = useState(initValue);
  const [fieldErrors, setFieldErrors] = useState({});
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  // Sync only when logical initial target changes so API errors never wipe user input
  useEffect(() => {
    const nextDate = initialValues?.readingDate || today;
    const nextDisabled = computeDisabledSlots({
      occupiedSlots,
      mode,
      readingDate: nextDate,
      initialDate: initialValues?.readingDate,
      initialSlot: initialValues?.timeSlot,
    });
    setReadingDate(nextDate);
    setTimeSlot(
      pickInitialSlot({
        preferredSlot: initialValues?.timeSlot || null,
        disabledSlots: nextDisabled,
      })
    );
    setGlucoseValue(
      initialValues?.glucoseValue !== undefined && initialValues?.glucoseValue !== null
        ? String(initialValues.glucoseValue)
        : ''
    );
    setFieldErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mode,
    today,
    initialValues?.readingDate,
    initialValues?.timeSlot,
    initialValues?.glucoseValue,
  ]);

  const disabledSlots = useMemo(
    () =>
      computeDisabledSlots({
        occupiedSlots,
        mode,
        readingDate,
        initialDate: initialValues?.readingDate,
        initialSlot: initialValues?.timeSlot,
      }),
    [
      occupiedSlots,
      mode,
      readingDate,
      initialValues?.readingDate,
      initialValues?.timeSlot,
    ]
  );

  // Automatically select next available meal slot when occupied slots update for the chosen date
  useEffect(() => {
    if (disabledSlots.includes(timeSlot)) {
      const nextAvailable = TIME_SLOTS.find((s) => !disabledSlots.includes(s));
      if (nextAvailable) {
        setTimeSlot(nextAvailable);
      }
    }
  }, [disabledSlots, timeSlot]);

  function validateSingleField(fieldName, nextDraft) {
    const schema = buildReadingFormSchema(today);
    const parsed = schema.safeParse(nextDraft);
    const issue = parsed.success
      ? null
      : parsed.error.issues.find((i) => String(i.path[0]) === fieldName);

    setFieldErrors((prev) => {
      const updated = { ...prev };
      if (issue) {
        updated[fieldName] = issue.message;
      } else {
        delete updated[fieldName];
      }
      return updated;
    });
  }

  function handleDateChange(e) {
    const nextDate = e.target.value;
    setReadingDate(nextDate);
    onDateChange?.(nextDate);
    validateSingleField('readingDate', {
      readingDate: nextDate,
      timeSlot,
      glucoseValue,
    });
  }

  function handleSlotChange(e) {
    const nextSlot = e.target.value;
    setTimeSlot(nextSlot);
    validateSingleField('timeSlot', {
      readingDate,
      timeSlot: nextSlot,
      glucoseValue,
    });
  }

  function handleGlucoseChange(e) {
    const nextVal = e.target.value;
    setGlucoseValue(nextVal);
    validateSingleField('glucoseValue', {
      readingDate,
      timeSlot,
      glucoseValue: nextVal,
    });
  }

  function handleGlucoseBlur() {
    validateSingleField('glucoseValue', {
      readingDate,
      timeSlot,
      glucoseValue,
    });
  }

  const mergedFieldErrors = { ...(serverFieldErrors || {}), ...fieldErrors };
  const pending = isSubmitting || localSubmitting;

  async function handleSubmit(e) {
    e.preventDefault();
    if (pending || submitLockRef.current) return;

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

    submitLockRef.current = true;
    setLocalSubmitting(true);
    try {
      await onSubmit(parsed.data);
    } finally {
      submitLockRef.current = false;
      setLocalSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {serverError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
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
          onChange={handleDateChange}
          aria-invalid={Boolean(mergedFieldErrors.readingDate)}
          aria-describedby={mergedFieldErrors.readingDate ? 'reading-date-error' : undefined}
          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
        />
        {mergedFieldErrors.readingDate && (
          <p id="reading-date-error" className="mt-1 text-xs text-red-700">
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
          onChange={handleSlotChange}
          aria-invalid={Boolean(mergedFieldErrors.timeSlot)}
          aria-describedby={mergedFieldErrors.timeSlot ? 'reading-slot-error' : undefined}
          className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
        >
          {TIME_SLOTS.map((slot) => {
            const isOccupied = disabledSlots.includes(slot);
            return (
              <option key={slot} value={slot} disabled={isOccupied}>
                {TIME_SLOT_LABELS[slot]}
                {isOccupied ? ' (already recorded)' : ''}
              </option>
            );
          })}
        </select>
        {mergedFieldErrors.timeSlot && (
          <p id="reading-slot-error" className="mt-1 text-xs text-red-700">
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
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={glucoseValue}
            onChange={handleGlucoseChange}
            onBlur={handleGlucoseBlur}
            aria-invalid={Boolean(mergedFieldErrors.glucoseValue)}
            aria-describedby={mergedFieldErrors.glucoseValue ? 'reading-value-error' : undefined}
            placeholder="e.g. 125"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 pr-16 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500">
            mg/dl
          </span>
        </div>
        {mergedFieldErrors.glucoseValue && (
          <p id="reading-value-error" className="mt-1 text-xs text-red-700">
            {mergedFieldErrors.glucoseValue}
          </p>
        )}
      </div>

      <div className="flex items-center justify-end gap-2.5 pt-2">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={pending}>
          {pending
            ? 'Saving...'
            : mode === 'edit'
              ? 'Update reading'
              : 'Save reading'}
        </Button>
      </div>
    </form>
  );
}
