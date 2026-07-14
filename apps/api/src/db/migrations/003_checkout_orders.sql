-- Phase 3: parent orders, status history, checkout idempotency

CREATE TABLE IF NOT EXISTS parent_orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID NOT NULL REFERENCES users(id),
  order_number TEXT NOT NULL UNIQUE,
  status order_status NOT NULL DEFAULT 'pending',
  payment_method payment_method NOT NULL DEFAULT 'cash_on_delivery',
  payment_status TEXT NOT NULL DEFAULT 'pending',
  delivery_zone TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  customer_note TEXT,
  subtotal_etb NUMERIC(10, 2) NOT NULL CHECK (subtotal_etb >= 0),
  delivery_fee_etb NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (delivery_fee_etb >= 0),
  grand_total_etb NUMERIC(10, 2) NOT NULL CHECK (grand_total_etb >= 0),
  estimated_delivery_minutes INTEGER NOT NULL DEFAULT 60,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS parent_order_id UUID REFERENCES parent_orders(id) ON DELETE CASCADE;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_number TEXT UNIQUE;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS estimated_delivery_minutes INTEGER NOT NULL DEFAULT 60;

CREATE TABLE IF NOT EXISTS order_status_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status order_status NOT NULL,
  changed_by UUID REFERENCES users(id),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS checkout_idempotency (
  idempotency_key TEXT NOT NULL,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_order_id UUID NOT NULL REFERENCES parent_orders(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS parent_orders_customer_idx ON parent_orders(customer_id);
CREATE INDEX IF NOT EXISTS parent_orders_created_idx ON parent_orders(created_at DESC);
CREATE INDEX IF NOT EXISTS orders_parent_idx ON orders(parent_order_id);
CREATE INDEX IF NOT EXISTS order_status_events_order_idx ON order_status_events(order_id, created_at);
CREATE INDEX IF NOT EXISTS orders_order_number_idx ON orders(order_number);
