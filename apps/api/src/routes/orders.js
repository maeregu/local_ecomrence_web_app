import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError, sendCreated } from '../utils/http.js';
import {
  cancelOrder,
  createCheckout,
  getParentOrderDetail,
  previewCheckout,
  updateOrderStatus
} from '../services/checkoutService.js';

const router = Router();
router.use(authenticate);

const checkoutSchema = z.object({
  deliveryZone: z.string().min(2),
  deliveryAddress: z.string().min(5),
  paymentMethod: z.enum(['cash_on_delivery', 'telebirr', 'cbe_birr', 'chapa']).default('cash_on_delivery'),
  customerNote: z.string().optional(),
  promotionCodes: z.array(z.string().min(1)).max(5).optional()
});

const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled']).optional(),
  q: z.string().optional(),
  sort: z.enum(['newest', 'oldest', 'total_asc', 'total_desc']).default('newest')
});

router.get('/checkout/preview', validate(z.object({
  deliveryZone: z.string().min(2),
  promotionCodes: z.string().optional()
}), 'query'), asyncHandler(async (req, res) => {
  if (req.user.role !== 'customer') throw new HttpError(403, 'Only customers can preview checkout');
  const promotionCodes = req.query.promotionCodes
    ? String(req.query.promotionCodes).split(',').map((c) => c.trim()).filter(Boolean)
    : [];
  const preview = await previewCheckout(req.user.id, req.query.deliveryZone, { promotionCodes });
  res.json({ data: preview });
}));

router.post('/checkout', validate(checkoutSchema), asyncHandler(async (req, res) => {
  if (req.user.role !== 'customer') throw new HttpError(403, 'Only customers can checkout');
  const idempotencyKey = req.headers['idempotency-key'] || req.headers['x-idempotency-key'];
  if (!idempotencyKey) throw new HttpError(422, 'Idempotency-Key header is required');

  const result = await createCheckout({
    userId: req.user.id,
    deliveryZone: req.body.deliveryZone,
    deliveryAddress: req.body.deliveryAddress,
    paymentMethod: req.body.paymentMethod,
    customerNote: req.body.customerNote,
    idempotencyKey: String(idempotencyKey),
    promotionCodes: req.body.promotionCodes || []
  });
  sendCreated(res, result);
}));

router.get('/parent', validate(paginationSchema, 'query'), asyncHandler(async (req, res) => {
  if (req.user.role !== 'customer' && req.user.role !== 'admin') {
    throw new HttpError(403, 'Only customers can view parent orders');
  }
  const { page, limit, status, q, sort } = req.query;
  const offset = (page - 1) * limit;
  const params = req.user.role === 'admin' ? [] : [req.user.id];
  const where = req.user.role === 'admin' ? 'true' : 'po.customer_id = $1';
  const statusClause = status ? `AND po.status = $${params.length + 1}` : '';
  if (status) params.push(status);
  const searchClause = q ? `AND (po.order_number ILIKE $${params.length + 1} OR po.delivery_address ILIKE $${params.length + 1})` : '';
  if (q) params.push(`%${q}%`);
  const orderBy = {
    newest: 'po.created_at DESC',
    oldest: 'po.created_at ASC',
    total_asc: 'po.grand_total_etb ASC',
    total_desc: 'po.grand_total_etb DESC'
  }[sort] || 'po.created_at DESC';

  const { rows } = await query(
    `SELECT po.*, count(o.id)::int AS vendor_order_count
     FROM parent_orders po
     LEFT JOIN orders o ON o.parent_order_id = po.id
     WHERE ${where} ${statusClause} ${searchClause}
     GROUP BY po.id
     ORDER BY ${orderBy}
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  );
  res.json({ data: rows, meta: { page, limit, sort, q: q || null } });
}));

router.get('/parent/:id', asyncHandler(async (req, res) => {
  const data = await getParentOrderDetail(query, req.params.id, req.user.id, req.user.role);
  res.json({ data });
}));

router.get('/', validate(paginationSchema, 'query'), asyncHandler(async (req, res) => {
  const { page, limit, status } = req.query;
  const offset = (page - 1) * limit;
  const params = [req.user.id];
  let where = 'o.customer_id = $1';
  if (req.user.role === 'vendor') where = 'v.user_id = $1';
  else if (req.user.role === 'admin') {
    params.length = 0;
    where = 'true';
  }
  const statusClause = status ? `AND o.status = $${params.length + 1}` : '';
  if (status) params.push(status);

  const { rows } = await query(
    `SELECT o.*, v.business_name, u.name AS customer_name, po.order_number AS parent_order_number
     FROM orders o
     JOIN vendors v ON v.id = o.vendor_id
     JOIN users u ON u.id = o.customer_id
     LEFT JOIN parent_orders po ON po.id = o.parent_order_id
     WHERE ${where} ${statusClause}
     ORDER BY o.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  );
  res.json({ data: rows, meta: { page, limit } });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT o.*, v.business_name, u.name AS customer_name, po.order_number AS parent_order_number,
       COALESCE(json_agg(oi.*) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items,
       COALESCE((
         SELECT json_agg(e ORDER BY e.created_at)
         FROM (
           SELECT id, status, changed_by, reason, created_at
           FROM order_status_events WHERE order_id = o.id
         ) e
       ), '[]') AS timeline
     FROM orders o
     JOIN vendors v ON v.id = o.vendor_id
     JOIN users u ON u.id = o.customer_id
     LEFT JOIN parent_orders po ON po.id = o.parent_order_id
     LEFT JOIN order_items oi ON oi.order_id = o.id
     WHERE o.id = $1 AND (o.customer_id = $2 OR v.user_id = $2 OR $3 = 'admin')
     GROUP BY o.id, v.business_name, u.name, po.order_number`,
    [req.params.id, req.user.id, req.user.role]
  );
  if (!rows[0]) throw new HttpError(404, 'Order not found');
  res.json({ data: rows[0] });
}));

router.patch('/:id/status', validate(z.object({
  status: z.enum(['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled']),
  reason: z.string().optional()
})), asyncHandler(async (req, res) => {
  if (!['vendor', 'admin'].includes(req.user.role)) {
    throw new HttpError(403, 'Only vendors and admins can update order status');
  }
  const order = await updateOrderStatus(
    req.params.id,
    req.body.status,
    req.user.id,
    req.user.role,
    req.body.reason
  );
  res.json({ data: order });
}));

router.post('/:id/cancel', validate(z.object({ reason: z.string().optional() })), asyncHandler(async (req, res) => {
  const order = await cancelOrder(
    req.params.id,
    req.user.id,
    req.user.role,
    req.body.reason || 'Cancelled by customer'
  );
  res.json({ data: order });
}));

// Legacy checkout endpoint
router.post('/', validate(checkoutSchema), asyncHandler(async (req, res) => {
  if (req.user.role !== 'customer') throw new HttpError(403, 'Only customers can checkout');
  const idempotencyKey = req.headers['idempotency-key'] || req.headers['x-idempotency-key'] || `legacy-${Date.now()}`;
  const result = await createCheckout({
    userId: req.user.id,
    deliveryZone: req.body.deliveryZone,
    deliveryAddress: req.body.deliveryAddress,
    paymentMethod: req.body.paymentMethod,
    customerNote: req.body.customerNote,
    idempotencyKey: String(idempotencyKey),
    promotionCodes: req.body.promotionCodes || []
  });
  sendCreated(res, result);
}));

export default router;
