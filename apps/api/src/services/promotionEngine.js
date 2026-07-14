import { query } from '../db/index.js';
import { HttpError } from '../utils/http.js';

async function checkMarketplaceLimits(promo, customerId) {
  if (promo.usage_limit) {
    const usage = await query('SELECT count(*)::int AS c FROM promotion_usages WHERE promotion_id = $1', [promo.id]);
    if (usage.rows[0].c >= promo.usage_limit) throw new HttpError(422, `Promotion ${promo.code} usage limit reached`);
  }
  if (customerId && promo.per_customer_limit) {
    const cu = await query(
      'SELECT count(*)::int AS c FROM promotion_usages WHERE promotion_id = $1 AND customer_id = $2',
      [promo.id, customerId]
    );
    if (cu.rows[0].c >= promo.per_customer_limit) throw new HttpError(422, `Per-customer limit reached for ${promo.code}`);
  }
}

async function checkVendorCouponLimits(coupon, customerId) {
  if (coupon.usage_limit !== null && coupon.usage_count >= coupon.usage_limit) {
    throw new HttpError(422, `Coupon ${coupon.code} usage limit reached`);
  }
  if (customerId && coupon.per_customer_limit !== null) {
    const cu = await query(
      'SELECT count(*)::int AS c FROM coupon_usages WHERE coupon_id = $1 AND customer_id = $2',
      [coupon.id, customerId]
    );
    if (cu.rows[0].c >= coupon.per_customer_limit) {
      throw new HttpError(422, `Per-customer limit reached for ${coupon.code}`);
    }
  }
}

function computeMarketplaceDiscount(promo, { cartTotalEtb, deliveryFeeEtb, categoryIds }) {
  const rules = promo.rules || {};
  if (rules.minPurchaseEtb && cartTotalEtb < Number(rules.minPurchaseEtb)) {
    throw new HttpError(422, `Minimum purchase of ${rules.minPurchaseEtb} ETB required for ${promo.code}`);
  }
  if (promo.promotion_type === 'category' && rules.categorySlug) {
    if (!categoryIds?.length) throw new HttpError(422, `Promotion ${promo.code} does not apply to cart categories`);
  }

  let discountEtb = 0;
  if (promo.promotion_type === 'free_delivery') {
    discountEtb = Number(rules.deliveryFeeEtb ?? deliveryFeeEtb ?? 0);
  } else if (promo.discount_type === 'percentage') {
    discountEtb = (cartTotalEtb * Number(promo.discount_value)) / 100;
    if (rules.maxDiscountEtb) discountEtb = Math.min(discountEtb, Number(rules.maxDiscountEtb));
  } else if (promo.discount_type === 'fixed') {
    discountEtb = Number(promo.discount_value);
  }
  return Math.min(Math.max(0, discountEtb), cartTotalEtb + (deliveryFeeEtb || 0));
}

function computeVendorDiscount(coupon, vendorSubtotalEtb) {
  if (Number(vendorSubtotalEtb) < Number(coupon.min_purchase_etb)) {
    throw new HttpError(422, `Minimum purchase of ${coupon.min_purchase_etb} ETB required for ${coupon.code}`);
  }
  let discountEtb = 0;
  if (coupon.discount_type === 'percentage') {
    discountEtb = (Number(vendorSubtotalEtb) * Number(coupon.discount_value)) / 100;
    if (coupon.max_discount_etb !== null) discountEtb = Math.min(discountEtb, Number(coupon.max_discount_etb));
  } else {
    discountEtb = Number(coupon.discount_value);
  }
  return Math.min(discountEtb, Number(vendorSubtotalEtb));
}

async function buildMarketplaceCandidate(promo, customerId, context) {
  await checkMarketplaceLimits(promo, customerId);
  const rules = promo.rules || {};
  if (promo.promotion_type === 'category' && rules.categorySlug && context.categoryIds?.length) {
    const cats = await query('SELECT slug FROM categories WHERE id = ANY($1::uuid[])', [context.categoryIds]);
    if (!cats.rows.some((c) => c.slug === rules.categorySlug)) {
      throw new HttpError(422, `Promotion ${promo.code} does not apply to cart categories`);
    }
  }
  const discountEtb = computeMarketplaceDiscount(promo, context);
  return {
    source: 'marketplace',
    code: promo.code,
    promotionId: promo.id,
    vendorId: promo.vendor_id || null,
    name: promo.name,
    priority: promo.priority || 0,
    stackable: promo.stackable || promo.admin_override,
    adminOverride: promo.admin_override,
    discountEtb,
    promotionType: promo.promotion_type
  };
}

async function buildVendorCandidate(coupon, customerId, vendorSubtotalEtb) {
  await checkVendorCouponLimits(coupon, customerId);
  const discountEtb = computeVendorDiscount(coupon, vendorSubtotalEtb);
  return {
    source: 'vendor',
    code: coupon.code,
    couponId: coupon.id,
    vendorId: coupon.vendor_id,
    name: coupon.code,
    priority: 0,
    stackable: false,
    adminOverride: false,
    discountEtb,
    promotionType: 'vendor_coupon'
  };
}

