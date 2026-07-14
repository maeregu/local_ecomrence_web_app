import { randomBytes } from 'node:crypto';
import { query } from '../db/index.js';
import { HttpError } from '../utils/http.js';
import { publishDomainEvent, DomainEvents } from './eventBus.js';

export { validatePromotion, resolveCheckoutPromotions } from './promotionEngine.js';

const SORT_MAP = {
  newest: 'p.created_at DESC',
  best_selling: 'units_sold DESC NULLS LAST, p.created_at DESC',
  highest_rated: 'rating DESC NULLS LAST, review_count DESC',
  lowest_price: 'p.price_etb ASC',
  highest_price: 'p.price_etb DESC',
  most_reviewed: 'review_count DESC NULLS LAST, rating DESC'
};

const BASE_WHERE = [
  'p.is_active = true',
  "v.status = 'approved'",
  '(p.deleted_at IS NULL)',
  "(COALESCE(p.moderation_status, 'approved') = 'approved')"
];

function expandQueryTerms(q) {
  return q.trim().toLowerCase();
}

async function logSearch(queryText, userId, resultsCount) {
  if (!queryText || queryText.length < 2) return;
  await query(
    'INSERT INTO search_queries (query, user_id, results_count) VALUES ($1, $2, $3)',
    [queryText.toLowerCase(), userId || null, resultsCount]
  );
}

export async function searchProducts({
  q,
  category,
  vendor,
  location,
  minPrice,
  maxPrice,
  minRating,
  inStock,
  brand,
  sort = 'newest',
  page = 1,
  limit = 24,
  userId
} = {}) {
  const offset = (page - 1) * limit;
  const params = [];
  const where = [...BASE_WHERE];

  if (q) {
    const term = expandQueryTerms(q);
    params.push(term, `%${term}%`);
    const idx = params.length;
    where.push(`(
      to_tsvector('english', p.name || ' ' || coalesce(p.description, '') || ' ' || coalesce(p.sku, '')) @@ plainto_tsquery('english', $${idx - 1})
      OR p.name ILIKE $${idx}
      OR similarity(lower(p.name), $${idx - 1}) > 0.3
      OR EXISTS (SELECT 1 FROM search_synonyms ss WHERE lower(ss.term) = $${idx - 1} AND (p.name ILIKE '%' || ss.synonym || '%' OR p.description ILIKE '%' || ss.synonym || '%'))
    )`);
  }
  if (category) { params.push(category); where.push(`c.slug = $${params.length}`); }
  if (vendor) { params.push(`%${vendor}%`); where.push(`v.business_name ILIKE $${params.length}`); }
  if (location) { params.push(`%${location}%`); where.push(`p.location ILIKE $${params.length}`); }
  if (minPrice) { params.push(minPrice); where.push(`p.price_etb >= $${params.length}`); }
  if (maxPrice) { params.push(maxPrice); where.push(`p.price_etb <= $${params.length}`); }
  if (inStock === true || inStock === 'true') where.push('p.stock > 0');
  if (brand) { params.push(brand); where.push(`$${params.length} = ANY(p.tags)`); }

  const having = [];
  if (minRating) { params.push(minRating); having.push(`coalesce(round(avg(r.rating)::numeric, 1), 0) >= $${params.length}`); }

  const orderBy = SORT_MAP[sort] || SORT_MAP.newest;
  const needsSales = sort === 'best_selling';
  const salesJoin = needsSales
    ? `LEFT JOIN (
         SELECT oi.product_id, sum(oi.quantity)::int AS units_sold
         FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE o.status != 'cancelled' GROUP BY oi.product_id
       ) sales ON sales.product_id = p.id`
    : '';

  params.push(limit, offset);
  const limitIdx = params.length - 1;
  const offsetIdx = params.length;

  const sql = `
    SELECT p.*, c.name AS category_name, c.slug AS category_slug, v.business_name,
      coalesce(round(avg(r.rating)::numeric, 1), 0) AS rating,
      count(r.id)::int AS review_count
      ${needsSales ? ', coalesce(sales.units_sold, 0) AS units_sold' : ''}
    FROM products p
    JOIN vendors v ON v.id = p.vendor_id
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN reviews r ON r.product_id = p.id AND (r.is_hidden IS NULL OR r.is_hidden = false)
    ${salesJoin}
    WHERE ${where.join(' AND ')}
    GROUP BY p.id, c.name, c.slug, v.business_name${needsSales ? ', sales.units_sold' : ''}
    ${having.length ? `HAVING ${having.join(' AND ')}` : ''}
    ORDER BY ${orderBy}
    LIMIT $${limitIdx} OFFSET $${offsetIdx}`;

  const countSql = having.length
    ? `SELECT count(*)::int AS total FROM (
         SELECT p.id FROM products p
         JOIN vendors v ON v.id = p.vendor_id
         LEFT JOIN categories c ON c.id = p.category_id
         LEFT JOIN reviews r ON r.product_id = p.id AND (r.is_hidden IS NULL OR r.is_hidden = false)
         WHERE ${where.join(' AND ')}
         GROUP BY p.id HAVING ${having.join(' AND ')}
       ) sub`
    : `
    SELECT count(DISTINCT p.id)::int AS total
    FROM products p
    JOIN vendors v ON v.id = p.vendor_id
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE ${where.join(' AND ')}`;

  const [result, count] = await Promise.all([
    query(sql, params),
    query(countSql, params.slice(0, -2))
  ]);

  if (q) await logSearch(q, userId, result.rows.length);
  return { items: result.rows, meta: { page, limit, total: count.rows[0].total, sort } };
}

