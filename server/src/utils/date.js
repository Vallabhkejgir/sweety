import { env } from '../config/env.js';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDateParts(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const match = DATE_RE.exec(dateStr);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function isValidCalendarDate(dateStr) {
  return parseDateParts(dateStr) !== null;
}

export function formatDateParts(year, month, day) {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getTodayInTimezone(timeZone = env.APP_TIMEZONE, now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

export function isFutureDate(dateStr, todayStr = getTodayInTimezone()) {
  return dateStr > todayStr;
}

export function getMonthToDateRange(dateStr) {
  const parts = parseDateParts(dateStr);
  if (!parts) {
    throw new Error(`Invalid date string: ${dateStr}`);
  }
  return {
    startDate: formatDateParts(parts.year, parts.month, 1),
    endDate: dateStr,
  };
}

export function getPreviousMonthRange(dateStr) {
  const parts = parseDateParts(dateStr);
  if (!parts) {
    throw new Error(`Invalid date string: ${dateStr}`);
  }
  const prevYear = parts.month === 1 ? parts.year - 1 : parts.year;
  const prevMonth = parts.month === 1 ? 12 : parts.month - 1;
  const lastDay = daysInMonth(prevYear, prevMonth);

  return {
    startDate: formatDateParts(prevYear, prevMonth, 1),
    endDate: formatDateParts(prevYear, prevMonth, lastDay),
  };
}

export function enumerateDates(startDate, endDate) {
  const start = parseDateParts(startDate);
  const end = parseDateParts(endDate);
  if (!start || !end) {
    throw new Error(`Invalid date range: ${startDate}..${endDate}`);
  }

  const dates = [];
  const cursor = new Date(Date.UTC(start.year, start.month - 1, start.day));
  const endMs = Date.UTC(end.year, end.month - 1, end.day);

  while (cursor.getTime() <= endMs) {
    dates.push(
      formatDateParts(
        cursor.getUTCFullYear(),
        cursor.getUTCMonth() + 1,
        cursor.getUTCDate()
      )
    );
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export function shiftDateByDays(dateStr, deltaDays) {
  const parts = parseDateParts(dateStr);
  if (!parts) {
    throw new Error(`Invalid date string: ${dateStr}`);
  }
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + deltaDays));
  return formatDateParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}
