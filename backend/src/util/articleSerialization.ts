import type { Includeable } from 'sequelize';
import { Article, Genre } from '../models/index.js';

export const genreInclude: Includeable = {
  model: Genre,
  as: 'genres',
  attributes: ['name'],
  through: { attributes: [] },
};

export const genreNames = (genres: Genre[] | undefined): string[] =>
  (genres ?? []).map((genre) => genre.name).sort();

export const toArticleJson = (article: Article) => {
  const { embedding: _omit, ...data } = article.toJSON();
  return { ...data, genres: genreNames(article.genres) };
};
