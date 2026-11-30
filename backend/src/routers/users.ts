import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { Article, Genre, User } from '../models/index.js';
import { createUserSchema } from '../schemas/createUserSchema.js';
import { requireAuth } from '../util/auth.js';
import { AppError } from '../util/appError.js';
import { getLikesCounts } from '../util/articleLikes.js';

const usersRouter = Router();

usersRouter.get('/:userId/articles', async (req, res, next) => {
  const parsed = z.uuid().safeParse(req.params.userId);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  try {
    const user = await User.findByPk(parsed.data);
    if (!user) {
      next(AppError.notFound('User not found'));
      return;
    }

    const articles = await Article.findAll({
      where: { userId: parsed.data },
      include: [
        {
          model: Genre,
          as: 'genres',
          attributes: ['name'],
          through: { attributes: [] },
        },
      ],
      order: [['createdAt', 'DESC']],
    });
    const likesCounts = await getLikesCounts(articles.map((article) => article.id));

    res.json(
      articles.map((article) => {
        const { embedding: _omit, ...data } = article.toJSON();
        return {
          ...data,
          genres: (article.genres ?? []).map((genre) => genre.name).sort(),
          likesCount: likesCounts.get(article.id) ?? 0,
        };
      })
    );
  } catch (error) {
    next(error);
  }
});

usersRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.tokenUser;
    const user = await User.findByPk(id);
    if (!user) {
      next(AppError.notFound('User not found'));
      return;
    }
    res.json(user);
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

  const { password, ...noPasswordUser } = parsed.data;

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ ...noPasswordUser, passwordHash });
    const { passwordHash: _omit, ...data } = user.toJSON();
    res.status(201).json({ data });
  } catch (error) {
    next(error);
  }
});

export default usersRouter;