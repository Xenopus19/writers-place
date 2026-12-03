import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from './config.js';
import { AppError } from './appError.js';

export interface TokenUser {
  id: string;
  username: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    tokenUser: TokenUser;
  }
}

export const getOptionalTokenUser = (req: Request): TokenUser | null => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return null;
  }

  try {
    return jwt.verify(header.slice(7), JWT_SECRET) as TokenUser;
  } catch {
    return null;
  }
};

export const requireAuth =(req: Request, _res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    next(new AppError(401, 'UNAUTHORIZED', 'Token missing'));
    return;
  }

  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET) as TokenUser;
    Object.assign(req, { tokenUser: payload });
  } catch {
    next(new AppError(401, 'UNAUTHORIZED', 'Invalid token'));
    return;
  }
  next();
};