function resolveMarketplaceScope(candidates) {
  if (!candidates.length) return [];
  const overrides = candidates.filter((c) => c.adminOverride);
  if (overrides.length) {
    return overrides.sort((a, b) => b.priority - a.priority || b.discountEtb - a.discountEtb);
  }

  const stackable = candidates.filter((c) => c.stackable);
  const exclusive = candidates.filter((c) => !c.stackable);

  if (exclusive.length > 1) {
    return [exclusive.sort((a, b) => b.priority - a.priority || b.discountEtb - a.discountEtb)[0]];
  }
  if (exclusive.length === 1 && stackable.length) {
    return [exclusive[0]];
  }
  if (exclusive.length === 1) return exclusive;
  return stackable;
}

function resolveVendorScopes(candidates) {
  const byVendor = new Map();
  for (const c of candidates) {
    const existing = byVendor.get(c.vendorId);
    if (!existing || c.discountEtb > existing.discountEtb) {
      byVendor.set(c.vendorId, c);
    }
  }
  return [...byVendor.values()];
}

export async function resolveCheckoutPromotions({
  codes = [],
  customerId,
  subtotalEtb,
  deliveryFeeEtb,
  categoryIds = [],
  vendorSubtotals = []
}) {
  const uniqueCodes = [...new Set(codes.map((c) => c.trim().toUpperCase()).filter(Boolean))];
  if (!uniqueCodes.length) {
    return { applied: [], totalDiscountEtb: 0, subtotalEtb, deliveryFeeEtb, grandTotalEtb: subtotalEtb + deliveryFeeEtb };
  }

  const vendorIds = vendorSubtotals.map((v) => v.vendorId);
  const candidates = [];

  for (const code of uniqueCodes) {
    const { rows: promoRows } = await query(
      `SELECT * FROM promotions WHERE upper(code) = upper($1) AND is_active = true
       AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at > now())`,
      [code]
    );
    if (promoRows[0]) {
      candidates.push(await buildMarketplaceCandidate(promoRows[0], customerId, {
        cartTotalEtb: subtotalEtb,
        deliveryFeeEtb,
        categoryIds
      }));
      continue;
    }

    const { rows: couponRows } = await query(
      `SELECT * FROM vendor_coupons WHERE upper(code) = upper($1) AND is_active = true
       AND (expires_at IS NULL OR expires_at > now()) AND vendor_id = ANY($2::uuid[])`,
      [code, vendorIds.length ? vendorIds : ['00000000-0000-0000-0000-000000000000']]
    );
    if (couponRows[0]) {
      const vendorSub = vendorSubtotals.find((v) => v.vendorId === couponRows[0].vendor_id);
      candidates.push(await buildVendorCandidate(couponRows[0], customerId, vendorSub?.subtotalEtb || 0));
      continue;
    }

    throw new HttpError(404, `Promotion code "${code}" not found or not applicable`);
  }

  const marketplaceCandidates = candidates.filter((c) => c.source === 'marketplace' && !c.vendorId);
  const vendorPromoCandidates = candidates.filter((c) => c.source === 'marketplace' && c.vendorId);
  const vendorCouponCandidates = candidates.filter((c) => c.source === 'vendor');

  const applied = [
    ...resolveMarketplaceScope(marketplaceCandidates),
    ...resolveVendorScopes(vendorPromoCandidates),
    ...resolveVendorScopes(vendorCouponCandidates)
  ];

  const totalDiscountEtb = Math.min(
    applied.reduce((sum, item) => sum + item.discountEtb, 0),
    subtotalEtb + deliveryFeeEtb
  );

  return {
    applied,
    totalDiscountEtb,
    subtotalEtb,
    deliveryFeeEtb,
    grandTotalEtb: Math.max(0, subtotalEtb + deliveryFeeEtb - totalDiscountEtb)
  };
}

export async function recordPromotionUsages(client, { applied, customerId, vendorOrderMap = new Map() }) {
  for (const item of applied) {
    if (item.source === 'marketplace' && item.promotionId) {
      const orderId = item.vendorId ? vendorOrderMap.get(item.vendorId) : [...vendorOrderMap.values()][0];
      await client.query(
        `INSERT INTO promotion_usages (promotion_id, customer_id, order_id, discount_etb)
         VALUES ($1, $2, $3, $4)`,
        [item.promotionId, customerId, orderId || null, item.discountEtb]
      );
    }
    if (item.source === 'vendor' && item.couponId) {
      await client.query(
        `INSERT INTO coupon_usages (coupon_id, customer_id, order_id, discount_applied_etb)
         VALUES ($1, $2, $3, $4)`,
        [item.couponId, customerId, vendorOrderMap.get(item.vendorId) || null, item.discountEtb]
      );
      await client.query(
        'UPDATE vendor_coupons SET usage_count = usage_count + 1, updated_at = now() WHERE id = $1',
        [item.couponId]
      );
    }
  }
}

export async function validatePromotion(code, options) {
  const result = await resolveCheckoutPromotions({
    codes: [code],
    customerId: options.customerId,
    subtotalEtb: options.cartTotalEtb,
    deliveryFeeEtb: options.deliveryFeeEtb || 0,
    categoryIds: options.categoryIds || [],
    vendorSubtotals: options.vendorSubtotals || []
  });
  const applied = result.applied[0];
  if (!applied) throw new HttpError(404, 'Promotion not found');
  return { promotion: applied, discountEtb: applied.discountEtb, valid: true, ...result };
}
