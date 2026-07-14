-- Phase 11: i18n / l10n platform extensions

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS locale_updated_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS translation_metadata (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  namespace TEXT NOT NULL,
  locale TEXT NOT NULL CHECK (locale IN ('en', 'ti', 'am')),
  key_path TEXT NOT NULL,
  source_hash TEXT,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'review')),
  updated_by UUID REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(namespace, locale, key_path)
);

CREATE INDEX IF NOT EXISTS idx_translation_metadata_locale ON translation_metadata(locale);
CREATE INDEX IF NOT EXISTS idx_translation_metadata_namespace ON translation_metadata(namespace);

CREATE TABLE IF NOT EXISTS translation_import_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  locale TEXT NOT NULL,
  namespace TEXT NOT NULL,
  imported_keys INT NOT NULL DEFAULT 0,
  missing_keys INT NOT NULL DEFAULT 0,
  imported_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed Tigrinya notification templates (fallback to English structure)
INSERT INTO notification_templates (slug, channel, locale, subject_template, body_template, html_template, is_active)
SELECT slug, channel, 'ti', subject_template, body_template, html_template, is_active
FROM notification_templates
WHERE locale = 'en'
ON CONFLICT DO NOTHING;

INSERT INTO notification_templates (slug, channel, locale, subject_template, body_template, html_template, is_active)
SELECT slug, channel, 'am', subject_template, body_template, html_template, is_active
FROM notification_templates
WHERE locale = 'en'
ON CONFLICT DO NOTHING;
