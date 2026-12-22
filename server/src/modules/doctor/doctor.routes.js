import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { reportQuerySchema } from '../reports/reports.schema.js';
import {
  getDoctorPatientReport,
  getDoctorPatients,
  getDoctorReminders,
  triggerDoctorReminderRun,
} from './doctor.service.js';

export const doctorRouter = Router();

doctorRouter.use(requireAuth);
doctorRouter.use(requireRole('DOCTOR'));

doctorRouter.get('/patients', async (req, res) => {
  const data = await getDoctorPatients(req.session.userId);
  return res.status(200).json(data);
});

doctorRouter.get('/patients/:patientId/reports/daily', async (req, res) => {
  const { date } = reportQuerySchema.parse(req.query);
  const { payload, cacheStatus } = await getDoctorPatientReport(
    req.session.userId,
    req.params.patientId,
    'daily',
    date
  );
  res.set('X-Cache', cacheStatus);
  return res.status(200).json(payload);
});

doctorRouter.get('/patients/:patientId/reports/month-to-date', async (req, res) => {
  const { date } = reportQuerySchema.parse(req.query);
  const { payload, cacheStatus } = await getDoctorPatientReport(
    req.session.userId,
    req.params.patientId,
    'month-to-date',
    date
  );
  res.set('X-Cache', cacheStatus);
  return res.status(200).json(payload);
});

doctorRouter.get('/patients/:patientId/reports/monthly', async (req, res) => {
  const { date } = reportQuerySchema.parse(req.query);
  const { payload, cacheStatus } = await getDoctorPatientReport(
    req.session.userId,
    req.params.patientId,
    'monthly',
    date
  );
  res.set('X-Cache', cacheStatus);
  return res.status(200).json(payload);
});

doctorRouter.get('/reminders', async (req, res) => {
  const data = await getDoctorReminders(req.session.userId);
  return res.status(200).json(data);
});

doctorRouter.post('/reminders/run', async (req, res) => {
  const data = await triggerDoctorReminderRun(req.session.userId, req.body);
  return res.status(200).json(data);
});
