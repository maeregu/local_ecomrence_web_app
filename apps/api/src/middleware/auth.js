import jwt from 'jsonwebtoken';
import { query } from '../db/index.js';
import { HttpError } from '../utils/http.js';
import { isSessionActive, touchSession } from '../services/customerDashboardService.js';
import { loadEnvConfig } from '../config/env.js';

const { jwtSecret } = loadEnvConfig();

const USER_FIELDS = `id, name, first_name, last_name, email, phone, role, preferred_language, profile_picture_url, last_login_at, is_suspended`;

export function signToken(user, sessionId = null) {
  const payload = { sub: user.id, role: user.role };
  if (sessionId) payload.sid = sessionId;
  return jwt.sign(payload, jwtSecret, { expiresIn: '7d' });
}

export async function authenticate(req, _res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next(new HttpError(401, 'Authentication required'));

  try {
    const payload = jwt.verify(header.slice(7), jwtSecret);
    if (payload.sid) {
      const active = await isSessionActive(payload.sid);
      if (!active) return next(new HttpError(401, 'Session expired. Please sign in again.'));
      touchSession(payload.sid).catch(() => {});
      req.sessionId = payload.sid;
    }

    const { rows } = await query(`SELECT ${USER_FIELDS} FROM users WHERE id = $1`, [payload.sub]);
    if (!rows[0]) throw new HttpError(401, 'User not found');
    if (rows[0].is_suspended) {
      return next(new HttpError(403, 'Account suspended. Contact support.'));
    }
    req.user = rows[0];
    next();
  } catch (error) {
    if (error instanceof HttpError) return next(error);
    next(new HttpError(401, 'Invalid or expired token'));
  }
}

export async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return next();
  try {
    const payload = jwt.verify(header.slice(7), jwtSecret);
    const { rows } = await query(
      `SELECT ${USER_FIELDS} FROM users WHERE id = $1 AND is_suspended = false`,
      [payload.sub]
    );
    if (rows[0]) req.user = rows[0];
  } catch {
    // ignore invalid token for optional auth
  }
  next();
}

export function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new HttpError(401, 'Authentication required'));
    if (!roles.includes(req.user.role)) return next(new HttpError(403, 'Insufficient permissions'));
    next();
  };
}
