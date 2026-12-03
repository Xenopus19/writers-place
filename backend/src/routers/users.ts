import { Router } from 'express';
import { z } from 'zod';
import { createUserSchema } from '../schemas/createUserSchema.js';
import { createUser, getUser, listUserArticles } from '../services/users.js';
import { requireAuth } from '../util/auth.js';

const usersRouter = Router();

usersRouter.get('/:userId/articles', async (req, res, next) => {
  const parsed = z.uuid().safeParse(req.params.userId);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  try {
    res.json(await listUserArticles(parsed.data));
  } catch (error) {
    next(error);
  }
});

usersRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    res.json(await getUser(req.tokenUser.id));
  } catch (error) {
    next(error);
  }
});

usersRouter.post('/', async (req, res, next) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  try {
    const data = await createUser(parsed.data);
    res.status(201).json({ data });
  } catch (error) {
    next(error);
  }
});

export default usersRouter;