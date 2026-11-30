import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  articleFindAll: vi.fn(),
  getLikesCounts: vi.fn(),
  userFindByPk: vi.fn(),
}));

vi.mock('../models/index.js', () => ({
  Article: { findAll: mocks.articleFindAll },
  Genre: class GenreModel {},
  User: { findByPk: mocks.userFindByPk },
}));

vi.mock('../util/articleLikes.js', () => ({
  getLikesCounts: mocks.getLikesCounts,
}));

import usersRouter from './users.js';
import { errorHandler } from '../util/errorHandler.js';

const app = express();
app.use('/users', usersRouter);
app.use(errorHandler);

const userId = 'c0ffee00-0000-4000-8000-000000000001';

describe('GET /users/:userId/articles', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('returns a user’s articles with genres and like counts', async () => {
    const article = {
      id: 'a0ffee00-0000-4000-8000-000000000001',
      genres: [{ name: 'Mystery' }, { name: 'Fiction' }],
      toJSON: () => ({ id: 'a0ffee00-0000-4000-8000-000000000001', embedding: 'hidden' }),
    };
    mocks.userFindByPk.mockResolvedValue({ id: userId });
    mocks.articleFindAll.mockResolvedValue([article]);
    mocks.getLikesCounts.mockResolvedValue(new Map([[article.id, 3]]));

    const response = await request(app).get(`/users/${userId}/articles`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      { id: article.id, genres: ['Fiction', 'Mystery'], likesCount: 3 },
    ]);
    expect(mocks.articleFindAll).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId },
        order: [['createdAt', 'DESC']],
      })
    );
  });

  it('rejects invalid user IDs', async () => {
    const response = await request(app).get('/users/not-a-uuid/articles');

    expect(response.status).toBe(400);
    expect(mocks.userFindByPk).not.toHaveBeenCalled();
  });

  it('returns not found for an unknown user', async () => {
    mocks.userFindByPk.mockResolvedValue(null);

    const response = await request(app).get(`/users/${userId}/articles`);

    expect(response.status).toBe(404);
    expect(mocks.articleFindAll).not.toHaveBeenCalled();
  });
});
