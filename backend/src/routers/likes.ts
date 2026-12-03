import { Router } from 'express';
import { likeArticle, unlikeArticle } from '../services/likes.js';
import { requireArticle } from '../util/articleLookup.js';
import { requireAuth } from '../util/auth.js';

const likesRouter = Router({ mergeParams: true });
likesRouter.use(requireAuth);
likesRouter.use(requireArticle('articleId', { attributes: ['id'] }));

likesRouter.post<{ articleId: string }>('/', async (req, res, next) => {
  try {
    const articleId = String(req.params.articleId);
    const likesCount = await likeArticle(articleId, req.tokenUser.id);
    res.json({ likesCount });
  } catch (error) {
    next(error);
  }
});

likesRouter.delete<{ articleId: string }>('/', async (req, res, next) => {
  try {
    const articleId = String(req.params.articleId);
    const likesCount = await unlikeArticle(articleId, req.tokenUser.id);
    res.json({ likesCount });
  } catch (error) {
    next(error);
  }
});

export default likesRouter;
