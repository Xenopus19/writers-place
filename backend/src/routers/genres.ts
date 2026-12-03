import { Router } from 'express';
import { listGenres } from '../services/genres.js';

const genresRouter = Router();

genresRouter.get('/', async (_req, res, next) => {
  try {
    const genres = await listGenres();
    res.json(genres);
  } catch (error) {
    next(error);
  }
});

export default genresRouter;
