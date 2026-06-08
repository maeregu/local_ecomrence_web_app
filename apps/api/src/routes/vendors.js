import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError, sendCreated } from '../utils/http.js';

const router = Router();

router.get('/', asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT v.*, u.name AS owner_name
     FROM vendors v JOIN users u ON u.id = v.user_id
     WHERE v.status = 'approved'
     ORDER BY v.business_name`
  );
  res.json({ data: rows });
}));

router.get('/me', authenticate, authorize('vendor'), asyncHandler(async (req, res) => {
  const { rows } = await query('SELECT * FROM vendors WHERE user_id = $1', [req.user.id]);
  if (!rows[0]) throw new HttpError(404, 'Vendor profile not found');
  res.json({ data: rows[0] });
}));

router.patch('/me', authenticate, authorize('vendor'), validate(z.object({
  businessName: z.string().min(2).optional(),
  description: z.string().optional(),
  kebele: z.string().optional(),
  address: z.string().optional()
})), asyncHandler(async (req, res) => {
  const current = await query('SELECT * FROM vendors WHERE user_id = $1', [req.user.id]);
  if (!current.rows[0]) throw new HttpError(404, 'Vendor profile not found');
  const next = { ...current.rows[0], ...req.body };
  const { rows } = await query(
    'UPDATE vendors SET business_name = $1, description = $2, kebele = $3, address = $4 WHERE user_id = $5 RETURNING *',
    [next.businessName || next.business_name, next.description, next.kebele, next.address, req.user.id]
  );
  res.json({ data: rows[0] });
}));

router.get('/me/delivery-zones', authenticate, authorize('vendor'), asyncHandler(async (req, res) => {
  const vendor = await getVendor(req.user.id);
  const { rows } = await query('SELECT * FROM delivery_zones WHERE vendor_id = $1 ORDER BY fee_etb', [vendor.id]);
  res.json({ data: rows });
}));

router.post('/me/delivery-zones', authenticate, authorize('vendor'), validate(z.object({
  name: z.string().min(2),
  feeEtb: z.number().nonnegative(),
  estimatedMinutes: z.number().int().positive().default(60)
})), asyncHandler(async (req, res) => {
  const vendor = await getVendor(req.user.id);
  const { rows } = await query(
    'INSERT INTO delivery_zones (vendor_id, name, fee_etb, estimated_minutes) VALUES ($1, $2, $3, $4) RETURNING *',
    [vendor.id, req.body.name, req.body.feeEtb, req.body.estimatedMinutes]
  );
  sendCreated(res, rows[0]);
}));

async function getVendor(userId) {
  const { rows } = await query('SELECT * FROM vendors WHERE user_id = $1', [userId]);
  if (!rows[0]) throw new HttpError(404, 'Vendor profile not found');
  return rows[0];
}

export default router;
