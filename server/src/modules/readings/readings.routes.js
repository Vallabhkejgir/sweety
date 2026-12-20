import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import {
  createReadingSchema,
  listReadingsQuerySchema,
  readingIdSchema,
  updateReadingSchema,
} from './readings.schema.js';
import {
  createReading,
  deleteReading,
  getReading,
  listReadings,
  updateReading,
} from './readings.service.js';

export const readingsRouter = Router();

readingsRouter.use(requireAuth);

readingsRouter.post('/', async (req, res) => {
  const payload = createReadingSchema.parse(req.body);
  const reading = await createReading(req.session.userId, payload);
  return res.status(201).json({ reading });
});

readingsRouter.get('/', async (req, res) => {
  const filters = listReadingsQuerySchema.parse(req.query);
  const result = await listReadings(req.session.userId, filters);
  return res.status(200).json(result);
});

readingsRouter.get('/:id', async (req, res) => {
  const id = readingIdSchema.parse(req.params.id);
  const reading = await getReading(req.session.userId, id);
  return res.status(200).json({ reading });
});

readingsRouter.patch('/:id', async (req, res) => {
  const id = readingIdSchema.parse(req.params.id);
  const patch = updateReadingSchema.parse(req.body);
  const reading = await updateReading(req.session.userId, id, patch);
  return res.status(200).json({ reading });
});

readingsRouter.delete('/:id', async (req, res) => {
  const id = readingIdSchema.parse(req.params.id);
  await deleteReading(req.session.userId, id);
  return res.status(204).end();
});
