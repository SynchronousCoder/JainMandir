import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { AdminUser } from '../models';
import { HttpError } from '../utils/errors';

export type Role = 'ADMIN' | 'OPERATOR';
declare global { namespace Express { interface Request { user?: { id: any; name: string; role: Role; username: string } } } }

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : (typeof req.query.token === 'string' ? req.query.token : '');
    if (!token) throw new HttpError(401, 'Authentication required');
    let payload: any;
    try { payload = jwt.verify(token, config.jwtSecret); } catch { throw new HttpError(401, 'Invalid or expired token'); }
    const user = await AdminUser.findById(payload.sub).lean();
    if (!user || !user.active) throw new HttpError(401, 'Account is inactive or missing');
    req.user = { id: user._id, name: user.name, role: user.role as Role, username: user.username };
    next();
  } catch (e) { next(e); }
}
export const requireRole = (...roles: Role[]) => (req: Request, _res: Response, next: NextFunction) =>
  roles.includes(req.user!.role) ? next() : next(new HttpError(403, 'You do not have permission for this action'));
