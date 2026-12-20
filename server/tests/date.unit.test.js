import { describe, expect, it } from 'vitest';
import {
  enumerateDates,
  getMonthToDateRange,
  getPreviousMonthRange,
  isFutureDate,
  isValidCalendarDate,
  shiftDateByDays,
} from '../src/utils/date.js';

describe('calendar date utilities', () => {
  it('validates real calendar dates and rejects rollovers', () => {
    expect(isValidCalendarDate('2026-12-20')).toBe(true);
    expect(isValidCalendarDate('2024-02-29')).toBe(true); // leap year
    expect(isValidCalendarDate('2026-02-29')).toBe(false); // non-leap year
    expect(isValidCalendarDate('2026-02-30')).toBe(false);
    expect(isValidCalendarDate('2026-04-31')).toBe(false);
    expect(isValidCalendarDate('2026-13-01')).toBe(false);
    expect(isValidCalendarDate('20-12-2026')).toBe(false);
  });

  it('detects future dates accurately', () => {
    expect(isFutureDate('2026-12-20', '2026-12-20')).toBe(false);
    expect(isFutureDate('2026-12-19', '2026-12-20')).toBe(false);
    expect(isFutureDate('2026-12-21', '2026-12-20')).toBe(true);
  });

  it('computes month-to-date range inclusively', () => {
    expect(getMonthToDateRange('2026-10-15')).toEqual({
      startDate: '2026-10-01',
      endDate: '2026-10-15',
    });
    expect(getMonthToDateRange('2026-01-01')).toEqual({
      startDate: '2026-01-01',
      endDate: '2026-01-01',
    });
  });

  it('computes previous calendar month across 30/31-day months, Feb, leap years, and year rollover', () => {
    expect(getPreviousMonthRange('2026-10-15')).toEqual({
      startDate: '2026-09-01',
      endDate: '2026-09-30',
    });
    expect(getPreviousMonthRange('2026-03-31')).toEqual({
      startDate: '2026-02-01',
      endDate: '2026-02-28',
    });
    expect(getPreviousMonthRange('2024-03-31')).toEqual({
      startDate: '2024-02-01',
      endDate: '2024-02-29',
    });
    expect(getPreviousMonthRange('2026-01-10')).toEqual({
      startDate: '2025-12-01',
      endDate: '2025-12-31',
    });
  });

  it('enumerates dates without timezone drift and shifts days cleanly', () => {
    expect(enumerateDates('2026-02-27', '2026-03-02')).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
      '2026-03-02',
    ]);
    expect(shiftDateByDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(shiftDateByDays('2026-12-20', 1)).toBe('2026-12-21');
  });
});
