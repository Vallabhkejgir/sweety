import {
  MAX_READINGS_PER_DAY,
  formatDuplicateSlotMessage,
} from '../../constants/readings.js';
import { AppError } from '../../utils/AppError.js';
import {
  deleteReadingRecord,
  findReadingByIdForUser,
  findReadingsForDay,
  insertReading,
  listPaginatedReadings,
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
  const existingRows = await findReadingsForDay(userId, readingDate);
  assertDayCapacityAndSlot(existingRows, timeSlot);

  try {
    return await insertReading({ userId, readingDate, timeSlot, glucoseValue });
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
  const existing = await findReadingByIdForUser(userId, readingId);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Reading not found.');
  }

  const nextDate = patch.readingDate ?? existing.readingDate;
  const nextSlot = patch.timeSlot ?? existing.timeSlot;
  const nextValue = patch.glucoseValue ?? existing.glucoseValue;

  const otherRowsOnTargetDay = await findReadingsForDay(userId, nextDate, readingId);
  assertDayCapacityAndSlot(otherRowsOnTargetDay, nextSlot);

  try {
    return await updateReadingRecord({
      userId,
      readingId,
      readingDate: nextDate,
      timeSlot: nextSlot,
      glucoseValue: nextValue,
    });
  } catch (err) {
    if (err && err.code === '23505') {
      throw await resolveUniqueConflictError(userId, nextDate, nextSlot, readingId);
    }
    throw err;
  }
}

export async function deleteReading(userId, readingId) {
  const deleted = await deleteReadingRecord(userId, readingId);
  if (!deleted) {
    throw new AppError(404, 'NOT_FOUND', 'Reading not found.');
  }
}
