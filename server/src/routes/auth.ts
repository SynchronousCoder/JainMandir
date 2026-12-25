import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { AdminUser } from '../models';
import { config } from '../config';
import { HttpError } from '../utils/errors';
import { validate, wrap } from '../middleware/error';
import { authenticate } from '../middleware/auth';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many login attempts, try again later' } });
const DUMMY = bcrypt.hashSync('dummy-password', 10);

r.post('/login', limiter, validate(z.object({ username: z.string().min(1), password: z.string().min(1) })), wrap(async (req, res) => {
  const { username, password } = req.body;
  const user = await AdminUser.findOne({ username: username.toLowerCase() });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY);
  if (!user || !ok || !user.active) throw new HttpError(401, 'Invalid username or password');
  user.lastLogin = new Date(); await user.save();
  const token = jwt.sign({ sub: user._id.toString(), role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn as any });
  res.json({ token, user: { id: user._id, name: user.name, username: user.username, role: user.role } });
}));
r.get('/me', authenticate, (req, res) => res.json({ user: req.user }));
export default r;
