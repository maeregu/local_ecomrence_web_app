export const PaymentStatus = {
  PENDING: 'pending',
  AUTHORIZED: 'authorized',
  CAPTURED: 'captured',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
  REFUNDED: 'refunded',
  PARTIALLY_REFUNDED: 'partially_refunded',
  EXPIRED: 'expired'
};

const TRANSITIONS = {
  pending: ['authorized', 'captured', 'failed', 'cancelled', 'expired'],
  authorized: ['captured', 'failed', 'cancelled', 'expired'],
  captured: ['refunded', 'partially_refunded'],
  partially_refunded: ['refunded', 'partially_refunded'],
  failed: [],
  cancelled: [],
  refunded: [],
  expired: []
};

export function canTransition(fromStatus, toStatus) {
  if (!fromStatus || !toStatus) return false;
  if (fromStatus === toStatus) return true;
  return (TRANSITIONS[fromStatus] || []).includes(toStatus);
}

export function assertTransition(fromStatus, toStatus) {
  if (!canTransition(fromStatus, toStatus)) {
    throw new Error(`Invalid payment transition: ${fromStatus} → ${toStatus}`);
  }
}

export function isTerminalStatus(status) {
  return ['failed', 'cancelled', 'refunded', 'expired'].includes(status);
}

export function isRefundable(status) {
  return status === PaymentStatus.CAPTURED || status === PaymentStatus.PARTIALLY_REFUNDED;
}
