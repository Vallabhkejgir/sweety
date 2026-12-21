import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { reportQuerySchema } from './reports.schema.js';
import {
  getDailyReportWithCache,
  getMonthToDateReportWithCache,
  getMonthlyReportWithCache,
} from './reports.service.js';

export const reportsRouter = Router();

reportsRouter.use(requireAuth);

reportsRouter.get('/daily', async (req, res) => {
  const { date } = reportQuerySchema.parse(req.query);
  const { report, cacheStatus } = await getDailyReportWithCache(req.session.userId, date);
  res.set('X-Cache', cacheStatus);
  return res.status(200).json(report);
});

reportsRouter.get('/month-to-date', async (req, res) => {
  const { date } = reportQuerySchema.parse(req.query);
  const { report, cacheStatus } = await getMonthToDateReportWithCache(req.session.userId, date);
  res.set('X-Cache', cacheStatus);
  return res.status(200).json(report);
});

reportsRouter.get('/monthly', async (req, res) => {
  const { date } = reportQuerySchema.parse(req.query);
  const { report, cacheStatus } = await getMonthlyReportWithCache(req.session.userId, date);
  res.set('X-Cache', cacheStatus);
  return res.status(200).json(report);
});
