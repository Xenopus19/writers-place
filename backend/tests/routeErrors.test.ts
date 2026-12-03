import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UniqueConstraintError, ValidationErrorItem } from 'sequelize';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  articleFindAll: vi.fn(),
  articleFindByPk: vi.fn(),
  articleCreate: vi.fn(),
  genreFindAll: vi.fn(),
  genreFindOne: vi.fn(),
  likeCount: vi.fn(),
  getLikesCounts: vi.fn(),
  findNearestArticles: vi.fn(),
  userFindByPk: vi.fn(),
  userFindOne: vi.fn(),
  userCreate: vi.fn(),
  commentFindAll: vi.fn(),
  commentFindByPk: vi.fn(),
  commentCreate: vi.fn(),
  likeBulkCreate: vi.fn(),
  likeDestroy: vi.fn(),
  getUploadUrl: vi.fn(),
  embedArticle: vi.fn(),
  embedQuery: vi.fn(),
}));

vi.mock('../src/models/index.js', () => ({
  Article: {
    findAll: mocks.articleFindAll,
    findByPk: mocks.articleFindByPk,
    create: mocks.articleCreate,
  },
  Genre: { findAll: mocks.genreFindAll, findOne: mocks.genreFindOne },
  User: {
    findByPk: mocks.userFindByPk,
    create: mocks.userCreate,
    scope: () => ({ findOne: mocks.userFindOne }),
  },
  Comment: { findAll: mocks.commentFindAll, findByPk: mocks.commentFindByPk, create: mocks.commentCreate },
  ArticleLike: { bulkCreate: mocks.likeBulkCreate, destroy: mocks.likeDestroy, count: mocks.likeCount },
}));
vi.mock('../src/util/embeddings.js', () => ({
  embedArticle: mocks.embedArticle,
  embedQuery: mocks.embedQuery,
  findNearestArticles: mocks.findNearestArticles,
}));
vi.mock('../src/util/articleLikes.js', () => ({ getLikesCounts: mocks.getLikesCounts }));
vi.mock('../src/util/s3.js', () => ({ getUploadUrl: mocks.getUploadUrl }));

import { app } from '../src/app.js';
import { JWT_SECRET } from '../src/util/config.js';

const articleId = randomUUID();
const userId = randomUUID();
const token = jwt.sign({ id: userId, username: 'test' }, JWT_SECRET);
const authorization = `Bearer ${token}`;
const articleUrl = `/api/articles/${articleId}`;
const internalError = {
  status: 500,
  code: 'INTERNAL_SERVER_ERROR',
  message: 'Internal server error',
};

