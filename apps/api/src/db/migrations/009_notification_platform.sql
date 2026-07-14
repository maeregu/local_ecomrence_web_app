-- Phase 8: Enterprise notification platform

ALTER TABLE notifications ADD COLUMN IF NOT EXISTS title TEXT;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS event_type TEXT;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS notifications_idempotency_idx
  ON notifications(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS notifications_user_list_idx
  ON notifications(user_id, is_archived, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_event_type_idx ON notifications(event_type);
CREATE INDEX IF NOT EXISTS notifications_search_idx
  ON notifications USING gin (to_tsvector('english', coalesce(title, '') || ' ' || message));

CREATE TABLE IF NOT EXISTS notification_preferences (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email', 'sms', 'push')),
  enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, category, channel)
);
CREATE INDEX IF NOT EXISTS notification_preferences_user_idx ON notification_preferences(user_id);

CREATE TABLE IF NOT EXISTS notification_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  slug TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email', 'sms', 'push')),
  locale TEXT NOT NULL DEFAULT 'en',
  subject_template TEXT,
  body_template TEXT NOT NULL,
  html_template TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (slug, channel, locale)
);

CREATE TABLE IF NOT EXISTS notification_deliveries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'failed', 'opened', 'clicked', 'dismissed', 'opt_out')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_retry_at TIMESTAMPTZ,
  last_error TEXT,
  provider_message_id TEXT,
  delivered_at TIMESTAMPTZ,
  opened_at TIMESTAMPTZ,
  clicked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_deliveries_retry_idx
  ON notification_deliveries(status, next_retry_at) WHERE status = 'failed';

CREATE TABLE IF NOT EXISTS notification_scheduled (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'system',
  channels TEXT[] NOT NULL DEFAULT '{in_app}',
  title TEXT,
  message TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  scheduled_for TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'cancelled', 'failed')),
  idempotency_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS notification_scheduled_due_idx
  ON notification_scheduled(scheduled_for) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS domain_event_outbox (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'failed')),
  idempotency_key TEXT UNIQUE,
  processed_at TIMESTAMPTZ,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS domain_event_outbox_pending_idx ON domain_event_outbox(status, created_at);

CREATE TABLE IF NOT EXISTS push_device_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('web', 'android', 'ios')),
  token TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, token)
);

-- Seed templates
INSERT INTO notification_templates (slug, channel, subject_template, body_template, html_template) VALUES
  ('welcome', 'email', 'Welcome to Mekelle Market', 'Hello {{name}}, welcome to Mekelle Market!', '<p>Hello <strong>{{name}}</strong>, welcome to Mekelle Market!</p>'),
  ('order_confirmation', 'email', 'Order {{orderNumber}} confirmed', 'Your order {{orderNumber}} totaling {{total}} ETB has been placed.', '<p>Your order <strong>{{orderNumber}}</strong> totaling {{total}} ETB has been placed.</p>'),
  ('order_shipped', 'email', 'Order {{orderNumber}} shipped', 'Your order {{orderNumber}} is on the way.', '<p>Your order <strong>{{orderNumber}}</strong> is on the way.</p>'),
  ('order_delivered', 'email', 'Order {{orderNumber}} delivered', 'Your order {{orderNumber}} has been delivered.', '<p>Your order <strong>{{orderNumber}}</strong> has been delivered.</p>'),
  ('password_reset', 'email', 'Password reset', 'Use this code to reset your password: {{code}}', '<p>Use this code: <strong>{{code}}</strong></p>'),
  ('security_alert', 'email', 'Security alert', '{{message}}', '<p>{{message}}</p>'),
  ('vendor_approval', 'email', 'Store approved', 'Your vendor store {{storeName}} has been approved.', '<p>Your store <strong>{{storeName}}</strong> has been approved.</p>'),
  ('promotion', 'email', '{{title}}', '{{message}}', '<p>{{message}}</p>'),
  ('order_update', 'sms', NULL, 'Mekelle Market: Order {{orderNumber}} is now {{status}}.', NULL),
  ('security_otp', 'sms', NULL, 'Mekelle Market code: {{code}}. Expires in 10 minutes.', NULL)
ON CONFLICT (slug, channel, locale) DO NOTHING;

-- Default preferences for common categories
INSERT INTO notification_preferences (user_id, category, channel, enabled)
SELECT u.id, c.category, ch.channel, true
FROM users u
CROSS JOIN (VALUES ('orders'), ('security'), ('promotions'), ('wishlist'), ('messages'), ('system'), ('marketing')) AS c(category)
CROSS JOIN (VALUES ('in_app'), ('email'), ('sms'), ('push')) AS ch(channel)
ON CONFLICT DO NOTHING;
