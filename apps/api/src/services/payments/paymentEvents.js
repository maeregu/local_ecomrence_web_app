import { publishDomainEvent, DomainEvents } from '../eventBus.js';

export async function publishPaymentCreated(payment, { client } = {}) {
  return publishDomainEvent(DomainEvents.PAYMENT_CREATED, {
    paymentId: payment.id,
    parentOrderId: payment.parent_order_id,
    customerId: payment.customer_id,
    amountEtb: payment.amount_etb,
    provider: payment.provider,
    status: payment.status
  }, { idempotencyKey: `payment.created:${payment.id}`, client });
}

export async function publishPaymentCaptured(payment, { client } = {}) {
  return publishDomainEvent(DomainEvents.PAYMENT_CAPTURED, {
    paymentId: payment.id,
    parentOrderId: payment.parent_order_id,
    customerId: payment.customer_id,
    amountEtb: payment.captured_amount_etb || payment.amount_etb,
    provider: payment.provider
  }, { idempotencyKey: `payment.captured:${payment.id}`, client });
}

export async function publishPaymentFailed(payment, reason, { client } = {}) {
  return publishDomainEvent(DomainEvents.PAYMENT_FAILED, {
    paymentId: payment.id,
    parentOrderId: payment.parent_order_id,
    customerId: payment.customer_id,
    reason
  }, { idempotencyKey: `payment.failed:${payment.id}:${reason}`, client });
}

export async function publishPaymentRefunded(payment, refund, { client } = {}) {
  return publishDomainEvent(DomainEvents.PAYMENT_REFUNDED, {
    paymentId: payment.id,
    refundId: refund.id,
    amountEtb: refund.amount_etb,
    reason: refund.reason
  }, { idempotencyKey: `payment.refunded:${refund.id}`, client });
}
