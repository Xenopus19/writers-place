import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import { AppError } from '../util/appError.js';
import type { TokenUser } from '../util/auth.js';
import { JWT_SECRET } from '../util/config.js';

export const login = async (username: string, password: string) => {
  const user = await User.scope('withPassword').findOne({ where: { username } });
  if (!user) {
    throw new AppError(400, 'INVALID_CREDENTIALS', 'Login error: User not found');
  }

  const isPasswordCorrect = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordCorrect) {
    throw new AppError(400, 'INVALID_CREDENTIALS', 'Login error: Invalid credentials.');
  }

  const tokenUser: TokenUser = { id: user.id, username: user.username };
  const token = jwt.sign(tokenUser, JWT_SECRET);
  return { token, user: tokenUser };
};
