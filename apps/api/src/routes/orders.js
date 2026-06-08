import { Router } from 'express';
import { z } from 'zod';
import { pool, query } from '../db/index.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError, sendCreated } from '../utils/http.js';

const router = Router();
router.use(authenticate);

router.get('/', asyncHandler(async (req, res) => {
  const params = [req.user.id];
  let where = 'o.customer_id = $1';
  if (req.user.role === 'vendor') {
    where = 'v.user_id = $1';
  } else if (req.user.role === 'admin') {
    params.length = 0;
    where = 'true';
  }

  const { rows } = await query(
    `SELECT o.*, v.business_name, u.name AS customer_name
     FROM orders o
     JOIN vendors v ON v.id = o.vendor_id
     JOIN users u ON u.id = o.customer_id
     WHERE ${where}
     ORDER BY o.created_at DESC`,
    params
  );
  res.json({ data: rows });
}));

router.post('/', validate(z.object({
  deliveryZone: z.string().min(2),
  deliveryAddress: z.string().min(5),
  paymentMethod: z.enum(['cash_on_delivery', 'telebirr', 'cbe_birr']).default('cash_on_delivery'),
  customerNote: z.string().optional()
})), asyncHandler(async (req, res) => {
  if (req.user.role !== 'customer') throw new HttpError(403, 'Only customers can checkout');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cart = await client.query('SELECT id FROM carts WHERE user_id = $1', [req.user.id]);
    if (!cart.rows[0]) throw new HttpError(422, 'Cart is empty');
    const items = await client.query(
      `SELECT ci.quantity, p.id AS product_id, p.name, p.price_etb, p.stock, p.vendor_id
       FROM cart_items ci JOIN products p ON p.id = ci.product_id
       WHERE ci.cart_id = $1 AND p.is_active = true
       ORDER BY p.vendor_id`,
      [cart.rows[0].id]
    );
    if (!items.rows.length) throw new HttpError(422, 'Cart is empty');

    for (const item of items.rows) {
      if (item.stock < item.quantity) throw new HttpError(422, `${item.name} has only ${item.stock} left`);
    }

    const grouped = items.rows.reduce((map, item) => {
      const current = map.get(item.vendor_id) || [];
      current.push(item);
      map.set(item.vendor_id, current);
      return map;
    }, new Map());
    const createdOrders = [];
    for (const [vendorId, vendorItems] of grouped.entries()) {
      const zone = await client.query(
        'SELECT * FROM delivery_zones WHERE vendor_id = $1 AND lower(name) = lower($2) LIMIT 1',
        [vendorId, req.body.deliveryZone]
      );
      const deliveryFee = Number(zone.rows[0]?.fee_etb ?? 80);
      const subtotal = vendorItems.reduce((sum, item) => sum + Number(item.price_etb) * item.quantity, 0);
      const order = await client.query(
        `INSERT INTO orders (customer_id, vendor_id, payment_method, payment_status, delivery_zone, delivery_fee_etb, subtotal_etb, total_etb, customer_note, delivery_address)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
        [req.user.id, vendorId, req.body.paymentMethod, req.body.paymentMethod === 'cash_on_delivery' ? 'collect_on_delivery' : 'provider_pending', req.body.deliveryZone, deliveryFee, subtotal, subtotal + deliveryFee, req.body.customerNote, req.body.deliveryAddress]
      );
      for (const item of vendorItems) {
        await client.query(
          'INSERT INTO order_items (order_id, product_id, name_snapshot, unit_price_etb, quantity) VALUES ($1, $2, $3, $4, $5)',
          [order.rows[0].id, item.product_id, item.name, item.price_etb, item.quantity]
        );
        await client.query('UPDATE products SET stock = stock - $1 WHERE id = $2', [item.quantity, item.product_id]);
      }
      await client.query(
        'INSERT INTO notifications (user_id, message) VALUES ($1, $2)',
        [req.user.id, `Order ${order.rows[0].id.slice(0, 8)} confirmed. Payment: ${req.body.paymentMethod}.`]
      );
      createdOrders.push(order.rows[0]);
    }

    await client.query('DELETE FROM cart_items WHERE cart_id = $1', [cart.rows[0].id]);
    await client.query('COMMIT');
    sendCreated(res, createdOrders);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT o.*, json_agg(oi.*) AS items
     FROM orders o
     JOIN vendors v ON v.id = o.vendor_id
     LEFT JOIN order_items oi ON oi.order_id = o.id
     WHERE o.id = $1 AND (o.customer_id = $2 OR v.user_id = $2 OR $3 = 'admin')
     GROUP BY o.id`,
    [req.params.id, req.user.id, req.user.role]
  );
  if (!rows[0]) throw new HttpError(404, 'Order not found');
  res.json({ data: rows[0] });
}));

router.patch('/:id/status', validate(z.object({
  status: z.enum(['pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'])
})), asyncHandler(async (req, res) => {
  if (!['vendor', 'admin'].includes(req.user.role)) throw new HttpError(403, 'Only vendors and admins can update orders');
  const { rows } = await query(
    `UPDATE orders o SET status = $1, updated_at = now()
     FROM vendors v
     WHERE o.id = $2 AND o.vendor_id = v.id AND (v.user_id = $3 OR $4 = 'admin')
     RETURNING o.*`,
    [req.body.status, req.params.id, req.user.id, req.user.role]
  );
  if (!rows[0]) throw new HttpError(404, 'Order not found');
  res.json({ data: rows[0] });
}));

export default router;
