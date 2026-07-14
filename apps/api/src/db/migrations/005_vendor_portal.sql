-- Phase 5: Vendor portal — store profile, products, inventory, coupons, reviews, notifications

-- Store profile extensions
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS logo_url TEXT;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS banner_url TEXT;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS business_phone TEXT;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS business_email TEXT;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS working_hours JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS social_links JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS registration_number TEXT;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS tax_info JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Product extensions
ALTER TABLE products ADD COLUMN IF NOT EXISTS sku TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS barcode TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS discount_price_etb NUMERIC(10, 2);
ALTER TABLE products ADD COLUMN IF NOT EXISTS compare_price_etb NUMERIC(10, 2);
ALTER TABLE products ADD COLUMN IF NOT EXISTS weight_kg NUMERIC(8, 3);
ALTER TABLE products ADD COLUMN IF NOT EXISTS dimensions JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE products ADD COLUMN IF NOT EXISTS seo_slug TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER NOT NULL DEFAULT 5;
ALTER TABLE products ADD COLUMN IF NOT EXISTS reserved_stock INTEGER NOT NULL DEFAULT 0 CHECK (reserved_stock >= 0);
ALTER TABLE products ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS products_vendor_sku_idx ON products(vendor_id, sku) WHERE sku IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS products_vendor_active_idx ON products(vendor_id, is_active, deleted_at);

CREATE TABLE IF NOT EXISTS product_images (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_images_product_idx ON product_images(product_id, sort_order);

CREATE TABLE IF NOT EXISTS inventory_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  change_type TEXT NOT NULL,
  quantity_before INTEGER NOT NULL,
  quantity_change INTEGER NOT NULL,
  quantity_after INTEGER NOT NULL,
  reason TEXT,
  changed_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS inventory_history_product_idx ON inventory_history(product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS inventory_history_vendor_idx ON inventory_history(vendor_id, created_at DESC);

-- Delivery zone extensions
ALTER TABLE delivery_zones ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT 'Mekelle';
ALTER TABLE delivery_zones ADD COLUMN IF NOT EXISTS sub_city TEXT;
ALTER TABLE delivery_zones ADD COLUMN IF NOT EXISTS kebele TEXT;
ALTER TABLE delivery_zones ADD COLUMN IF NOT EXISTS min_order_etb NUMERIC(10, 2) NOT NULL DEFAULT 0;
ALTER TABLE delivery_zones ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE delivery_zones ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS delivery_zones_vendor_name_idx ON delivery_zones(vendor_id, lower(name));

-- Coupons
CREATE TABLE IF NOT EXISTS vendor_coupons (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value NUMERIC(10, 2) NOT NULL CHECK (discount_value > 0),
  min_purchase_etb NUMERIC(10, 2) NOT NULL DEFAULT 0,
  max_discount_etb NUMERIC(10, 2),
  usage_limit INTEGER,
  per_customer_limit INTEGER NOT NULL DEFAULT 1,
  usage_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (vendor_id, code)
);

CREATE INDEX IF NOT EXISTS vendor_coupons_vendor_idx ON vendor_coupons(vendor_id, is_active);

CREATE TABLE IF NOT EXISTS coupon_usages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  coupon_id UUID NOT NULL REFERENCES vendor_coupons(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  discount_applied_etb NUMERIC(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (coupon_id, customer_id, order_id)
);

-- Review replies & reports
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS vendor_reply TEXT;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS vendor_reply_at TIMESTAMPTZ;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS is_reported BOOLEAN NOT NULL DEFAULT false;

-- Vendor notifications (extends notifications with type)
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS notification_type TEXT NOT NULL DEFAULT 'system';

CREATE INDEX IF NOT EXISTS notifications_user_unread_idx ON notifications(user_id, is_read, created_at DESC);

-- Customer notes (vendor-specific, fulfillment only)
CREATE TABLE IF NOT EXISTS vendor_customer_notes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (vendor_id, customer_id)
);

-- Analytics cache (optional pre-aggregation)
CREATE TABLE IF NOT EXISTS vendor_analytics_cache (
  vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  period TEXT NOT NULL,
  period_start DATE NOT NULL,
  metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (vendor_id, period, period_start)
);

-- Order shipment notes
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipment_note TEXT;
