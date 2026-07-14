export function renderTemplate(template, variables = {}) {
  if (!template) return '';
  // Escape interpolated values to prevent XSS in HTML/email contexts
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => {
    const value = variables[key];
    if (value === undefined || value === null) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  });
}

export async function getTemplate(slug, channel, locale = 'en') {
  const { query } = await import('../../db/index.js');
  const safeLocale = ['en', 'ti', 'am'].includes(locale) ? locale : 'en';

  const { rows } = await query(
    `SELECT * FROM notification_templates WHERE slug = $1 AND channel = $2 AND locale = $3 AND is_active = true`,
    [slug, channel, safeLocale]
  );
  if (rows[0]) return rows[0];

  if (safeLocale !== 'en') {
    const fallback = await query(
      `SELECT * FROM notification_templates WHERE slug = $1 AND channel = $2 AND locale = 'en' AND is_active = true`,
      [slug, channel]
    );
    if (fallback.rows[0]) return fallback.rows[0];
  }

  // Channel fallback: email → in_app → sms → push
  for (const alt of ['in_app', 'email', 'sms', 'push']) {
    if (alt === channel) continue;
    const altRows = await query(
      `SELECT * FROM notification_templates WHERE slug = $1 AND channel = $2 AND locale = $3 AND is_active = true`,
      [slug, alt, safeLocale]
    );
    if (altRows[0]) return altRows[0];
    if (safeLocale !== 'en') {
      const enAlt = await query(
        `SELECT * FROM notification_templates WHERE slug = $1 AND channel = $2 AND locale = 'en' AND is_active = true`,
        [slug, alt]
      );
      if (enAlt.rows[0]) return enAlt.rows[0];
    }
  }

  return null;
}

export async function renderNotificationTemplate(slug, channel, variables, locale = 'en') {
  const tpl = await getTemplate(slug, channel, locale);
  if (!tpl) return null;
  return {
    subject: renderTemplate(tpl.subject_template, variables),
    body: renderTemplate(tpl.body_template, variables),
    html: renderTemplate(tpl.html_template, variables)
  };
}