export async function searchAutocomplete(q, { limit = 8 } = {}) {
  if (!q || q.length < 2) return { products: [], categories: [], vendors: [], suggestions: [] };
  const term = `%${q.toLowerCase()}%`;
  const [products, categories, vendors, trending] = await Promise.all([
    query(
      `SELECT p.id, p.name, p.slug, p.price_etb, p.image_url
       FROM products p JOIN vendors v ON v.id = p.vendor_id
       WHERE p.is_active = true AND v.status = 'approved' AND (p.name ILIKE $1 OR similarity(lower(p.name), $2) > 0.2)
       ORDER BY similarity(lower(p.name), $2) DESC, p.is_featured DESC LIMIT $3`,
      [term, q.toLowerCase(), limit]
    ),
    query('SELECT name, slug FROM categories WHERE name ILIKE $1 LIMIT 5', [term]),
    query(
      `SELECT DISTINCT v.business_name FROM vendors v
       JOIN products p ON p.vendor_id = v.id WHERE v.status = 'approved' AND v.business_name ILIKE $1 LIMIT 5`,
      [term]
    ),
    getTrendingSearches(5)
  ]);
  return {
    products: products.rows,
    categories: categories.rows,
    vendors: vendors.rows.map((r) => r.business_name),
    suggestions: trending
  };
}

export async function getTrendingSearches(limit = 10) {
  const { rows } = await query(
    `SELECT lower(query) AS query, count(*)::int AS count
     FROM search_queries WHERE created_at >= now() - interval '7 days'
     GROUP BY lower(query) ORDER BY count DESC LIMIT $1`,
    [limit]
  );
  return rows.map((r) => r.query);
}

export async function getPopularProducts({ limit = 12, location } = {}) {
  const params = [];
  let locFilter = '';
  if (location) { params.push(`%${location}%`); locFilter = `AND p.location ILIKE $${params.length}`; }
  params.push(limit);
  const { rows } = await query(
    `SELECT p.*, c.name AS category_name, v.business_name,
      coalesce(round(avg(r.rating)::numeric, 1), 0) AS rating, count(r.id)::int AS review_count,
      coalesce(sales.units_sold, 0) AS units_sold
     FROM products p
     JOIN vendors v ON v.id = p.vendor_id
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN reviews r ON r.product_id = p.id AND (r.is_hidden IS NULL OR r.is_hidden = false)
     LEFT JOIN (
       SELECT oi.product_id, sum(oi.quantity)::int AS units_sold
       FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status != 'cancelled' GROUP BY oi.product_id
     ) sales ON sales.product_id = p.id
     WHERE p.is_active = true AND v.status = 'approved' ${locFilter}
     GROUP BY p.id, c.name, v.business_name, sales.units_sold
     ORDER BY coalesce(sales.units_sold, 0) DESC, p.is_featured DESC LIMIT $${params.length}`,
    params
  );
  return rows;
}

