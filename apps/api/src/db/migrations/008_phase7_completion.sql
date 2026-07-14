-- Phase 7 completion: promotions checkout, wishlist, messaging moderation, review reports

ALTER TABLE parent_orders ADD COLUMN IF NOT EXISTS discount_etb NUMERIC(10, 2) NOT NULL DEFAULT 0;
ALTER TABLE parent_orders ADD COLUMN IF NOT EXISTS applied_promotions JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE promotions ADD COLUMN IF NOT EXISTS vendor_id UUID REFERENCES vendors(id) ON DELETE CASCADE;
ALTER TABLE promotions ADD COLUMN IF NOT EXISTS admin_override BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE wishlist_collections ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE wishlist_collections ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS review_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  review_id UUID NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (review_id, reporter_id)
);

ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS is_flagged BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS flagged_reason TEXT;
ALTER TABLE conversation_messages ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS message_audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  message_id UUID REFERENCES conversation_messages(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS message_audit_logs_conv_idx ON message_audit_logs(conversation_id, created_at DESC);

CREATE INDEX IF NOT EXISTS wishlist_alerts_pending_idx ON wishlist_alerts(user_id, triggered_at) WHERE triggered_at IS NULL;
