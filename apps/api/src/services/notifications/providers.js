import { query } from '../../db/index.js';

export async function deliverInApp({ notificationId, userId, title, message, category, eventType, metadata }) {
  return {
    status: 'delivered',
    provider: 'in_app',
    providerMessageId: notificationId,
    deliveredAt: new Date()
  };
}

export async function deliverEmail({ userId, subject, body, html, templateSlug, variables }) {
  const user = await query('SELECT email, name FROM users WHERE id = $1', [userId]);
  if (!user.rows[0]?.email) throw new Error('User email not found');

  // Adapter architecture — swap for SES/SendGrid/Mailgun later
  console.log('[email-provider:console]', {
    to: user.rows[0].email,
    subject,
    body: body?.slice(0, 200),
    templateSlug
  });

  return {
    status: 'delivered',
    provider: 'console_email',
    providerMessageId: `email-${Date.now()}`,
    deliveredAt: new Date()
  };
}

export async function deliverSms({ userId, body, provider = 'ethio_telecom' }) {
  const user = await query('SELECT phone FROM users WHERE id = $1', [userId]);
  if (!user.rows[0]?.phone) throw new Error('User phone not found');

  const adapters = {
    ethio_telecom: 'ethio-telecom-sms',
    africas_talking: 'africas-talking-sms',
    twilio: 'twilio-sms'
  };

  console.log(`[sms-provider:${adapters[provider] || provider}]`, {
    to: user.rows[0].phone,
    body: body?.slice(0, 160)
  });

  return {
    status: 'delivered',
    provider: adapters[provider] || provider,
    providerMessageId: `sms-${Date.now()}`,
    deliveredAt: new Date()
  };
}

export async function deliverPush({ userId, title, body, metadata }) {
  const tokens = await query(
    'SELECT token, platform FROM push_device_tokens WHERE user_id = $1 AND is_active = true',
    [userId]
  );
  if (!tokens.rows.length) throw new Error('No push tokens registered');

  console.log('[push-provider:console]', { userId, title, devices: tokens.rows.length });

  return {
    status: 'delivered',
    provider: 'console_push',
    providerMessageId: `push-${Date.now()}`,
    deliveredAt: new Date()
  };
}

const PROVIDERS = {
  in_app: deliverInApp,
  email: deliverEmail,
  sms: deliverSms,
  push: deliverPush
};

export async function deliver(channel, payload) {
  const fn = PROVIDERS[channel];
  if (!fn) throw new Error(`Unknown channel: ${channel}`);
  return fn({
    ...payload,
    subject: payload.subject || payload.title,
    body: payload.body || payload.message
  });
}

export function registerProvider(channel, handler) {
  PROVIDERS[channel] = handler;
}