export async function getRecommendations({ productId, category, location = 'Mekelle', userId, type } = {}) {
  if (type === 'recently_viewed' && userId) {
    const { rows } = await query(
      `SELECT p.*, c.name AS category_name, v.business_name,
        coalesce(round(avg(r.rating)::numeric, 1), 0) AS rating, count(r.id)::int AS review_count
       FROM recently_viewed rv
       JOIN products p ON p.id = rv.product_id
       JOIN vendors v ON v.id = p.vendor_id
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN reviews r ON r.product_id = p.id AND (r.is_hidden IS NULL OR r.is_hidden = false)
       WHERE rv.user_id = $1 AND p.is_active = true
       GROUP BY p.id, c.name, v.business_name, rv.viewed_at
       ORDER BY rv.viewed_at DESC LIMIT 8`,
      [userId]
    );
    return { items: rows, strategy: 'recently_viewed' };
  }

  if (type === 'frequently_bought_together' && productId) {
    const { rows } = await query(
      `SELECT p.*, c.name AS category_name, v.business_name, count(*)::int AS pair_count
       FROM order_items oi1
       JOIN order_items oi2 ON oi1.order_id = oi2.order_id AND oi2.product_id != oi1.product_id
       JOIN products p ON p.id = oi2.product_id
       JOIN vendors v ON v.id = p.vendor_id
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE oi1.product_id = $1 AND p.is_active = true AND v.status = 'approved'
       GROUP BY p.id, c.name, v.business_name ORDER BY pair_count DESC LIMIT 6`,
      [productId]
    );
    return { items: rows, strategy: 'frequently_bought_together' };
  }

  if (type === 'customers_also_bought' && productId) {
    return getRecommendations({ productId, type: 'frequently_bought_together' });
  }

  if (type === 'related' && productId) {
    const { rows } = await query(
      `SELECT p2.*, c.name AS category_name, v.business_name
       FROM products p1
       JOIN products p2 ON p2.category_id = p1.category_id AND p2.id != p1.id
       JOIN vendors v ON v.id = p2.vendor_id
       LEFT JOIN categories c ON c.id = p2.category_id
       WHERE p1.id = $1 AND p2.is_active = true AND v.status = 'approved'
       ORDER BY p2.is_featured DESC, p2.created_at DESC LIMIT 8`,
      [productId]
    );
    return { items: rows, strategy: 'related_products' };
  }

  if (type === 'trending') {
    const items = await getPopularProducts({ limit: 8, location });
    return { items, strategy: 'trending' };
  }

  if (type === 'new_arrivals') {
    const { rows } = await query(
      `SELECT p.*, c.name AS category_name, v.business_name
       FROM products p JOIN vendors v ON v.id = p.vendor_id
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.is_active = true AND v.status = 'approved'
       ORDER BY p.created_at DESC LIMIT 8`
    );
    return { items: rows, strategy: 'new_arrivals' };
  }

  // Default: category + location weighted
  const params = [`%${location}%`];
  let catFilter = '';
  if (category) { params.push(category); catFilter = `AND c.slug = $2`; }
  const { rows } = await query(
    `SELECT p.*, c.name AS category_name, v.business_name
     FROM products p JOIN vendors v ON v.id = p.vendor_id
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.is_active = true AND v.status = 'approved' AND p.location ILIKE $1 ${catFilter}
     ORDER BY p.is_featured DESC, p.stock DESC, p.created_at DESC LIMIT 8`,
    params
  );
  return { items: rows, strategy: 'local_category_stock_weighted' };
}

export async function getCollections({ activeOnly = true } = {}) {
  let where = '1=1';
  if (activeOnly) where += ' AND pc.is_active = true AND (pc.ends_at IS NULL OR pc.ends_at > now())';
  const { rows } = await query(
    `SELECT pc.*, count(pci.id)::int AS product_count
     FROM product_collections pc
     LEFT JOIN product_collection_items pci ON pci.collection_id = pc.id
     WHERE ${where}
     GROUP BY pc.id ORDER BY pc.sort_order, pc.name`
  );
  return rows;
}

export async function getCollectionBySlug(slug, { page = 1, limit = 24 } = {}) {
  const offset = (page - 1) * limit;
  const col = await query('SELECT * FROM product_collections WHERE slug = $1 AND is_active = true', [slug]);
  if (!col.rows[0]) throw new HttpError(404, 'Collection not found');
  const { rows } = await query(
    `SELECT p.*, c.name AS category_name, v.business_name,
      coalesce(round(avg(r.rating)::numeric, 1), 0) AS rating, count(r.id)::int AS review_count
     FROM product_collection_items pci
     JOIN products p ON p.id = pci.product_id
     JOIN vendors v ON v.id = p.vendor_id
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN reviews r ON r.product_id = p.id AND (r.is_hidden IS NULL OR r.is_hidden = false)
     WHERE pci.collection_id = $1 AND p.is_active = true AND v.status = 'approved'
     GROUP BY p.id, c.name, v.business_name, pci.sort_order
     ORDER BY pci.sort_order, p.name
     LIMIT $2 OFFSET $3`,
    [col.rows[0].id, limit, offset]
  );
  return { collection: col.rows[0], items: rows, meta: { page, limit } };
}

export async function getProductReviews(productId, { page = 1, limit = 20, sort = 'newest' } = {}) {
  const offset = (page - 1) * limit;
  const order = sort === 'helpful' ? 'r.helpful_count DESC, r.created_at DESC' : sort === 'rating' ? 'r.rating DESC' : 'r.created_at DESC';
  const { rows } = await query(
    `SELECT r.*, u.name AS author,
      coalesce(json_agg(rm.* ORDER BY rm.sort_order) FILTER (WHERE rm.id IS NOT NULL), '[]') AS media
     FROM reviews r
     JOIN users u ON u.id = r.user_id
     LEFT JOIN review_media rm ON rm.review_id = r.id
     WHERE r.product_id = $1 AND (r.is_hidden IS NULL OR r.is_hidden = false)
     GROUP BY r.id, u.name
     ORDER BY ${order}
     LIMIT $2 OFFSET $3`,
    [productId, limit, offset]
  );
  const breakdown = await query(
    'SELECT rating, count(*)::int AS count FROM reviews WHERE product_id = $1 AND (is_hidden IS NULL OR is_hidden = false) GROUP BY rating ORDER BY rating DESC',
    [productId]
  );
  const avg = await query(
    'SELECT coalesce(round(avg(rating)::numeric, 1), 0) AS average FROM reviews WHERE product_id = $1 AND (is_hidden IS NULL OR is_hidden = false)',
    [productId]
  );
  return { items: rows, averageRating: Number(avg.rows[0].average), breakdown: breakdown.rows, meta: { page, limit } };
}

