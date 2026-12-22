import { TIME_SLOTS } from '../../constants/readings.js';
import {
  enumerateDates,
  getMonthToDateRange,
  getPreviousMonthRange,
} from '../../utils/date.js';
import { getCachedReport, setCachedReport } from './reports.cache.js';
import { getAggregateStats, getReadingsInRange } from './reports.repo.js';

function buildDailySeries(startDate, endDate, readings) {
  const byDate = new Map();
  for (const r of readings) {
    if (!byDate.has(r.readingDate)) {
      byDate.set(r.readingDate, []);
    }
    byDate.get(r.readingDate).push(r);
  }

  return enumerateDates(startDate, endDate).map((date) => {
    const items = byDate.get(date) || [];
    const slots = Object.fromEntries(TIME_SLOTS.map((slot) => [slot, null]));

    if (items.length === 0) {
      return {
        date,
        average: null,
        highest: null,
        lowest: null,
        count: 0,
        slots,
      };
    }

    let sum = 0;
    let highest = -Infinity;
    let lowest = Infinity;

    for (const item of items) {
      slots[item.timeSlot] = item.glucoseValue;
      sum += item.glucoseValue;
      if (item.glucoseValue > highest) highest = item.glucoseValue;
      if (item.glucoseValue < lowest) lowest = item.glucoseValue;
    }

    return {
      date,
      average: Math.round((sum / items.length) * 10) / 10,
      highest,
      lowest,
      count: items.length,
      slots,
    };
  });
}

async function resolveWithCache(userId, type, date, computeFn) {
  const cached = await getCachedReport(userId, type, date);
  if (cached.status === 'HIT' && cached.data) {
    return { report: cached.data, cacheStatus: 'HIT' };
  }

  const report = await computeFn();

  if (cached.status === 'MISS') {
    await setCachedReport(userId, type, date, report, {
      snapshot: cached.snapshot,
    });
    return { report, cacheStatus: 'MISS' };
  }

  return { report, cacheStatus: 'BYPASS' };
}

export async function getDailyReportWithCache(userId, date) {
  return resolveWithCache(userId, 'daily', date, async () => {
    const [stats, readings] = await Promise.all([
      getAggregateStats(userId, date, date),
      getReadingsInRange(userId, date, date),
    ]);

    return {
      type: 'daily',
      startDate: date,
      endDate: date,
      stats,
      readings,
    };
  });
}

export async function getMonthToDateReportWithCache(userId, date) {
  return resolveWithCache(userId, 'month-to-date', date, async () => {
    const { startDate, endDate } = getMonthToDateRange(date);
    const [stats, readings] = await Promise.all([
      getAggregateStats(userId, startDate, endDate),
      getReadingsInRange(userId, startDate, endDate),
    ]);

    return {
      type: 'month-to-date',
      startDate,
      endDate,
      stats,
      dailySeries: buildDailySeries(startDate, endDate, readings),
    };
  });
}

export async function getMonthlyReportWithCache(userId, date) {
  return resolveWithCache(userId, 'monthly', date, async () => {
    const { startDate, endDate } = getPreviousMonthRange(date);
    const [stats, readings] = await Promise.all([
      getAggregateStats(userId, startDate, endDate),
      getReadingsInRange(userId, startDate, endDate),
    ]);

    return {
      type: 'monthly',
      startDate,
      endDate,
      stats,
      dailySeries: buildDailySeries(startDate, endDate, readings),
    };
  });
}

export async function getDailyReport(userId, date) {
  const { report } = await getDailyReportWithCache(userId, date);
  return report;
}

export async function getMonthToDateReport(userId, date) {
  const { report } = await getMonthToDateReportWithCache(userId, date);
  return report;
}

export async function getMonthlyReport(userId, date) {
  const { report } = await getMonthlyReportWithCache(userId, date);
  return report;
}
