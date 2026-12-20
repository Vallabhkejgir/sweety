import { query } from '../../config/db.js';
import { SLOT_ORDER_SQL } from '../readings/readings.repo.js';

export async function getAggregateStats(userId, startDate, endDate) {
  const result = await query(
    `SELECT
       COUNT(*)::int AS count,
       MAX(glucose_value)::int AS highest,
       MIN(glucose_value)::int AS lowest,
       ROUND(AVG(glucose_value), 1)::float8 AS average
     FROM readings
     WHERE user_id = $1
       AND reading_date BETWEEN $2 AND $3`,
    [userId, startDate, endDate]
  );

  const row = result.rows[0];
  return {
    count: row.count,
    highest: row.highest,
    lowest: row.lowest,
    average: row.average,
  };
}

export async function getReadingsInRange(userId, startDate, endDate) {
  const result = await query(
    `SELECT id, reading_date, time_slot, glucose_value, created_at, updated_at
     FROM readings
     WHERE user_id = $1
       AND reading_date BETWEEN $2 AND $3
     ORDER BY reading_date ASC, ${SLOT_ORDER_SQL} ASC`,
    [userId, startDate, endDate]
  );

  return result.rows.map((row) => ({
    id: row.id,
    readingDate: row.reading_date,
    timeSlot: row.time_slot,
    glucoseValue: row.glucose_value,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}