export async function createReview(userId, productId, { rating, comment, mediaUrls = [] }) {
  const purchased = await query(
    `SELECT 1 FROM orders o JOIN order_items oi ON oi.order_id = o.id
     WHERE o.customer_id = $1 AND oi.product_id = $2 AND o.status = 'delivered' LIMIT 1`,
    [userId, productId]
  );
  const verified = !!purchased.rows[0];
  const { rows } = await query(
    `INSERT INTO reviews (product_id, user_id, rating, comment, is_verified_purchase)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (product_id, user_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, is_verified_purchase = EXCLUDED.is_verified_purchase
     RETURNING *`,
    [productId, userId, rating, comment, verified]
  );
  for (const [i, url] of mediaUrls.entries()) {
    await query(
      'INSERT INTO review_media (review_id, media_url, media_type, sort_order) VALUES ($1, $2, $3, $4)',
      [rows[0].id, url, url.match(/\.(mp4|webm)$/i) ? 'video' : 'photo', i]
    );
  }
  const product = await query(
    `SELECT p.name, v.id AS vendor_id, v.user_id AS vendor_user_id
     FROM products p JOIN vendors v ON v.id = p.vendor_id WHERE p.id = $1`,
    [productId]
  );
  if (product.rows[0]) {
    await publishDomainEvent(DomainEvents.REVIEW_RECEIVED, {
      reviewId: rows[0].id,
      vendorUserId: product.rows[0].vendor_user_id,
      vendorId: product.rows[0].vendor_id,
      productName: product.rows[0].name,
      rating
    }, { idempotencyKey: `review.received:${rows[0].id}` });
  }
  return getProductReviews(productId, { limit: 1 });
}

export async function voteReviewHelpful(userId, reviewId) {
  await query(
    'INSERT INTO review_helpful_votes (review_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [reviewId, userId]
  );
  await query(
    `UPDATE reviews SET helpful_count = (SELECT count(*)::int FROM review_helpful_votes WHERE review_id = $1) WHERE id = $1`,
    [reviewId]
  );
}

export async function reportReview(userId, reviewId, reason = null) {
  await query(
    `INSERT INTO review_reports (review_id, reporter_id, reason) VALUES ($1, $2, $3)
     ON CONFLICT (review_id, reporter_id) DO UPDATE SET reason = EXCLUDED.reason`,
    [reviewId, userId, reason]
  );
  await query('UPDATE reviews SET is_reported = true WHERE id = $1', [reviewId]);
}

// Wishlist collections
export async function getWishlistCollections(userId) {
  await processWishlistAlerts(userId).catch(() => {});
  const { rows } = await query(
    `SELECT wc.*, count(wci.id)::int AS item_count
     FROM wishlist_collections wc
     LEFT JOIN wishlist_collection_items wci ON wci.collection_id = wc.id
     WHERE wc.user_id = $1 GROUP BY wc.id ORDER BY wc.is_default DESC, wc.name`,
    [userId]
  );
  if (!rows.length) {
    const created = await query(
      `INSERT INTO wishlist_collections (user_id, name, is_default) VALUES ($1, 'Default', true) RETURNING *`,
      [userId]
    );
    return [{ ...created.rows[0], item_count: 0 }];
  }
  return rows;
}

