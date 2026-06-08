import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError } from '../utils/http.js';

const router = Router();
router.use(authenticate, authorize('admin'));

router.get('/analytics', asyncHandler(async (_req, res) => {
  const [sales, users, orders, products] = await Promise.all([
    query("SELECT coalesce(sum(total_etb), 0) AS total_sales_etb FROM orders WHERE status != 'cancelled'"),
    query('SELECT role, count(*)::int AS count FROM users GROUP BY role'),
    query('SELECT status, count(*)::int AS count FROM orders GROUP BY status'),
    query('SELECT count(*)::int AS count FROM products WHERE is_active = true')
  ]);
  res.json({
    data: {
      totalSalesEtb: Number(sales.rows[0].total_sales_etb),
      usersByRole: users.rows,
      ordersByStatus: orders.rows,
      activeProducts: products.rows[0].count
    }
  });
}));

router.get('/users', asyncHandler(async (_req, res) => {
  const { rows } = await query('SELECT id, name, email, phone, role, preferred_language, created_at FROM users ORDER BY created_at DESC');
  res.json({ data: rows });
}));

router.get('/vendors', asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT v.*, u.name AS owner_name, u.email, u.phone
     FROM vendors v JOIN users u ON u.id = v.user_id
     ORDER BY v.created_at DESC`
  );
  res.json({ data: rows });
}));

router.patch('/vendors/:id/status', validate(z.object({ status: z.enum(['pending', 'approved', 'rejected']) })), asyncHandler(async (req, res) => {
  const { rows } = await query(
    `UPDATE vendors SET status = $1 WHERE id = $2 RETURNING *
    `,
    [req.body.status, req.params.id]
  );
  if (!rows[0]) throw new HttpError(404, 'Vendor not found');
  res.json({ data: rows[0] });
}));

router.get('/products', asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT p.*, v.business_name, c.name AS category_name
     FROM products p
     JOIN vendors v ON v.id = p.vendor_id
     LEFT JOIN categories c ON c.id = p.category_id
     ORDER BY p.created_at DESC`
  );
  res.json({ data: rows });
}));

export default router;
