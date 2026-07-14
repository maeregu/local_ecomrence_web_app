-- Phase 9: Enterprise Payment Platform

DO $$ BEGIN
  CREATE TYPE payment_status_enum AS ENUM (
    'pending', 'authorized', 'captured', 'failed', 'cancelled', 'refunded', 'partially_refunded', 'expired'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'chapa';
ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'stripe';
ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'paypal';
ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'bank_transfer';

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  parent_order_id UUID NOT NULL REFERENCES parent_orders(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL,
  payment_method payment_method NOT NULL,
  status payment_status_enum NOT NULL DEFAULT 'pending',
  amount_etb NUMERIC(12, 2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'ETB',
  captured_amount_etb NUMERIC(12, 2) NOT NULL DEFAULT 0,
  refunded_amount_etb NUMERIC(12, 2) NOT NULL DEFAULT 0,
  provider_reference TEXT,
  provider_transaction_id TEXT,
  idempotency_key TEXT,
  metadata JSONB NOT NULL DEFAULT '{}',
  authorized_at TIMESTAMPTZ,
  captured_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  expired_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  failure_reason TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT payments_amount_positive CHECK (amount_etb > 0),
  CONSTRAINT payments_captured_non_negative CHECK (captured_amount_etb >= 0),
  CONSTRAINT payments_refunded_non_negative CHECK (refunded_amount_etb >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_idempotency ON payments(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_parent_order ON payments(parent_order_id);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON payments(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_provider_ref ON payments(provider, provider_reference) WHERE provider_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS payment_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  from_status payment_status_enum,
  to_status payment_status_enum,
  amount_etb NUMERIC(12, 2),
  provider TEXT,
  provider_reference TEXT,
  latency_ms INTEGER,
  success BOOLEAN NOT NULL DEFAULT true,
  error_message TEXT,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_payment ON payment_transactions(payment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_action ON payment_transactions(action, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_refunds (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  amount_etb NUMERIC(12, 2) NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  provider_refund_id TEXT,
  initiated_by UUID REFERENCES users(id),
  approved_by UUID REFERENCES users(id),
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ,
  CONSTRAINT payment_refunds_amount_positive CHECK (amount_etb > 0)
);

CREATE INDEX IF NOT EXISTS idx_payment_refunds_payment ON payment_refunds(payment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_refunds_status ON payment_refunds(status) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS payment_idempotency_keys (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  idempotency_key TEXT NOT NULL UNIQUE,
  scope TEXT NOT NULL,
  request_hash TEXT,
  payment_id UUID REFERENCES payments(id),
  response JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '24 hours')
);

CREATE INDEX IF NOT EXISTS idx_payment_idempotency_expires ON payment_idempotency_keys(expires_at);

CREATE TABLE IF NOT EXISTS payment_webhook_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider TEXT NOT NULL,
  event_type TEXT,
  idempotency_key TEXT,
  signature_valid BOOLEAN,
  replay_detected BOOLEAN NOT NULL DEFAULT false,
  payload JSONB NOT NULL,
  headers JSONB NOT NULL DEFAULT '{}',
  payment_id UUID REFERENCES payments(id),
  status TEXT NOT NULL DEFAULT 'received',
  error_message TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_webhook_idempotency ON payment_webhook_logs(provider, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payment_webhook_status ON payment_webhook_logs(status, created_at) WHERE status IN ('received', 'queued');

CREATE TABLE IF NOT EXISTS payment_webhook_queue (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  webhook_log_id UUID NOT NULL REFERENCES payment_webhook_logs(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_retry_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'pending',
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_webhook_queue_retry ON payment_webhook_queue(status, next_retry_at) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS payment_provider_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  payment_id UUID REFERENCES payments(id),
  provider TEXT NOT NULL,
  operation TEXT NOT NULL,
  request_payload JSONB,
  response_payload JSONB,
  status_code INTEGER,
  latency_ms INTEGER,
  success BOOLEAN NOT NULL DEFAULT false,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_provider_logs_payment ON payment_provider_logs(payment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_provider_logs_provider ON payment_provider_logs(provider, operation, created_at DESC);

CREATE TABLE IF NOT EXISTS settlement_batches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_number TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft',
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  total_gross_etb NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_commission_etb NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_vendor_earnings_etb NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_platform_earnings_etb NUMERIC(14, 2) NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_by UUID REFERENCES users(id),
  finalized_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settlement_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  batch_id UUID NOT NULL REFERENCES settlement_batches(id) ON DELETE CASCADE,
  vendor_id UUID NOT NULL REFERENCES vendors(id),
  order_id UUID NOT NULL REFERENCES orders(id),
  payment_id UUID NOT NULL REFERENCES payments(id),
  gross_amount_etb NUMERIC(12, 2) NOT NULL,
  commission_rate NUMERIC(5, 2) NOT NULL,
  commission_etb NUMERIC(12, 2) NOT NULL,
  vendor_earnings_etb NUMERIC(12, 2) NOT NULL,
  platform_earnings_etb NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_settlement_items_batch ON settlement_items(batch_id);
CREATE INDEX IF NOT EXISTS idx_settlement_items_vendor ON settlement_items(vendor_id, status);

CREATE TABLE IF NOT EXISTS payment_audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  payment_id UUID REFERENCES payments(id),
  actor_id UUID REFERENCES users(id),
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}',
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_audit_logs_payment ON payment_audit_logs(payment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_provider_config (
  provider TEXT PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT true,
  sandbox BOOLEAN NOT NULL DEFAULT true,
  config JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO payment_provider_config (provider, enabled, sandbox, config) VALUES
  ('cash_on_delivery', true, false, '{"maxAmountEtb": 50000, "restrictedRegions": [], "restrictedVendorIds": []}'),
  ('telebirr', true, true, '{}'),
  ('cbe_birr', true, true, '{}'),
  ('chapa', true, true, '{}'),
  ('stripe', false, true, '{}'),
  ('paypal', false, true, '{}'),
  ('bank_transfer', false, true, '{}')
ON CONFLICT (provider) DO NOTHING;

CREATE TABLE IF NOT EXISTS payment_provider_metadata_cache (
  provider TEXT NOT NULL,
  cache_key TEXT NOT NULL,
  value JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, cache_key)
);

CREATE INDEX IF NOT EXISTS idx_payment_metadata_cache_expires ON payment_provider_metadata_cache(expires_at);
