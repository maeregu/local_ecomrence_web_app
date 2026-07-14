import { EventEmitter } from 'node:events';
import { query } from '../db/index.js';
import { DomainEvents } from './domainEvents.js';

export { DomainEvents };

const bus = new EventEmitter();
bus.setMaxListeners(50);

export async function publishDomainEvent(eventType, payload = {}, { idempotencyKey, client } = {}) {
  const db = client || { query };
  const key = idempotencyKey || `${eventType}:${payload.idempotencyKey || payload.id || ''}`;

  if (key && key !== `${eventType}:`) {
    const existing = await db.query(
      'SELECT id FROM domain_event_outbox WHERE idempotency_key = $1',
      [key]
    );
    if (existing.rows[0]) return { duplicate: true, outboxId: existing.rows[0].id };
  }

  const { rows } = await db.query(
    `INSERT INTO domain_event_outbox (event_type, payload, idempotency_key)
     VALUES ($1, $2, $3) RETURNING *`,
    [eventType, JSON.stringify(payload), key && key !== `${eventType}:` ? key : null]
  );

  const event = { eventType, payload, outboxId: rows[0].id, occurredAt: new Date() };
  bus.emit('domain_event', event);

  try {
    const { processDomainEvent } = await import('./notificationService.js');
    await processDomainEvent(eventType, payload, { outboxId: rows[0].id, client: db });
    await db.query(
      `UPDATE domain_event_outbox SET status = 'processed', processed_at = now() WHERE id = $1`,
      [rows[0].id]
    );
  } catch (error) {
    await db.query(
      `UPDATE domain_event_outbox SET status = 'failed', error = $2 WHERE id = $1`,
      [rows[0].id, error.message]
    );
    throw error;
  }

  return event;
}

export function subscribeDomainEvent(listener) {
  bus.on('domain_event', listener);
  return () => bus.off('domain_event', listener);
}
