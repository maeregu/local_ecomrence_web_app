import { assertPermission } from '../services/adminPortalService.js';
import { HttpError } from '../utils/http.js';

/**
 * Require top-level admin role + granular finance/payments permission.
 * Support/analyst roles cannot mutate money paths.
 */
export async function requirePaymentsAdmin(req) {
  if (req.user?.role !== 'admin') {
    throw new HttpError(403, 'Admin access required');
  }
  return assertPermission(req.user.id, 'payments');
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new HttpError(401, 'Authentication required'));
    if (!roles.includes(req.user.role)) return next(new HttpError(403, 'Insufficient permissions'));
    next();
  };
}

/**
 * Capture/authorize policy:
 * - Digital methods: admin (finance) or system/webhook only
 * - COD: customer (own), vendor (own orders), or admin
 */
export function canCapturePayment(user, payment, { forceAdmin = false } = {}) {
  if (!user || !payment) return false;
  if (user.role === 'admin') return true;
  if (forceAdmin) return false;
  if (payment.payment_method === 'cash_on_delivery') {
    return user.role === 'customer' && payment.customer_id === user.id;
  }
  return false;
}
