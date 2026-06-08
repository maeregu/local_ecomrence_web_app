import jwt from 'jsonwebtoken';
import { query } from '../db/index.js';
import { HttpError } from '../utils/http.js';

const jwtSecret = process.env.JWT_SECRET || 'change-this-in-production';

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: '7d' });
}

export async function authenticate(req, _res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(new HttpError(401, 'Authentication required'));

  try {
    const payload = jwt.verify(header.slice(7), jwtSecret);
    const { rows } = await query(
      'SELECT id, name, email, phone, role, preferred_language FROM users WHERE id = $1',
      [payload.sub]
    );
    if (!rows[0]) throw new HttpError(401, 'User not found');
    req.user = rows[0];
    next();
  } catch {
    next(new HttpError(401, 'Invalid or expired token'));
  }
}

export function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new HttpError(401, 'Authentication required'));
    if (!roles.includes(req.user.role)) return next(new HttpError(403, 'Insufficient permissions'));
    next();
  };
}