describe('route error handling', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.articleFindByPk.mockResolvedValue({ id: articleId, userId });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses the validation error format across routes and article lookup', async () => {
    const responses = await Promise.all([
      request(app).get('/api/articles?genre='),
      request(app).get('/api/articles/search?q='),
      request(app).get('/api/articles/not-a-uuid'),
      request(app).post('/api/articles').set('Authorization', authorization).send({}),
      request(app).put(articleUrl).set('Authorization', authorization).send({}),
      request(app).post(`${articleUrl}/comments`).set('Authorization', authorization).send({}),
      request(app).post('/api/images').send({}),
      request(app).post('/api/users').send({}),
      request(app).post('/api/login').send({}),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Validation error',
        errors: expect.arrayContaining([
          expect.objectContaining({ field: expect.any(String), message: expect.any(String) }),
        ]),
      });
    }
  });

  it('paginates article listings with a stable order and supports genre and limit', async () => {
    mocks.articleFindAll.mockResolvedValue([]);
    mocks.getLikesCounts.mockResolvedValue(new Map());
    mocks.genreFindOne.mockResolvedValue({ articles: [{ id: articleId }] });

    await request(app).get('/api/articles?page=1').expect(200, []);
    expect(mocks.articleFindAll).toHaveBeenLastCalledWith(expect.objectContaining({
      limit: 4, offset: 0, order: [['createdAt', 'DESC'], ['id', 'DESC']],
    }));

    await request(app).get('/api/articles?page=2').expect(200, []);
    expect(mocks.articleFindAll).toHaveBeenLastCalledWith(expect.objectContaining({
      limit: 4, offset: 4,
    }));

    await request(app).get('/api/articles?page=2&limit=3&genre=Fiction').expect(200, []);
    expect(mocks.articleFindAll).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { id: [articleId] }, limit: 3, offset: 3,
    }));

    await request(app).get('/api/articles?limit=2').expect(200, []);
    expect(mocks.articleFindAll).toHaveBeenLastCalledWith(expect.objectContaining({
      limit: 2, offset: undefined,
    }));
    await request(app).get('/api/articles').expect(200, []);
    expect(mocks.articleFindAll).toHaveBeenLastCalledWith(expect.objectContaining({
      limit: undefined, offset: undefined,
    }));
  });

  it('rejects invalid article pages before querying', async () => {
    for (const page of ['0', '-1', '1.5', 'abc', '', '180143985094820']) {
      const response = await request(app).get('/api/articles').query({ page }).expect(400);
      expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    }
    expect(mocks.articleFindAll).not.toHaveBeenCalled();
  });

  it('returns structured authentication, not-found, and forbidden errors', async () => {
    await request(app).get('/api/users/me').expect(401, {
      status: 401, code: 'UNAUTHORIZED', message: 'Token missing',
    });
    await request(app).get('/api/users/me').set('Authorization', 'Bearer invalid').expect(401, {
      status: 401, code: 'UNAUTHORIZED', message: 'Invalid token',
    });
    mocks.userFindByPk.mockResolvedValueOnce(null);
    await request(app).get('/api/users/me').set('Authorization', authorization).expect(404, {
      status: 404, code: 'NOT_FOUND', message: 'User not found',
    });
    mocks.articleFindByPk.mockResolvedValueOnce(null);
    await request(app).get(articleUrl).expect(404, {
      status: 404, code: 'NOT_FOUND', message: 'Article not found',
    });
    mocks.articleFindByPk.mockResolvedValue({ id: articleId, userId: randomUUID() });
    await request(app).put(articleUrl).set('Authorization', authorization).send({ text: 'updated' }).expect(403, {
      status: 403, code: 'FORBIDDEN', message: 'Forbidden',
    });
    await request(app).delete(articleUrl).set('Authorization', authorization).expect(403, {
      status: 403, code: 'FORBIDDEN', message: 'Forbidden',
    });
  });

  it('reports unknown genres using AppError for article creation and updates', async () => {
    mocks.genreFindAll.mockResolvedValue([]);
    await request(app).post('/api/articles').set('Authorization', authorization)
      .send({ title: 'Title', description: 'Description', text: 'Text', genres: ['Unknown'] })
      .expect(400, { status: 400, code: 'VALIDATION_ERROR', message: 'Unknown genres: Unknown' });
    await request(app).put(articleUrl).set('Authorization', authorization)
      .send({ genres: ['Unknown'] })
      .expect(400, { status: 400, code: 'VALIDATION_ERROR', message: 'Unknown genres: Unknown' });
  });

  it('handles invalid credentials without converting unexpected login failures to 400', async () => {
    mocks.userFindOne.mockResolvedValueOnce(null);
    await request(app).post('/api/login').send({ username: 'test', password: 'wrong' })
      .expect(400, { status: 400, code: 'INVALID_CREDENTIALS', message: 'Login error: User not found' });
    mocks.userFindOne.mockResolvedValueOnce({ passwordHash: await bcrypt.hash('correct', 4) });
    await request(app).post('/api/login').send({ username: 'test', password: 'wrong' })
      .expect(400, { status: 400, code: 'INVALID_CREDENTIALS', message: 'Login error: Invalid credentials.' });
    mocks.userFindOne.mockRejectedValueOnce(new Error('database details'));
    await request(app).post('/api/login').send({ username: 'test', password: 'wrong' })
      .expect(500, internalError);
  });

  it('forwards unique constraint errors to the central handler', async () => {
    mocks.userCreate.mockRejectedValueOnce(new UniqueConstraintError({
      errors: [new ValidationErrorItem('username must be unique', 'unique violation', 'username')],
    }));
    await request(app).post('/api/users').send({
      username: 'testuser', name: 'Test User', password: 'password123', avatarUrl: 'https://example.com/avatar.png',
    }).expect(409, {
      status: 409,
      code: 'RESOURCE_EXISTS',
      message: 'Resource already exists',
      errors: [{ field: 'username', message: 'username must be unique' }],
    });
  });

  it('forwards unexpected user creation errors', async () => {
    mocks.userCreate.mockRejectedValueOnce(new Error('database details'));
    await request(app).post('/api/users').send({
      username: 'testuser', name: 'Test User', password: 'password123', avatarUrl: 'https://example.com/avatar.png',
    }).expect(500, internalError);
    expect(console.error).toHaveBeenCalledOnce();
  });

  it('forwards unexpected errors from route handlers and lookup middleware', async () => {
    const failure = new Error('private failure details');
    mocks.articleFindAll.mockRejectedValueOnce(failure);
    mocks.embedQuery.mockRejectedValueOnce(failure);
    mocks.articleFindByPk.mockRejectedValueOnce(failure);
    mocks.genreFindAll.mockRejectedValueOnce(failure);
    mocks.getUploadUrl.mockRejectedValueOnce(failure);
    mocks.commentFindAll.mockRejectedValueOnce(failure);
    mocks.commentCreate.mockRejectedValueOnce(failure);
    mocks.likeBulkCreate.mockRejectedValueOnce(failure);
    mocks.likeDestroy.mockRejectedValueOnce(failure);
    mocks.userFindByPk.mockRejectedValueOnce(failure);

    await request(app).get('/api/articles').expect(500, internalError);
    await request(app).get('/api/articles/search?q=test').expect(500, internalError);
    await request(app).get(articleUrl).expect(500, internalError);
    await request(app).get('/api/genres').expect(500, internalError);
    await request(app).post('/api/images').send({ fileName: 'a.png', fileType: 'image/png' }).expect(500, internalError);
    await request(app).get(`${articleUrl}/comments`).expect(500, internalError);
    await request(app).post(`${articleUrl}/comments`).set('Authorization', authorization)
      .send({ text: 'comment' }).expect(500, internalError);
    await request(app).post(`${articleUrl}/likes`).set('Authorization', authorization).expect(500, internalError);
    await request(app).delete(`${articleUrl}/likes`).set('Authorization', authorization).expect(500, internalError);
    await request(app).get('/api/users/me').set('Authorization', authorization).expect(500, internalError);
    expect(console.error).toHaveBeenCalledTimes(10);
  });

  it('forwards unexpected errors during article writes', async () => {
    const failure = new Error('article write failed');
    mocks.genreFindAll.mockResolvedValue([]);
    mocks.embedArticle.mockRejectedValueOnce(failure);
    mocks.articleFindByPk.mockResolvedValueOnce({
      id: articleId, userId, title: 'old', description: 'description', update: vi.fn().mockRejectedValue(failure),
    });
    await request(app).put(articleUrl).set('Authorization', authorization)
      .send({ text: 'updated' }).expect(500, internalError);

    mocks.articleFindByPk.mockResolvedValueOnce({
      id: articleId, userId, destroy: vi.fn().mockRejectedValue(failure),
    });
    await request(app).delete(articleUrl).set('Authorization', authorization).expect(500, internalError);

    mocks.genreFindAll.mockResolvedValueOnce([{ name: 'Fiction' }]);
    await request(app).post('/api/articles').set('Authorization', authorization)
      .send({ title: 'Title', description: 'Description', text: 'Text', genres: ['Fiction'] })
      .expect(500, internalError);
    expect(console.error).toHaveBeenCalledTimes(3);
  });

  it('preserves successful login and route responses', async () => {
    mocks.userFindOne.mockResolvedValueOnce({
      id: userId, username: 'test', passwordHash: await bcrypt.hash('correct', 4),
    });
    const login = await request(app).post('/api/login')
      .send({ username: 'test', password: 'correct' }).expect(200);
    expect(login.body.user).toEqual({ id: userId, username: 'test' });
    expect(jwt.verify(login.body.token, JWT_SECRET)).toMatchObject({ id: userId, username: 'test' });

    mocks.genreFindAll.mockResolvedValueOnce([{ name: 'Fiction' }]);
    await request(app).get('/api/genres').expect(200, [{ name: 'Fiction' }]);
    mocks.getUploadUrl.mockResolvedValueOnce({ uploadUrl: 'https://example.com/upload', key: 'file' });
    await request(app).post('/api/images').send({ fileName: 'a.png', fileType: 'image/png' })
      .expect(201, { uploadUrl: 'https://example.com/upload', key: 'file' });
    mocks.userCreate.mockResolvedValueOnce({
      toJSON: () => ({ id: userId, username: 'testuser', passwordHash: 'secret' }),
    });
    await request(app).post('/api/users').send({
      username: 'testuser', name: 'Test User', password: 'password123', avatarUrl: 'https://example.com/avatar.png',
    }).expect(201, { data: { id: userId, username: 'testuser' } });
    mocks.articleFindByPk.mockResolvedValueOnce({ id: articleId, userId, destroy: vi.fn() });
    await request(app).delete(articleUrl).set('Authorization', authorization).expect(204);
  });

  it('preserves comment listing and creation, including missing reload errors', async () => {
    const comment = { id: randomUUID(), articleId, userId, text: 'Comment', user: { id: userId } };
    mocks.commentFindAll.mockResolvedValue([comment]);
    await request(app).get(`${articleUrl}/comments`).expect(200, [comment]);
    expect(mocks.commentFindAll).toHaveBeenCalledWith(expect.objectContaining({
      where: { articleId },
      include: [expect.objectContaining({ as: 'user', attributes: ['id', 'username', 'name', 'avatarUrl'] })],
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
    }));

    mocks.commentCreate.mockResolvedValue({ id: comment.id });
    mocks.commentFindByPk.mockResolvedValueOnce(comment).mockResolvedValueOnce(null);
    await request(app).post(`${articleUrl}/comments`).set('Authorization', authorization)
      .send({ text: '  Comment  ' }).expect(201, { data: comment });
    expect(mocks.commentCreate).toHaveBeenCalledWith({ articleId, userId, text: 'Comment' });
    expect(mocks.commentFindByPk).toHaveBeenCalledWith(comment.id, {
      include: [expect.objectContaining({ as: 'user' })],
    });
    await request(app).post(`${articleUrl}/comments`).set('Authorization', authorization)
      .send({ text: 'Comment' }).expect(500, internalError);
  });

  it('preserves like and unlike persistence and counts', async () => {
    mocks.likeCount.mockResolvedValueOnce(2).mockResolvedValueOnce(1);
    await request(app).post(`${articleUrl}/likes`).set('Authorization', authorization)
      .expect(200, { likesCount: 2 });
    expect(mocks.likeBulkCreate).toHaveBeenCalledWith(
      [{ articleId, userId }], { ignoreDuplicates: true }
    );
    await request(app).delete(`${articleUrl}/likes`).set('Authorization', authorization)
      .expect(200, { likesCount: 1 });
    expect(mocks.likeDestroy).toHaveBeenCalledWith({ where: { articleId, userId } });
    expect(mocks.likeCount).toHaveBeenCalledTimes(2);
    expect(mocks.likeCount).toHaveBeenCalledWith({ where: { articleId } });
  });

  it('hashes new user passwords and sanitizes upload names', async () => {
    mocks.userCreate.mockResolvedValue({
      toJSON: () => ({ id: userId, username: 'testuser', passwordHash: 'secret' }),
    });
    await request(app).post('/api/users').send({
      username: 'testuser', name: 'Test User', password: 'password123', avatarUrl: 'https://example.com/avatar.png',
    }).expect(201, { data: { id: userId, username: 'testuser' } });
    const createdUser = mocks.userCreate.mock.calls[0][0];
    expect(createdUser.password).toBeUndefined();
    expect(await bcrypt.compare('password123', createdUser.passwordHash)).toBe(true);

    mocks.getUploadUrl.mockResolvedValue({ uploadUrl: 'https://example.com/upload', key: 'file' });
    await request(app).post('/api/images').send({ fileName: 'a b/?.png', fileType: 'image/png' })
      .expect(201, { uploadUrl: 'https://example.com/upload', key: 'file' });
    expect(mocks.getUploadUrl).toHaveBeenCalledWith('a_b__.png', 'image/png');
  });

  it('preserves article list, search and detail responses', async () => {
    const secondId = randomUUID();
    const article = (id: string) => ({
      id,
      genres: [{ name: 'Z' }, { name: 'A' }],
      toJSON: () => ({ id, embedding: 'private' }),
    });
    const first = article(articleId);
    const second = article(secondId);
    mocks.getLikesCounts.mockResolvedValue(new Map([[articleId, 2]]));
    mocks.articleFindAll.mockResolvedValue([first, second]);
    mocks.genreFindOne.mockResolvedValue({ articles: [{ id: articleId }, { id: secondId }] });

    await request(app).get('/api/articles?genre=Fiction&limit=2').expect(200, [
      { id: articleId, genres: ['A', 'Z'], likesCount: 2 },
      { id: secondId, genres: ['A', 'Z'], likesCount: 0 },
    ]);
    expect(mocks.articleFindAll).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { id: [articleId, secondId] }, limit: 2,
    }));
    mocks.genreFindOne.mockResolvedValueOnce(null);
    await request(app).get('/api/articles?genre=Missing').expect(200, []);

    mocks.embedQuery.mockResolvedValue([1]);
    mocks.findNearestArticles.mockResolvedValue([{ id: secondId }, { id: articleId }, { id: randomUUID() }]);
    await request(app).get('/api/articles/search?q=query&limit=3').expect(200, [
      { id: secondId, genres: ['A', 'Z'], likesCount: 0 },
      { id: articleId, genres: ['A', 'Z'], likesCount: 2 },
    ]);
    expect(mocks.findNearestArticles).toHaveBeenCalledWith([1], 3);

    mocks.articleFindByPk.mockResolvedValue(first);
    mocks.likeCount.mockResolvedValue(1);
    await request(app).get(articleUrl).set('Authorization', authorization).expect(200, {
      id: articleId, genres: ['A', 'Z'], likesCount: 2, likedByMe: true,
    });
    await request(app).get(articleUrl).expect(200, {
      id: articleId, genres: ['A', 'Z'], likesCount: 2, likedByMe: false,
    });
    expect(mocks.likeCount).toHaveBeenCalledTimes(1);
  });

  it('preserves article creation and update behavior', async () => {
    const genres = [{ name: 'Z' }, { name: 'A' }];
    const setGenres = vi.fn();
    const created = { setGenres, toJSON: () => ({ id: articleId, embedding: 'private' }) };
    mocks.genreFindAll.mockResolvedValue(genres);
    mocks.embedArticle.mockResolvedValue('vector');
    mocks.articleCreate.mockResolvedValue(created);
    await request(app).post('/api/articles').set('Authorization', authorization)
      .send({ title: 'Title', description: 'Description', text: 'Text', genres: ['Z', 'A', 'Z'] })
      .expect(201, { data: { id: articleId, genres: ['A', 'Z'] } });
    expect(mocks.genreFindAll).toHaveBeenCalledWith({ where: { name: ['Z', 'A'] } });
    expect(mocks.articleCreate).toHaveBeenCalledWith({
      title: 'Title', description: 'Description', text: 'Text', userId, embedding: 'vector',
    });
    expect(setGenres).toHaveBeenCalledWith(genres);

    const existing = {
      id: articleId, userId, title: 'Old', description: 'Description', text: 'Text',
      genres: [{ name: 'Old genre' }], setGenres: vi.fn(), update: vi.fn(),
      toJSON: () => ({ id: articleId, embedding: 'private' }),
    };
    existing.update.mockResolvedValue(existing);
    mocks.articleFindByPk.mockResolvedValue(existing);
    mocks.embedArticle.mockClear();
    await request(app).put(articleUrl).set('Authorization', authorization)
      .send({ genres: ['Z', 'A'] }).expect(200, { data: { id: articleId, genres: ['A', 'Z'] } });
    expect(existing.update).not.toHaveBeenCalled();
    expect(mocks.embedArticle).not.toHaveBeenCalled();

    await request(app).put(articleUrl).set('Authorization', authorization)
      .send({ text: 'New text' }).expect(200);
    expect(existing.update).toHaveBeenLastCalledWith({ text: 'New text' });
    expect(mocks.embedArticle).not.toHaveBeenCalled();

    await request(app).put(articleUrl).set('Authorization', authorization)
      .send({ title: 'New title' }).expect(200);
    expect(mocks.embedArticle).toHaveBeenCalledWith({
      title: 'New title', description: 'Description', text: 'Text',
    });
    expect(existing.update).toHaveBeenLastCalledWith({
      title: 'New title', description: 'Description', text: 'Text', embedding: 'vector',
    });
  });
});
