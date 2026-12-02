import { Router, type RequestHandler } from 'express';
import type { Includeable } from 'sequelize';
import type { z } from 'zod';
import { Article, ArticleLike, Genre } from '../models/index.js';
import {
  createArticleSchema,
  listArticlesSchema,
  searchArticlesSchema,
  updateArticleSchema,
} from '../schemas/articleSchema.js';
import { getOptionalTokenUser, requireAuth } from '../util/auth.js';
import { requireArticle } from '../util/articleLookup.js';
import { getLikesCounts } from '../util/articleLikes.js';
import { AppError } from '../util/appError.js';
import {
  embedArticle,
  embedQuery,
  findNearestArticles,
} from '../util/embeddings.js';

const articlesRouter = Router();

declare module 'express-serve-static-core' {
  interface Request {
    articleUpdates: z.infer<typeof updateArticleSchema>;
  }
}

const genreInclude: Includeable = {
  model: Genre,
  as: 'genres',
  attributes: ['name'],
  through: { attributes: [] },
};

const validateArticleUpdate: RequestHandler = (req, _res, next) => {
  const parsed = updateArticleSchema.safeParse(req.body);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }
  req.articleUpdates = parsed.data;
  next();
};

const genreNames = (genres: Genre[] | undefined): string[] =>
  (genres ?? []).map((genre) => genre.name).sort();

const toArticleJson = (article: Article) => {
  const { embedding: _omit, ...data } = article.toJSON();
  return { ...data, genres: genreNames(article.genres) };
};

const findGenresByName = async (names: string[]) => {
  const uniqueNames = [...new Set(names)];
  
  const rows = await Genre.findAll({ where: { name: uniqueNames } });
  const found = new Set(rows.map((genre) => genre.name));
  const unknown = uniqueNames.filter((name) => !found.has(name));
  return { rows, unknown };
};

articlesRouter.get('/', async (req, res, next) => {
  const parsed = listArticlesSchema.safeParse(req.query);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  try {
    const { genre, limit } = parsed.data;
    let idFilter: string[] | undefined;
    if (genre) {
      const genreRow = await Genre.findOne({
        where: { name: genre },
        include: [
          {
            model: Article,
            as: 'articles',
            attributes: ['id'],
            through: { attributes: [] },
          },
        ],
      });
      if (!genreRow) {
        res.json([]);
        return;
      }
      idFilter = (genreRow.articles ?? []).map((article) => article.id);
    }

    const articles = await Article.findAll({
      where: idFilter ? { id: idFilter } : undefined,
      include: [genreInclude],
      order: [['createdAt', 'DESC']],
      limit,
    });
    const likesCounts = await getLikesCounts(articles.map((article) => article.id));
    res.json(
      articles.map((article) => ({
        ...toArticleJson(article),
        likesCount: likesCounts.get(article.id) ?? 0,
      }))
    );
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
    const vector = await embedQuery(parsed.data.q);
    const articles = await findNearestArticles(vector, parsed.data.limit);
    if (articles.length === 0) {
      res.json([]);
      return;
    }

    const withGenres = await Article.findAll({
      where: { id: articles.map((article) => article.id) },
      include: [genreInclude],
    });
    const byId = new Map(withGenres.map((article) => [article.id, article]));
    const likesCounts = await getLikesCounts(withGenres.map((article) => article.id));
    const ordered = articles.flatMap((article) => {
      const full = byId.get(article.id);
      return full
        ? [{ ...toArticleJson(full), likesCount: likesCounts.get(full.id) ?? 0 }]
        : [];
    });
    res.json(ordered);
  } catch (error) {
    next(error);
  }
});

articlesRouter.get('/:id', requireArticle('id', { include: [genreInclude] }), async (req, res, next) => {
  try {
    const article = req.article;
    const likesCounts = await getLikesCounts([article.id]);
    const tokenUser = getOptionalTokenUser(req);
    const likedByMe = tokenUser
      ? (await ArticleLike.count({
          where: { articleId: article.id, userId: tokenUser.id },
        })) > 0
      : false;
    res.json({
      ...toArticleJson(article),
      likesCount: likesCounts.get(article.id) ?? 0,
      likedByMe,
    });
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
    const { genres, ...articleData } = parsed.data;
    const { rows, unknown } = await findGenresByName(genres);
    if (unknown.length > 0) {
      next(AppError.badRequest(`Unknown genres: ${unknown.join(', ')}`));
      return;
    }

    const { id: userId } = req.tokenUser;
    const embedding = await embedArticle(articleData);
    const created = await Article.create({ ...articleData, userId, embedding });
    await created.setGenres(rows);
    const { embedding: _omit, ...data } = created.toJSON();
    res.status(201).json({ data: { ...data, genres: genreNames(rows) } });
  } catch (error) {
    next(error);
  }
});

articlesRouter.put('/:id', requireAuth, validateArticleUpdate, requireArticle('id', { include: [genreInclude] }), async (req, res, next) => {
  try {
    const article = req.article;
    if (article.userId !== req.tokenUser.id) {
      next(new AppError(403, 'FORBIDDEN', 'Forbidden'));
      return;
    }

    const { genres, ...updates } = req.articleUpdates;
    if (genres !== undefined) {
      const { rows, unknown } = await findGenresByName(genres);
      if (unknown.length > 0) {
        next(AppError.badRequest(`Unknown genres: ${unknown.join(', ')}`));
        return;
      }
      await article.setGenres(rows);
      article.genres = rows;
    }

    if (Object.keys(updates).length === 0) {
      res.json({ data: toArticleJson(article) });
      return;
    }

    const hasEmbeddingInputChanged =
      (updates.title !== undefined && updates.title !== article.title) ||
      (updates.description !== undefined &&
        updates.description !== article.description);

    if (!hasEmbeddingInputChanged) {
      const updated = await article.update(updates);
      res.json({ data: toArticleJson(updated) });
      return;
    }

    const merged = {
      title: updates.title ?? article.title,
      description: updates.description ?? article.description,
      text: updates.text ?? article.text,
    };

    const embedding = await embedArticle(merged);
    const updated = await article.update({ ...merged, embedding });
    res.json({ data: toArticleJson(updated) });
  } catch (error) {
    next(error);
  }
});

articlesRouter.delete('/:id', requireAuth, requireArticle('id'), async (req, res, next) => {
  try {
    const article = req.article;
    if (article.userId !== req.tokenUser.id) {
      next(new AppError(403, 'FORBIDDEN', 'Forbidden'));
      return;
    }
    await article.destroy();
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

export default articlesRouter;
