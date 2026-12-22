import { query } from '../../config/db.js';

export const SLOT_ORDER_SQL = `
  CASE time_slot
    WHEN 'MORNING_FASTING' THEN 1
    WHEN 'AFTER_BREAKFAST' THEN 2
    WHEN 'AFTER_LUNCH' THEN 3
    WHEN 'AFTER_DINNER' THEN 4
    ELSE 5
  END
`;

function mapReading(row) {
  if (!row) return null;
  return {
    id: row.id,
    readingDate: row.reading_date,
    timeSlot: row.time_slot,
    glucoseValue: row.glucose_value,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function lockUserForReadings(userId, dbClient = { query }) {
  await dbClient.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
}

export async function findReadingsForDay(
  userId,
  readingDate,
  excludeId = null,
  dbClient = { query }
) {
  const params = [userId, readingDate];
  let sql = `
    SELECT id, reading_date, time_slot, glucose_value, created_at, updated_at
    FROM readings
    WHERE user_id = $1 AND reading_date = $2
  `;
  if (excludeId) {
    params.push(excludeId);
    sql += ` AND id <> $3`;
  }
  sql += ` ORDER BY ${SLOT_ORDER_SQL} ASC`;

  const result = await dbClient.query(sql, params);
  return result.rows.map(mapReading);
}

export async function findReadingByIdForUser(userId, readingId, dbClient = { query }) {
  const result = await dbClient.query(
    `SELECT id, reading_date, time_slot, glucose_value, created_at, updated_at
     FROM readings
     WHERE id = $1 AND user_id = $2`,
    [readingId, userId]
  );
  return mapReading(result.rows[0]);
}

export async function insertReading(
  { userId, readingDate, timeSlot, glucoseValue },
  dbClient = { query }
) {
  const result = await dbClient.query(
    `INSERT INTO readings (user_id, reading_date, time_slot, glucose_value)
     VALUES ($1, $2, $3, $4)
     RETURNING id, reading_date, time_slot, glucose_value, created_at, updated_at`,
    [userId, readingDate, timeSlot, glucoseValue]
  );
  return mapReading(result.rows[0]);
}

export async function updateReadingRecord(
  { userId, readingId, readingDate, timeSlot, glucoseValue },
  dbClient = { query }
) {
  const result = await dbClient.query(
    `UPDATE readings
     SET reading_date = $3,
         time_slot = $4,
         glucose_value = $5,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING id, reading_date, time_slot, glucose_value, created_at, updated_at`,
    [readingId, userId, readingDate, timeSlot, glucoseValue]
  );
  return mapReading(result.rows[0]);
}

export async function deleteReadingRecord(userId, readingId) {
  const result = await query(
    `DELETE FROM readings
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [readingId, userId]
  );
  return result.rowCount > 0;
}

export async function listPaginatedReadings({ userId, page, limit, from, to, slot }) {
  const conditions = ['user_id = $1'];
  const params = [userId];

  if (from) {
    params.push(from);
    conditions.push(`reading_date >= $${params.length}`);
  }
  if (to) {
    params.push(to);
    conditions.push(`reading_date <= $${params.length}`);
  }
  if (slot) {
    params.push(slot);
    conditions.push(`time_slot = $${params.length}`);
  }

  const whereClause = conditions.join(' AND ');

  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM readings WHERE ${whereClause}`,
    params
  );
  const totalItems = countResult.rows[0].total;

  const offset = (page - 1) * limit;
  const dataParams = [...params, limit, offset];

  const rowsResult = await query(
    `SELECT id, reading_date, time_slot, glucose_value, created_at, updated_at
     FROM readings
     WHERE ${whereClause}
     ORDER BY reading_date DESC, ${SLOT_ORDER_SQL} ASC
     LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
    dataParams
  );

  return {
    data: rowsResult.rows.map(mapReading),
    pagination: {
      page,
      limit,
      totalItems,
      totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / limit),
    },
  };
}
