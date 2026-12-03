import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';
import {
  createArticleSchema,
  listArticlesSchema,
  searchArticlesSchema,
  updateArticleSchema,
} from '../schemas/articleSchema.js';
import {
  createArticle,
  deleteArticle,
  genreInclude,
  getArticle,
  listArticles,
  searchArticles,
  updateArticle,
} from '../services/articles.js';
import { getOptionalTokenUser, requireAuth } from '../util/auth.js';
import { requireArticle } from '../util/articleLookup.js';

const articlesRouter = Router();

declare module 'express-serve-static-core' {
  interface Request {
    articleUpdates: z.infer<typeof updateArticleSchema>;
  }
}

const validateArticleUpdate: RequestHandler = (req, _res, next) => {
  const parsed = updateArticleSchema.safeParse(req.body);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }
  req.articleUpdates = parsed.data;
  next();
};

articlesRouter.get('/', async (req, res, next) => {
  const parsed = listArticlesSchema.safeParse(req.query);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  try {
    res.json(await listArticles(parsed.data));
  } catch (error) {
    next(error);
  }
});

articlesRouter.get('/search', async (req, res, next) => {
  const parsed = searchArticlesSchema.safeParse(req.query);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  try {
    res.json(await searchArticles(parsed.data.q, parsed.data.limit));
  } catch (error) {
    next(error);
  }
});

articlesRouter.get('/:id', requireArticle('id', { include: [genreInclude] }), async (req, res, next) => {
  try {
    const tokenUser = getOptionalTokenUser(req);
    res.json(await getArticle(req.article, tokenUser));
  } catch (error) {
    next(error);
  }
});

articlesRouter.post('/', requireAuth, async (req, res, next) => {
  const parsed = createArticleSchema.safeParse(req.body);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  try {
    const data = await createArticle(parsed.data, req.tokenUser.id);
    res.status(201).json({ data });
  } catch (error) {
    next(error);
  }
});

articlesRouter.put('/:id', requireAuth, validateArticleUpdate, requireArticle('id', { include: [genreInclude] }), async (req, res, next) => {
  try {
    const data = await updateArticle(req.article, req.tokenUser.id, req.articleUpdates);
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

articlesRouter.delete('/:id', requireAuth, requireArticle('id'), async (req, res, next) => {
  try {
    await deleteArticle(req.article, req.tokenUser.id);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

export default articlesRouter;
