import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { randomInt } from 'node:crypto';
import { pool, query } from '../db/index.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError, sendCreated } from '../utils/http.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email().transform((value) => value.toLowerCase()),
  phone: z.string().min(9),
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
      'INSERT INTO users (name, email, phone, password_hash, role) VALUES ($1, $2, $3, $4, $5) RETURNING id, name, email, phone, role, preferred_language',
      [name, email, phone, passwordHash, role]
    );
    const user = rows[0];
    if (role === 'vendor') {
      await client.query(
        'INSERT INTO vendors (user_id, business_name, kebele, description) VALUES ($1, $2, $3, $4)',
        [user.id, businessName, kebele || 'Mekelle', 'Pending approval by marketplace admin']
      );
    }
    await client.query('COMMIT');
    sendCreated(res, { user, token: signToken(user) });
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
  res.json({
    data: {
      twoFactorRequired: true,
      challengeId: challenge.id,
      maskedPhone: maskPhone(user.phone),
      expiresAt: challenge.expires_at,
      developmentCode: challenge.code
    }
  });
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
  res.json({ data: { user, token: signToken(user) } });
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  res.json({ data: req.user });
}));

router.patch('/me', authenticate, validate(z.object({
  name: z.string().min(2).optional(),
  phone: z.string().min(9).optional(),
  preferred_language: z.enum(['en', 'ti', 'am']).optional()
})), asyncHandler(async (req, res) => {
  const nextUser = { ...req.user, ...req.body };
  const { rows } = await query(
    'UPDATE users SET name = $1, phone = $2, preferred_language = $3, updated_at = now() WHERE id = $4 RETURNING id, name, email, phone, role, preferred_language',
    [nextUser.name, nextUser.phone, nextUser.preferred_language, req.user.id]
  );
  res.json({ data: rows[0] });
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
  await query(
    'INSERT INTO notifications (user_id, channel, message) VALUES ($1, $2, $3)',
    [user.id, 'sms_placeholder', `Your Mekelle Market verification code is ${code}. It expires in 10 minutes.`]
  );
  return { ...rows[0], code };
}

function maskPhone(phone) {
  if (!phone || phone.length < 5) return 'your phone';
  return `${phone.slice(0, 4)}****${phone.slice(-3)}`;
}