export async function addToWishlistCollection(userId, { collectionId, productId, priceAlertEtb, backInStockAlert }) {
  let colId = collectionId;
  if (!colId) {
    const cols = await getWishlistCollections(userId);
    colId = cols.find((c) => c.is_default)?.id || cols[0].id;
  }
  const owns = await query('SELECT id FROM wishlist_collections WHERE id = $1 AND user_id = $2', [colId, userId]);
  if (!owns.rows[0]) throw new HttpError(404, 'Collection not found');
  await query(
    `INSERT INTO wishlist_collection_items (collection_id, product_id, price_alert_etb, back_in_stock_alert)
     VALUES ($1, $2, $3, $4) ON CONFLICT (collection_id, product_id) DO UPDATE SET
       price_alert_etb = COALESCE(EXCLUDED.price_alert_etb, wishlist_collection_items.price_alert_etb),
       back_in_stock_alert = COALESCE(EXCLUDED.back_in_stock_alert, wishlist_collection_items.back_in_stock_alert)`,
    [colId, productId, priceAlertEtb, backInStockAlert ?? false]
  );
  await query('INSERT INTO wishlist_items (user_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, productId]);
  return { collectionId: colId, productId };
}

export async function shareWishlistCollection(userId, collectionId) {
  const token = randomBytes(16).toString('hex');
  const { rows } = await query(
    'UPDATE wishlist_collections SET share_token = $3, updated_at = now() WHERE id = $1 AND user_id = $2 RETURNING *',
    [collectionId, userId, token]
  );
  if (!rows[0]) throw new HttpError(404, 'Collection not found');
  return { shareToken: token, shareUrl: `/wishlist/shared/${token}` };
}

export async function createWishlistCollection(userId, { name, isPublic = false }) {
  const { rows } = await query(
    'INSERT INTO wishlist_collections (user_id, name, is_public) VALUES ($1, $2, $3) RETURNING *',
    [userId, name, isPublic]
  );
  return rows[0];
}

export async function renameWishlistCollection(userId, collectionId, { name, isPublic }) {
  const { rows } = await query(
    `UPDATE wishlist_collections SET name = COALESCE($3, name), is_public = COALESCE($4, is_public), updated_at = now()
     WHERE id = $1 AND user_id = $2 RETURNING *`,
    [collectionId, userId, name, isPublic]
  );
  if (!rows[0]) throw new HttpError(404, 'Collection not found');
  return rows[0];
}

export async function deleteWishlistCollection(userId, collectionId) {
  const col = await query('SELECT * FROM wishlist_collections WHERE id = $1 AND user_id = $2', [collectionId, userId]);
  if (!col.rows[0]) throw new HttpError(404, 'Collection not found');
  if (col.rows[0].is_default) throw new HttpError(422, 'Cannot delete default collection');
  await query('DELETE FROM wishlist_collections WHERE id = $1', [collectionId]);
  return { ok: true };
}

export async function getWishlistCollectionItems(userId, collectionId) {
  const owns = await query('SELECT * FROM wishlist_collections WHERE id = $1 AND user_id = $2', [collectionId, userId]);
  if (!owns.rows[0]) throw new HttpError(404, 'Collection not found');
  const { rows } = await query(
    `SELECT p.*, v.business_name, wci.price_alert_etb, wci.back_in_stock_alert, wci.id AS collection_item_id
     FROM wishlist_collection_items wci
     JOIN products p ON p.id = wci.product_id
     JOIN vendors v ON v.id = p.vendor_id
     WHERE wci.collection_id = $1 AND p.is_active = true`,
    [collectionId]
  );
  return rows;
}

export async function moveWishlistItem(userId, { productId, fromCollectionId, toCollectionId }) {
  const owns = await query(
    'SELECT id FROM wishlist_collections WHERE user_id = $1 AND id = ANY($2::uuid[])',
    [userId, [fromCollectionId, toCollectionId]]
  );
  if (owns.rows.length < 2) throw new HttpError(404, 'Collection not found');
  const item = await query(
    'SELECT * FROM wishlist_collection_items WHERE collection_id = $1 AND product_id = $2',
    [fromCollectionId, productId]
  );
  if (!item.rows[0]) throw new HttpError(404, 'Item not found');
  await query('DELETE FROM wishlist_collection_items WHERE collection_id = $1 AND product_id = $2', [fromCollectionId, productId]);
  await query(
    `INSERT INTO wishlist_collection_items (collection_id, product_id, price_alert_etb, back_in_stock_alert)
     VALUES ($1, $2, $3, $4) ON CONFLICT (collection_id, product_id) DO NOTHING`,
    [toCollectionId, productId, item.rows[0].price_alert_etb, item.rows[0].back_in_stock_alert]
  );
  return { productId, toCollectionId };
}

export async function removeWishlistCollectionItem(userId, collectionId, productId) {
  const owns = await query('SELECT id FROM wishlist_collections WHERE id = $1 AND user_id = $2', [collectionId, userId]);
  if (!owns.rows[0]) throw new HttpError(404, 'Collection not found');
  await query('DELETE FROM wishlist_collection_items WHERE collection_id = $1 AND product_id = $2', [collectionId, productId]);
  const remaining = await query(
    'SELECT count(*)::int AS c FROM wishlist_collection_items wci JOIN wishlist_collections wc ON wc.id = wci.collection_id WHERE wc.user_id = $1 AND wci.product_id = $2',
    [userId, productId]
  );
  if (remaining.rows[0].c === 0) {
    await query('DELETE FROM wishlist_items WHERE user_id = $1 AND product_id = $2', [userId, productId]);
  }
  return { ok: true };
}

export async function getSharedWishlist(shareToken) {
  const { rows: cols } = await query(
    'SELECT * FROM wishlist_collections WHERE share_token = $1 AND (is_public = true OR share_token IS NOT NULL)',
    [shareToken]
  );
  if (!cols[0]) throw new HttpError(404, 'Shared wishlist not found');
  const { rows } = await query(
    `SELECT p.*, v.business_name FROM wishlist_collection_items wci
     JOIN products p ON p.id = wci.product_id
     JOIN vendors v ON v.id = p.vendor_id
     WHERE wci.collection_id = $1 AND p.is_active = true`,
    [cols[0].id]
  );
  return { collection: cols[0], items: rows };
}

export async function getWishlistAnalytics(userId) {
  const { rows } = await query(
    `SELECT
       count(DISTINCT wc.id)::int AS collection_count,
       count(wci.id)::int AS item_count,
       count(*) FILTER (WHERE wci.price_alert_etb IS NOT NULL)::int AS price_alerts,
       count(*) FILTER (WHERE wci.back_in_stock_alert = true)::int AS stock_alerts
     FROM wishlist_collections wc
     LEFT JOIN wishlist_collection_items wci ON wci.collection_id = wc.id
     WHERE wc.user_id = $1`,
    [userId]
  );
  const events = await query(
    `SELECT count(*)::int AS wishlist_events FROM marketplace_events
     WHERE user_id = $1 AND event_type IN ('wishlist_updated', 'wishlist_collection_viewed')`,
    [userId]
  );
  return { ...rows[0], wishlist_events: events.rows[0].wishlist_events };
}

export async function processWishlistAlerts(userId = null) {
  const triggered = [];
  const userFilter = userId ? 'AND wc.user_id = $1' : '';
  const params = userId ? [userId] : [];
  const priceDrops = await query(
    `SELECT wci.*, p.price_etb, p.name, wc.user_id
     FROM wishlist_collection_items wci
     JOIN products p ON p.id = wci.product_id
     JOIN wishlist_collections wc ON wc.id = wci.collection_id
     WHERE wci.price_alert_etb IS NOT NULL AND p.price_etb <= wci.price_alert_etb AND p.is_active = true ${userFilter}`,
    params
  );
  for (const row of priceDrops.rows) {
    const exists = await query(
      `SELECT id FROM wishlist_alerts WHERE user_id = $1 AND product_id = $2 AND alert_type = 'price_drop' AND triggered_at IS NULL`,
      [row.user_id, row.product_id]
    );
    if (!exists.rows[0]) {
      await query(
        'INSERT INTO wishlist_alerts (user_id, product_id, alert_type, target_price_etb, triggered_at) VALUES ($1, $2, $3, $4, now())',
        [row.user_id, row.product_id, 'price_drop', row.price_alert_etb]
      );
      await publishDomainEvent(DomainEvents.PRICE_DROPPED, {
        userId: row.user_id,
        productId: row.product_id,
        productName: row.name,
        priceEtb: row.price_etb,
        targetPriceEtb: row.price_alert_etb
      }, { idempotencyKey: `wishlist.price:${row.product_id}:${row.user_id}` });
      triggered.push({ type: 'price_drop', productId: row.product_id, userId: row.user_id });
    }
  }

  const backInStock = await query(
    `SELECT wci.*, p.stock, p.name, wc.user_id
     FROM wishlist_collection_items wci
     JOIN products p ON p.id = wci.product_id
     JOIN wishlist_collections wc ON wc.id = wci.collection_id
     WHERE wci.back_in_stock_alert = true AND p.stock > 0 AND p.is_active = true ${userFilter}`,
    params
  );
  for (const row of backInStock.rows) {
    const recent = await query(
      `SELECT id FROM wishlist_alerts WHERE user_id = $1 AND product_id = $2 AND alert_type = 'back_in_stock'
       AND triggered_at > now() - interval '7 days'`,
      [row.user_id, row.product_id]
    );
    if (!recent.rows[0]) {
      await query(
        'INSERT INTO wishlist_alerts (user_id, product_id, alert_type, triggered_at) VALUES ($1, $2, $3, now())',
        [row.user_id, row.product_id, 'back_in_stock']
      );
      await publishDomainEvent(DomainEvents.BACK_IN_STOCK, {
        userId: row.user_id,
        productId: row.product_id,
        productName: row.name
      }, { idempotencyKey: `wishlist.stock:${row.product_id}:${row.user_id}` });
      triggered.push({ type: 'back_in_stock', productId: row.product_id, userId: row.user_id });
    }
  }
  return { triggered, count: triggered.length };
}

// Loyalty
export async function getLoyaltyAccount(userId) {
  const { rows } = await query(
    `INSERT INTO loyalty_accounts (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING RETURNING *`,
    [userId]
  );
  if (rows[0]) return rows[0];
  const existing = await query('SELECT * FROM loyalty_accounts WHERE user_id = $1', [userId]);
  const badges = await query('SELECT * FROM loyalty_badges WHERE user_id = $1', [userId]);
  return { ...existing.rows[0], badges: badges.rows };
}

export async function awardLoyaltyPoints(userId, points, reason, referenceId) {
  await query(
    `INSERT INTO loyalty_accounts (user_id, points, lifetime_points) VALUES ($1, $2, $2)
     ON CONFLICT (user_id) DO UPDATE SET points = loyalty_accounts.points + $2, lifetime_points = loyalty_accounts.lifetime_points + $2, updated_at = now()`,
    [userId, points]
  );
  await query(
    'INSERT INTO loyalty_transactions (user_id, points_change, reason, reference_id) VALUES ($1, $2, $3, $4)',
    [userId, points, reason, referenceId]
  );
  const acct = await query('SELECT * FROM loyalty_accounts WHERE user_id = $1', [userId]);
  const level = Math.floor(acct.rows[0].lifetime_points / 500) + 1;
  if (level > acct.rows[0].level) {
    await query('UPDATE loyalty_accounts SET level = $2 WHERE user_id = $1', [userId, level]);
  }
  return getLoyaltyAccount(userId);
}

// Referrals
export async function getOrCreateReferralCode(userId) {
  const existing = await query('SELECT * FROM referral_codes WHERE user_id = $1', [userId]);
  if (existing.rows[0]) return existing.rows[0];
  const code = `MM${randomBytes(4).toString('hex').toUpperCase()}`;
  const { rows } = await query(
    'INSERT INTO referral_codes (user_id, code) VALUES ($1, $2) RETURNING *',
    [userId, code]
  );
  return rows[0];
}

export async function applyReferralCode(userId, code) {
  const ref = await query('SELECT * FROM referral_codes WHERE upper(code) = upper($1)', [code]);
  if (!ref.rows[0]) throw new HttpError(404, 'Invalid referral code');
  if (ref.rows[0].user_id === userId) throw new HttpError(422, 'Cannot use your own referral code');
  const dup = await query('SELECT id FROM referral_invitations WHERE referred_id = $1', [userId]);
  if (dup.rows[0]) throw new HttpError(422, 'Referral already applied');
  const { rows } = await query(
    `INSERT INTO referral_invitations (referrer_id, referred_id, code, status) VALUES ($1, $2, $3, 'completed') RETURNING *`,
    [ref.rows[0].user_id, userId, code]
  );
  await query('UPDATE referral_codes SET uses_count = uses_count + 1 WHERE id = $1', [ref.rows[0].id]);
  await awardLoyaltyPoints(ref.rows[0].user_id, 50, 'referral_reward', rows[0].id);
  await awardLoyaltyPoints(userId, 25, 'referral_signup', rows[0].id);
  return rows[0];
}

// Messaging
export async function getOrCreateConversation(userId, role, { orderId, vendorId, subject }) {
  if (!vendorId && !orderId) throw new HttpError(400, 'vendorId or orderId is required');
  if (orderId) {
    const order = await query('SELECT vendor_id, customer_id FROM orders WHERE id = $1', [orderId]);
    if (!order.rows[0]) throw new HttpError(404, 'Order not found');
    const o = order.rows[0];
    if (role === 'customer' && o.customer_id !== userId) throw new HttpError(403, 'Not your order');
    if (role === 'vendor') {
      const v = await query('SELECT id FROM vendors WHERE user_id = $1', [userId]);
      if (!v.rows[0] || v.rows[0].id !== o.vendor_id) throw new HttpError(403, 'Not your order');
    }
    vendorId = o.vendor_id;
    const customerId = o.customer_id;
    const existing = await query(
      'SELECT * FROM conversations WHERE order_id = $1 AND customer_id = $2 AND vendor_id = $3',
      [orderId, customerId, vendorId]
    );
    if (existing.rows[0]) return existing.rows[0];
    const { rows } = await query(
      'INSERT INTO conversations (order_id, customer_id, vendor_id, subject) VALUES ($1, $2, $3, $4) RETURNING *',
      [orderId, customerId, vendorId, subject]
    );
    return rows[0];
  }
  if (role !== 'customer') throw new HttpError(403, 'Only customers can start vendor conversations');
  const customerId = userId;
  const existing = await query(
    'SELECT * FROM conversations WHERE customer_id = $1 AND vendor_id = $2 AND order_id IS NULL LIMIT 1',
    [customerId, vendorId]
  );
  if (existing.rows[0]) return existing.rows[0];
  const { rows } = await query(
    'INSERT INTO conversations (customer_id, vendor_id, subject) VALUES ($1, $2, $3) RETURNING *',
    [customerId, vendorId, subject]
  );
  return rows[0];
}

export async function sendMessage(senderId, conversationId, { body, attachmentUrl }) {
  const conv = await query(
    `SELECT c.*, v.user_id AS vendor_user_id FROM conversations c JOIN vendors v ON v.id = c.vendor_id WHERE c.id = $1`,
    [conversationId]
  );
  if (!conv.rows[0]) throw new HttpError(404, 'Conversation not found');
  const c = conv.rows[0];
  if (senderId !== c.customer_id && senderId !== c.vendor_user_id) throw new HttpError(403, 'Not a participant');

  const recentCount = await query(
    `SELECT count(*)::int AS c FROM conversation_messages
     WHERE conversation_id = $1 AND sender_id = $2 AND created_at > now() - interval '1 minute'`,
    [conversationId, senderId]
  );
  if (recentCount.rows[0].c >= 15) throw new HttpError(429, 'Too many messages. Please slow down.');

  const duplicate = await query(
    `SELECT id FROM conversation_messages WHERE conversation_id = $1 AND sender_id = $2 AND body = $3
     AND created_at > now() - interval '5 minutes' LIMIT 1`,
    [conversationId, senderId, body]
  );
  if (duplicate.rows[0]) throw new HttpError(422, 'Duplicate message detected');

  const { rows } = await query(
    'INSERT INTO conversation_messages (conversation_id, sender_id, body, attachment_url) VALUES ($1, $2, $3, $4) RETURNING *',
    [conversationId, senderId, body, attachmentUrl]
  );
  await query('UPDATE conversations SET updated_at = now() WHERE id = $1', [conversationId]);
  await logMessageAudit(conversationId, rows[0].id, 'message_sent', senderId, { hasAttachment: !!attachmentUrl });
  const recipientId = senderId === c.customer_id ? c.vendor_user_id : c.customer_id;
  await publishDomainEvent(DomainEvents.MESSAGE_RECEIVED, {
    recipientId,
    messageId: rows[0].id,
    conversationId,
    subject: c.subject
  }, { idempotencyKey: `message:${rows[0].id}` });
  return rows[0];
}

async function logMessageAudit(conversationId, messageId, action, actorId, details = {}) {
  await query(
    'INSERT INTO message_audit_logs (conversation_id, message_id, action, actor_id, details) VALUES ($1, $2, $3, $4, $5)',
    [conversationId, messageId, action, actorId, JSON.stringify(details)]
  );
}

export async function flagMessage(actorId, messageId, reason) {
  const msg = await query('SELECT * FROM conversation_messages WHERE id = $1', [messageId]);
  if (!msg.rows[0]) throw new HttpError(404, 'Message not found');
  await query(
    'UPDATE conversation_messages SET is_flagged = true, flagged_reason = $2 WHERE id = $1',
    [messageId, reason || 'reported']
  );
  await logMessageAudit(msg.rows[0].conversation_id, messageId, 'message_flagged', actorId, { reason });
  return { ok: true };
}

export async function moderateMessage(adminId, messageId, { hidden }) {
  const msg = await query('SELECT * FROM conversation_messages WHERE id = $1', [messageId]);
  if (!msg.rows[0]) throw new HttpError(404, 'Message not found');
  await query('UPDATE conversation_messages SET is_hidden = $2 WHERE id = $1', [messageId, hidden]);
  await logMessageAudit(msg.rows[0].conversation_id, messageId, hidden ? 'message_hidden' : 'message_restored', adminId);
  return { ok: true };
}

export async function getConversations(userId, role) {
  const filter = role === 'vendor'
    ? 'v.user_id = $1'
    : 'c.customer_id = $1';
  const { rows } = await query(
    `SELECT c.*, v.business_name,
      (SELECT body FROM conversation_messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) AS last_message,
      (SELECT count(*)::int FROM conversation_messages WHERE conversation_id = c.id AND read_at IS NULL AND sender_id != $1) AS unread_count
     FROM conversations c JOIN vendors v ON v.id = c.vendor_id
     WHERE ${filter} ORDER BY c.updated_at DESC`,
    [userId]
  );
  return rows;
}

export async function getConversationMessages(userId, conversationId) {
  const conv = await query(
    `SELECT c.*, v.user_id AS vendor_user_id FROM conversations c JOIN vendors v ON v.id = c.vendor_id WHERE c.id = $1`,
    [conversationId]
  );
  if (!conv.rows[0]) throw new HttpError(404, 'Conversation not found');
  const c = conv.rows[0];
  if (userId !== c.customer_id && userId !== c.vendor_user_id) throw new HttpError(403, 'Not a participant');
  await query(
    'UPDATE conversation_messages SET read_at = now() WHERE conversation_id = $1 AND sender_id != $2 AND read_at IS NULL',
    [conversationId, userId]
  );
  const { rows } = await query(
    `SELECT m.*, u.name AS sender_name FROM conversation_messages m JOIN users u ON u.id = m.sender_id
     WHERE m.conversation_id = $1 AND m.is_hidden = false ORDER BY m.created_at`,
    [conversationId]
  );
  return { conversation: c, messages: rows };
}

// Analytics
export async function trackMarketplaceEvent({ eventType, userId, sessionId, payload }) {
  await query(
    'INSERT INTO marketplace_events (event_type, user_id, session_id, payload) VALUES ($1, $2, $3, $4)',
    [eventType, userId || null, sessionId || null, JSON.stringify(payload || {})]
  );
}

export async function getActivePromotions() {
  const { rows } = await query(
    `SELECT id, code, name, promotion_type, discount_type, discount_value, rules, ends_at
     FROM promotions WHERE is_active = true
     AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at > now())
     ORDER BY priority DESC LIMIT 10`
  );
  return rows;
}
