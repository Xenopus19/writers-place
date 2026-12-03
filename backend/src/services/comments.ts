import type { Includeable } from 'sequelize';
import { Comment, User } from '../models/index.js';
import { AppError } from '../util/appError.js';

const authorInclude: Includeable = {
  model: User,
  as: 'user',
  attributes: ['id', 'username', 'name', 'avatarUrl'],
};

const requireOwner = (comment: Comment, userId: string) => {
  if (comment.userId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'Forbidden');
  }
};

export const findComment = async (id: string, articleId: string) => {
  const comment = await Comment.findOne({ where: { id, articleId } });
  if (!comment) throw AppError.notFound('Comment not found');
  return comment;
};

export const listComments = (articleId: string) =>
  Comment.findAll({
    where: { articleId },
    include: [authorInclude],
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
  });

export const createComment = async (articleId: string, userId: string, text: string) => {
  const created = await Comment.create({ articleId, userId, text });
  const comment = await Comment.findByPk(created.id, { include: [authorInclude] });
  if (!comment) throw new Error('Created comment could not be loaded');
  return comment;
};

export const updateComment = async (comment: Comment, userId: string, text: string) => {
  requireOwner(comment, userId);
  await comment.update({ text });
  const updated = await Comment.findByPk(comment.id, { include: [authorInclude] });
  if (!updated) throw new Error('Updated comment could not be loaded');
  return updated;
};

export const deleteComment = async (comment: Comment, userId: string) => {
  requireOwner(comment, userId);
  await comment.destroy();
};
