import { Router, type RequestHandler } from 'express';
import {
  createCommentSchema,
  updateCommentSchema,
} from '@writers-place/shared';
import { z } from 'zod';
import type { Comment } from '../models/index.js';
import {
  createComment,
  deleteComment,
  findComment,
  listComments,
  updateComment,
} from '../services/comments.js';
import { requireArticle } from '../util/articleLookup.js';
import { requireAuth } from '../util/auth.js';

const commentsRouter = Router({ mergeParams: true });
const lookupArticle = requireArticle('articleId', { attributes: ['id'] });
const commentIdSchema = z.uuid();
declare module 'express-serve-static-core' {
  interface Request {
    comment: Comment;
  }
}

const lookupComment: RequestHandler = async (req, _res, next) => {
  const parsed = commentIdSchema.safeParse(req.params.commentId);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  try {
    req.comment = await findComment(parsed.data, req.article.id);
    next();
  } catch (error) {
    next(error);
  }
};

commentsRouter.get('/', lookupArticle, async (req, res, next) => {
  try {
    res.json(await listComments(req.article.id));
  } catch (error) {
    next(error);
  }
});

commentsRouter.put(
  '/:commentId',
  requireAuth,
  lookupArticle,
  lookupComment,
  async (req, res, next) => {
    const parsed = updateCommentSchema.safeParse(req.body);
    if (!parsed.success) {
      next(parsed.error);
      return;
    }

    try {
      const comment = await updateComment(req.comment, req.tokenUser.id, parsed.data.text);
      res.json({ data: comment });
    } catch (error) {
      next(error);
    }
  },
);

commentsRouter.delete(
  '/:commentId',
  requireAuth,
  lookupArticle,
  lookupComment,
  async (req, res, next) => {
    try {
      await deleteComment(req.comment, req.tokenUser.id);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  },
);

commentsRouter.post('/', requireAuth, lookupArticle, async (req, res, next) => {
  const parsed = createCommentSchema.safeParse(req.body);
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  try {
    const comment = await createComment(req.article.id, req.tokenUser.id, parsed.data.text);
    res.status(201).json({ data: comment });
  } catch (error) {
    next(error);
  }
});

export default commentsRouter;
