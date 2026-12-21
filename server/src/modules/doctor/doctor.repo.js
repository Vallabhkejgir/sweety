import { query } from '../../config/db.js';

export async function listAssignedPatientsWithStats(doctorId, todayDate, recentStartDate) {
  const res = await query(
    `SELECT u.id,
            u.name,
            u.email,
            dp.assigned_at,
            COALESCE(today_stats.today_count, 0)::int AS today_count,
            today_stats.today_average::float8 AS today_average,
            recent_stats.recent_average::float8 AS recent_average,
            latest.reading_date AS latest_reading_date,
            latest.time_slot AS latest_time_slot,
            latest.glucose_value AS latest_glucose_value
     FROM doctor_patients dp
     INNER JOIN users u
       ON u.id = dp.patient_id
      AND u.role = 'PATIENT'
     LEFT JOIN LATERAL (
       SELECT COUNT(*)::int AS today_count,
              ROUND(AVG(r.glucose_value), 1) AS today_average
       FROM readings r
       WHERE r.user_id = u.id
         AND r.reading_date = $2
     ) today_stats ON true
     LEFT JOIN LATERAL (
       SELECT ROUND(AVG(r.glucose_value), 1) AS recent_average
       FROM readings r
       WHERE r.user_id = u.id
         AND r.reading_date BETWEEN $3 AND $2
     ) recent_stats ON true
     LEFT JOIN LATERAL (
       SELECT r.reading_date, r.time_slot, r.glucose_value
       FROM readings r
       WHERE r.user_id = u.id
       ORDER BY r.reading_date DESC,
                CASE r.time_slot
                  WHEN 'AFTER_DINNER' THEN 4
                  WHEN 'AFTER_LUNCH' THEN 3
                  WHEN 'AFTER_BREAKFAST' THEN 2
                  WHEN 'MORNING_FASTING' THEN 1
                END DESC
       LIMIT 1
     ) latest ON true
     WHERE dp.doctor_id = $1
     ORDER BY u.name ASC, u.email ASC`,
    [doctorId, todayDate, recentStartDate]
  );

  return res.rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    assignedAt: row.assigned_at,
    todayCount: Number(row.today_count),
    todayAverage: row.today_average === null ? null : Number(row.today_average),
    recentAverage: row.recent_average === null ? null : Number(row.recent_average),
    latestReading:
      row.latest_reading_date !== null
        ? {
            readingDate: row.latest_reading_date,
            timeSlot: row.latest_time_slot,
            glucoseValue: Number(row.latest_glucose_value),
          }
        : null,
  }));
}

export async function findAssignedPatient(doctorId, patientId) {
  const res = await query(
    `SELECT u.id, u.name, u.email, dp.assigned_at
     FROM doctor_patients dp
     INNER JOIN users u
       ON u.id = dp.patient_id
      AND u.role = 'PATIENT'
     WHERE dp.doctor_id = $1
       AND dp.patient_id = $2`,
    [doctorId, patientId]
  );

  const row = res.rows[0];
  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    assignedAt: row.assigned_at,
  };
}
