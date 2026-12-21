import { Router } from 'express';
import { listReminderLogsForUser } from '../../jobs/dailyReminder.service.js';
import { requireAuth } from '../../middleware/requireAuth.js';

export const remindersRouter = Router();

remindersRouter.use(requireAuth);

remindersRouter.get('/', async (req, res) => {
  const reminders = await listReminderLogsForUser(req.session.userId, 10);
  return res.status(200).json({ reminders });
});
