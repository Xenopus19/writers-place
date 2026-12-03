import { ArticleLike } from '../models/index.js';

export const likeArticle = async (articleId: string, userId: string) => {
  await ArticleLike.bulkCreate([{ articleId, userId }], { ignoreDuplicates: true });
  return ArticleLike.count({ where: { articleId } });
};

export const unlikeArticle = async (articleId: string, userId: string) => {
  await ArticleLike.destroy({ where: { articleId, userId } });
  return ArticleLike.count({ where: { articleId } });
};
