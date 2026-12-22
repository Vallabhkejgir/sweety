import { z } from 'zod';
import { MAX_READINGS_PER_DAY } from '../../constants/readings.js';
import { enqueueDailyReminderJob } from '../../jobs/dailyReminder.queue.js';
import { listReminderLogsForDoctor } from '../../jobs/dailyReminder.service.js';
import { AppError } from '../../utils/AppError.js';
import { getTodayInTimezone, isFutureDate, isValidCalendarDate } from '../../utils/date.js';
import {
  getDailyReportWithCache,
  getMonthToDateReportWithCache,
  getMonthlyReportWithCache,
} from '../reports/reports.service.js';
import { findAssignedPatient, listAssignedPatientsWithStats } from './doctor.repo.js';

const uuidSchema = z.string().uuid('Invalid patient ID.');

const reminderRunBodySchema = z.object({
  date: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v === undefined || v === '' ? getTodayInTimezone() : v))
    .refine((v) => isValidCalendarDate(v), 'Please enter a valid date (YYYY-MM-DD).')
    .refine((v) => !isFutureDate(v), 'Date cannot be in the future.'),
});

function subtractDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - days));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function assertAssignedPatient(doctorId, rawPatientId) {
  const parsed = uuidSchema.safeParse(rawPatientId);
  if (!parsed.success) {
    throw new AppError(400, 'INVALID_PATIENT_ID', 'Invalid patient ID.');
  }

  const patient = await findAssignedPatient(doctorId, parsed.data);
  if (!patient) {
    throw new AppError(
      403,
      'PATIENT_NOT_ASSIGNED',
      'This patient is not assigned to your account.'
    );
  }

  return patient;
}

export async function getDoctorPatients(doctorId) {
  const today = getTodayInTimezone();
  const recentStart = subtractDays(today, 6);
  const patients = await listAssignedPatientsWithStats(doctorId, today, recentStart);

  const completedToday = patients.filter((p) => p.todayCount >= MAX_READINGS_PER_DAY).length;
  const needsReminderToday = patients.length - completedToday;
  const recentAverages = patients
    .map((p) => p.recentAverage)
    .filter((v) => typeof v === 'number');

  const cohortAverage =
    recentAverages.length > 0
      ? Math.round(
          (recentAverages.reduce((acc, v) => acc + v, 0) / recentAverages.length) * 10
        ) / 10
      : null;

  return {
    date: today,
    patients,
    summary: {
      totalPatients: patients.length,
      completedToday,
      needsReminderToday,
      cohortAverage,
    },
  };
}

export async function getDoctorPatientReport(doctorId, patientId, type, date) {
  const patient = await assertAssignedPatient(doctorId, patientId);

  let result;
  if (type === 'daily') {
    result = await getDailyReportWithCache(patient.id, date);
  } else if (type === 'month-to-date') {
    result = await getMonthToDateReportWithCache(patient.id, date);
  } else {
    result = await getMonthlyReportWithCache(patient.id, date);
  }

  return {
    cacheStatus: result.cacheStatus,
    payload: {
      ...result.report,
      patient: {
        id: patient.id,
        name: patient.name,
        email: patient.email,
      },
    },
  };
}

export async function getDoctorReminders(doctorId) {
  const reminders = await listReminderLogsForDoctor(doctorId, 20);
  return { reminders };
}

export async function triggerDoctorReminderRun(doctorId, body = {}) {
  const { date } = reminderRunBodySchema.parse(body || {});
  return enqueueDailyReminderJob({ date, doctorId });
}
