import { Request, Response, NextFunction } from 'express';
import { ZodError, ZodType } from 'zod';
import { HttpError } from '../utils/errors';

export const validate = <T>(schema: ZodType<T>, src: 'body' | 'query' = 'body') => (req: Request, _res: Response, next: NextFunction) => {
  const r = schema.safeParse(req[src]);
  if (!r.success) return next(r.error);
  if (src === 'body') req.body = r.data; else (req as any).validQuery = r.data;
  next();
};
export const wrap = (fn: (req: Request, res: Response) => Promise<any>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) return res.status(400).json({ error: 'Validation failed', details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });
  if (err?.code === 11000) return res.status(409).json({ error: 'Duplicate value', details: err.keyValue });
  if (err?.name === 'ValidationError') return res.status(400).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
}
