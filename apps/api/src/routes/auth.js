import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { randomInt } from 'node:crypto';
import { pool, query } from '../db/index.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError, sendCreated } from '../utils/http.js';
import {
  createSession,
  recordSecurityEvent,
  revokeSession
} from '../services/customerDashboardService.js';
import { publishDomainEvent, DomainEvents } from '../services/eventBus.js';
import { loadEnvConfig } from '../config/env.js';

const router = Router();
const { allowDev2faCode } = loadEnvConfig();

router.use(rateLimit({
  windowMs: 15 * 60_000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Try again later.' }
}));

const phoneSchema = z.string().regex(/^(\+251|0)[79]\d{8}$/, 'Enter a valid Ethiopian phone number');

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email().transform((value) => value.toLowerCase()),
  phone: phoneSchema,
  password: z.string().min(8),
  role: z.enum(['vendor', 'customer']).default('customer'),
  businessName: z.string().min(2).optional(),
  kebele: z.string().optional()
});

router.post('/register', validate(registerSchema), asyncHandler(async (req, res) => {
  const { name, email, phone, password, role, businessName, kebele } = req.body;
  if (role === 'vendor' && !businessName) throw new HttpError(422, 'Vendor registration requires a business name');

  const passwordHash = await bcrypt.hash(password, 12);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO users (name, first_name, last_name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, name, first_name, last_name, email, phone, role, preferred_language, profile_picture_url, last_login_at`,
      [name, name.split(' ')[0], name.split(' ').slice(1).join(' ') || null, email, phone, passwordHash, role]
    );
    const user = rows[0];
    if (role === 'vendor') {
      const vendorResult = await client.query(
        `INSERT INTO vendors (user_id, business_name, kebele, description, status)
         VALUES ($1, $2, $3, $4, 'pending')
         RETURNING id, status`,
        [user.id, businessName, kebele || 'Mekelle', 'Pending approval by marketplace admin']
      );
      user.vendorId = vendorResult.rows[0].id;
      user.vendorStatus = vendorResult.rows[0].status;
    }
    await client.query('COMMIT');
    if (role === 'vendor') {
      const admins = await query("SELECT id FROM users WHERE role = 'admin'");
      await publishDomainEvent(DomainEvents.ADMIN_VENDOR_APPLICATION, {
        vendorId: user.vendorId,
        businessName,
        adminUserIds: admins.rows.map((a) => a.id)
      }, { idempotencyKey: `admin.vendor_app:${user.vendorId}` });
    }
    const sessionId = await createSession(user.id, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip
    });
    sendCreated(res, { user, token: signToken(user, sessionId) });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    if (error.code === '23505') throw new HttpError(409, 'Email or phone already registered');
    throw error;
  } finally {
    client.release();
  }
}));

router.post('/login', validate(z.object({
  email: z.string().email().transform((value) => value.toLowerCase()),
  password: z.string().min(1)
})), asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT * FROM users WHERE email = $1', [req.body.email]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(req.body.password, user.password_hash))) {
    throw new HttpError(401, 'Invalid email or password');
  }
  const challenge = await createLoginChallenge(user);
  const data = {
    twoFactorRequired: true,
    challengeId: challenge.id,
    maskedPhone: maskPhone(user.phone),
    expiresAt: challenge.expires_at
  };
  // OTP is delivered via SMS in production. Dev code only when explicitly allowed.
  if (allowDev2faCode) data.developmentCode = challenge.code;
  res.json({ data });
}));

router.post('/verify-2fa', validate(z.object({
  challengeId: z.string().uuid(),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code')
})), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT lc.*, u.id AS user_id, u.name, u.email, u.phone, u.role, u.preferred_language
     FROM login_challenges lc
     JOIN users u ON u.id = lc.user_id
     WHERE lc.id = $1 AND lc.consumed_at IS NULL AND lc.expires_at > now()`,
    [req.body.challengeId]
  );
  const challenge = rows[0];
  if (!challenge || !(await bcrypt.compare(req.body.code, challenge.code_hash))) {
    throw new HttpError(401, 'Invalid or expired verification code');
  }
  await query('UPDATE login_challenges SET consumed_at = now() WHERE id = $1', [req.body.challengeId]);
  const user = {
    id: challenge.user_id,
    name: challenge.name,
    email: challenge.email,
    phone: challenge.phone,
    role: challenge.role,
    preferred_language: challenge.preferred_language
  };
  const sessionId = await createSession(user.id, {
    userAgent: req.headers['user-agent'],
    ipAddress: req.ip
  });
  await query('UPDATE users SET last_login_at = now(), updated_at = now() WHERE id = $1', [user.id]);
  await recordSecurityEvent(user.id, 'login_success', 'Signed in successfully', req.ip);
  await publishDomainEvent(DomainEvents.LOGIN_SUCCESS, {
    userId: user.id,
    sessionId,
    loginAt: new Date().toISOString()
  }, { idempotencyKey: `security.login:${user.id}:${sessionId}` });
  const profile = await query(
    `SELECT id, name, first_name, last_name, email, phone, role, preferred_language, profile_picture_url, last_login_at
     FROM users WHERE id = $1`,
    [user.id]
  );
  res.json({ data: { user: profile.rows[0], token: signToken(profile.rows[0], sessionId) } });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const user = { ...req.user };
  if (user.role === 'vendor') {
    const vendor = await query(
      'SELECT id, status, business_name FROM vendors WHERE user_id = $1',
      [user.id]
    );
    if (vendor.rows[0]) {
      user.vendorId = vendor.rows[0].id;
      user.vendorStatus = vendor.rows[0].status;
      user.businessName = vendor.rows[0].business_name;
    }
  }
  res.json({ data: user });
}));

