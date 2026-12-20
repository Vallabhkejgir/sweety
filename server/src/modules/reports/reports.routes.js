import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { reportQuerySchema } from './reports.schema.js';
import {
  getDailyReport,
  getMonthToDateReport,
  getMonthlyReport,
} from './reports.service.js';

export const reportsRouter = Router();

reportsRouter.use(requireAuth);

reportsRouter.get('/daily', async (req, res) => {
  const { date } = reportQuerySchema.parse(req.query);
  const report = await getDailyReport(req.session.userId, date);
  return res.status(200).json(report);
});

reportsRouter.get('/month-to-date', async (req, res) => {
  const { date } = reportQuerySchema.parse(req.query);
  const report = await getMonthToDateReport(req.session.userId, date);
  return res.status(200).json(report);
});

reportsRouter.get('/monthly', async (req, res) => {
  const { date } = reportQuerySchema.parse(req.query);
  const report = await getMonthlyReport(req.session.userId, date);
  return res.status(200).json(report);
});
