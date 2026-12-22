import { withTransaction } from '../../config/db.js';
import {
  MAX_READINGS_PER_DAY,
  formatDuplicateSlotMessage,
} from '../../constants/readings.js';
import { AppError } from '../../utils/AppError.js';
import { invalidateUserReportCache } from '../reports/reports.cache.js';
import {
  deleteReadingRecord,
  findReadingByIdForUser,
  findReadingsForDay,
  insertReading,
  listPaginatedReadings,
  lockUserForReadings,
  updateReadingRecord,
} from './readings.repo.js';

function assertDayCapacityAndSlot(existingRows, targetSlot) {
  if (existingRows.length >= MAX_READINGS_PER_DAY) {
    throw new AppError(
      409,
      'DAILY_LIMIT_EXCEEDED',
      'You can add only 4 readings per day.'
    );
  }

  if (existingRows.some((row) => row.timeSlot === targetSlot)) {
    const message = formatDuplicateSlotMessage(targetSlot);
    throw new AppError(409, 'DUPLICATE_SLOT', message, { timeSlot: message });
  }
}

async function resolveUniqueConflictError(userId, targetDate, targetSlot, excludeId = null) {
  const existingRows = await findReadingsForDay(userId, targetDate, excludeId);
  if (existingRows.length >= MAX_READINGS_PER_DAY) {
    return new AppError(
      409,
      'DAILY_LIMIT_EXCEEDED',
      'You can add only 4 readings per day.'
    );
  }
  const message = formatDuplicateSlotMessage(targetSlot);
  return new AppError(409, 'DUPLICATE_SLOT', message, { timeSlot: message });
}

export async function createReading(userId, { readingDate, timeSlot, glucoseValue }) {
  try {
    const created = await withTransaction(async (tx) => {
      await lockUserForReadings(userId, tx);
      const existingRows = await findReadingsForDay(userId, readingDate, null, tx);
      assertDayCapacityAndSlot(existingRows, timeSlot);
      return insertReading({ userId, readingDate, timeSlot, glucoseValue }, tx);
    });

    await invalidateUserReportCache(userId);
    return created;
  } catch (err) {
    if (err && err.code === '23505') {
      throw await resolveUniqueConflictError(userId, readingDate, timeSlot);
    }
    throw err;
  }
}

export async function getReading(userId, readingId) {
  const reading = await findReadingByIdForUser(userId, readingId);
  if (!reading) {
    throw new AppError(404, 'NOT_FOUND', 'Reading not found.');
  }
  return reading;
}

export async function listReadings(userId, filters) {
  return listPaginatedReadings({ userId, ...filters });
}

export async function updateReading(userId, readingId, patch) {
  let targetDateForConflict = patch.readingDate;
  let targetSlotForConflict = patch.timeSlot;

  try {
    const updated = await withTransaction(async (tx) => {
      await lockUserForReadings(userId, tx);

      const existing = await findReadingByIdForUser(userId, readingId, tx);
      if (!existing) {
        throw new AppError(404, 'NOT_FOUND', 'Reading not found.');
      }

      const nextDate = patch.readingDate ?? existing.readingDate;
      const nextSlot = patch.timeSlot ?? existing.timeSlot;
      const nextValue = patch.glucoseValue ?? existing.glucoseValue;

      targetDateForConflict = nextDate;
      targetSlotForConflict = nextSlot;

      const otherRowsOnTargetDay = await findReadingsForDay(userId, nextDate, readingId, tx);
      assertDayCapacityAndSlot(otherRowsOnTargetDay, nextSlot);

      return updateReadingRecord(
        {
          userId,
          readingId,
          readingDate: nextDate,
          timeSlot: nextSlot,
          glucoseValue: nextValue,
        },
        tx
      );
    });

    await invalidateUserReportCache(userId);
    return updated;
  } catch (err) {
    if (err && err.code === '23505' && targetDateForConflict && targetSlotForConflict) {
      throw await resolveUniqueConflictError(
        userId,
        targetDateForConflict,
        targetSlotForConflict,
        readingId
      );
    }
    throw err;
  }
}

export async function deleteReading(userId, readingId) {
  const deleted = await deleteReadingRecord(userId, readingId);
  if (!deleted) {
    throw new AppError(404, 'NOT_FOUND', 'Reading not found.');
  }
  await invalidateUserReportCache(userId);
}
