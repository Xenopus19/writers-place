import type { z } from 'zod';
import { Article, ArticleLike, Genre } from '../models/index.js';
import type {
  createArticleSchema,
  listArticlesSchema,
  updateArticleSchema,
} from '../schemas/articleSchema.js';
import { getLikesCounts } from '../util/articleLikes.js';
import { genreInclude, genreNames, toArticleJson } from '../util/articleSerialization.js';
import { AppError } from '../util/appError.js';
import { embedArticle, embedQuery, findNearestArticles } from '../util/embeddings.js';

export { genreInclude } from '../util/articleSerialization.js';

const findGenresByName = async (names: string[]) => {
  const uniqueNames = [...new Set(names)];
  const rows = await Genre.findAll({ where: { name: uniqueNames } });
  const found = new Set(rows.map((genre) => genre.name));
  const unknown = uniqueNames.filter((name) => !found.has(name));
  if (unknown.length > 0) {
    throw AppError.badRequest(`Unknown genres: ${unknown.join(', ')}`);
  }
  return rows;
};

const requireOwner = (article: Article, userId: string) => {
  if (article.userId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'Forbidden');
  }
};

const PAGE_SIZE = 4;

export const listArticles = async ({ genre, limit, page }: z.infer<typeof listArticlesSchema>) => {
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
    if (!genreRow) return [];
    idFilter = (genreRow.articles ?? []).map((article) => article.id);
  }

  const pageSize = limit ?? PAGE_SIZE;
  const articles = await Article.findAll({
    where: idFilter ? { id: idFilter } : undefined,
    include: [genreInclude],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: page === undefined ? limit : pageSize,
    offset: page === undefined ? undefined : (page - 1) * pageSize,
  });
  const likesCounts = await getLikesCounts(articles.map((article) => article.id));
  return articles.map((article) => ({
    ...toArticleJson(article),
    likesCount: likesCounts.get(article.id) ?? 0,
  }));
};

export const searchArticles = async (query: string, limit: number) => {
  const vector = await embedQuery(query);
  const articles = await findNearestArticles(vector, limit);
  if (articles.length === 0) return [];

  const withGenres = await Article.findAll({
    where: { id: articles.map((article) => article.id) },
    include: [genreInclude],
  });
  const byId = new Map(withGenres.map((article) => [article.id, article]));
  const likesCounts = await getLikesCounts(withGenres.map((article) => article.id));
  return articles.flatMap((article) => {
    const full = byId.get(article.id);
    return full
      ? [{ ...toArticleJson(full), likesCount: likesCounts.get(full.id) ?? 0 }]
      : [];
  });
};

export const getArticle = async (article: Article, user: { id: string } | null) => {
  const likesCounts = await getLikesCounts([article.id]);
  const likedByMe = user
    ? (await ArticleLike.count({
        where: { articleId: article.id, userId: user.id },
      })) > 0
    : false;
  return {
    ...toArticleJson(article),
    likesCount: likesCounts.get(article.id) ?? 0,
    likedByMe,
  };
};

export const createArticle = async (input: z.infer<typeof createArticleSchema>, userId: string) => {
  const { genres, ...articleData } = input;
  const rows = await findGenresByName(genres);
  const embedding = await embedArticle(articleData);
  const created = await Article.create({ ...articleData, userId, embedding });
  await created.setGenres(rows);
  const { embedding: _omit, ...data } = created.toJSON();
  return { ...data, genres: genreNames(rows) };
};

export const updateArticle = async (
  article: Article,
  userId: string,
  input: z.infer<typeof updateArticleSchema>
) => {
  requireOwner(article, userId);
  const { genres, ...updates } = input;
  if (genres !== undefined) {
    const rows = await findGenresByName(genres);
    await article.setGenres(rows);
    article.genres = rows;
  }

  if (Object.keys(updates).length === 0) return toArticleJson(article);

  const hasEmbeddingInputChanged =
    (updates.title !== undefined && updates.title !== article.title) ||
    (updates.description !== undefined &&
      updates.description !== article.description);

  if (!hasEmbeddingInputChanged) {
    return toArticleJson(await article.update(updates));
  }

  const merged = {
    title: updates.title ?? article.title,
    description: updates.description ?? article.description,
    text: updates.text ?? article.text,
  };
  const embedding = await embedArticle(merged);
  return toArticleJson(await article.update({ ...merged, embedding }));
};

export const deleteArticle = async (article: Article, userId: string) => {
  requireOwner(article, userId);
  await article.destroy();
};
