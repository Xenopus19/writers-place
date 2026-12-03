import bcrypt from 'bcryptjs';
import { Article, User } from '../models/index.js';
import type { CreateUserInput } from '../schemas/createUserSchema.js';
import { AppError } from '../util/appError.js';
import { getLikesCounts } from '../util/articleLikes.js';
import { genreInclude, toArticleJson } from '../util/articleSerialization.js';

export const getUser = async (id: string) => {
  const user = await User.findByPk(id);
  if (!user) throw AppError.notFound('User not found');
  return user;
};

export const listUserArticles = async (userId: string) => {
  await getUser(userId);
  const articles = await Article.findAll({
    where: { userId },
    include: [genreInclude],
    order: [['createdAt', 'DESC']],
  });
  const likesCounts = await getLikesCounts(articles.map((article) => article.id));
  return articles.map((article) => ({
    ...toArticleJson(article),
    likesCount: likesCounts.get(article.id) ?? 0,
  }));
};

export const createUser = async (input: CreateUserInput) => {
  const { password, ...noPasswordUser } = input;
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ ...noPasswordUser, passwordHash });
  const { passwordHash: _omit, ...data } = user.toJSON();
  return data;
};