router.patch('/me', authenticate, validate(z.object({
  name: z.string().min(2).optional(),
  first_name: z.string().min(1).optional(),
  last_name: z.string().min(1).optional(),
  phone: phoneSchema.optional(),
  preferred_language: z.enum(['en', 'ti', 'am']).optional()
})), asyncHandler(async (req, res) => {
  const firstName = req.body.first_name ?? req.user.first_name;
  const lastName = req.body.last_name ?? req.user.last_name;
  const fullName = req.body.name || [firstName, lastName].filter(Boolean).join(' ').trim() || req.user.name;
  const nextUser = {
    ...req.user,
    ...req.body,
    name: fullName,
    first_name: firstName,
    last_name: lastName
  };
  const { rows } = await query(
    `UPDATE users SET name = $1, first_name = $2, last_name = $3, phone = $4, preferred_language = $5, updated_at = now()
     WHERE id = $6
     RETURNING id, name, first_name, last_name, email, phone, role, preferred_language, profile_picture_url, last_login_at`,
    [nextUser.name, nextUser.first_name, nextUser.last_name, nextUser.phone, nextUser.preferred_language, req.user.id]
  );
  res.json({ data: rows[0] });
}));

router.post('/logout', authenticate, asyncHandler(async (req, res) => {
  if (req.sessionId) await revokeSession(req.user.id, req.sessionId);
  res.json({ data: { ok: true } });
}));

export default router;

async function createLoginChallenge(user) {
  const code = String(randomInt(100000, 1000000));
  const codeHash = await bcrypt.hash(code, 12);
  await query('UPDATE login_challenges SET consumed_at = now() WHERE user_id = $1 AND consumed_at IS NULL', [user.id]);
  const { rows } = await query(
    `INSERT INTO login_challenges (user_id, code_hash, expires_at)
     VALUES ($1, $2, now() + interval '10 minutes')
     RETURNING id, expires_at`,
    [user.id, codeHash]
  );
  await publishDomainEvent(DomainEvents.SECURITY_ALERT, {
    userId: user.id,
    message: `Your Mekelle Market verification code is ${code}. It expires in 10 minutes.`,
    idempotencyKey: `security.otp:${rows[0].id}`
  });
  return { ...rows[0], code };
}

function maskPhone(phone) {
  if (!phone || phone.length < 5) return 'your phone';
  return `${phone.slice(0, 4)}****${phone.slice(-3)}`;
}
