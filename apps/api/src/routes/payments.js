import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, HttpError } from '../utils/http.js';
import {
  createPayment,
  authorizePayment,
  capturePayment,
  cancelPayment,
  refundPayment,
  approvePaymentRefund,
  verifyPayment,
  retryPayment,
  getPaymentStatus,
  getTransactionHistory,
  getPaymentById,
  getPaymentByParentOrder,
  listPayments,
  checkCodEligibility
} from '../services/paymentService.js';
import { getPaymentAnalytics } from '../services/paymentAnalytics.js';
import { listRefunds } from '../services/refundEngine.js';
import {
  createSettlementBatch,
  finalizeSettlementBatch,
  getSettlementBatch,
  listSettlementBatches
} from '../services/settlementService.js';
import { listPaymentProviders } from '../services/payments/providers/index.js';
import { requirePaymentsAdmin } from '../middleware/rbac.js';

const router = Router();
router.use(authenticate);

const paymentMethodEnum = z.enum(['cash_on_delivery', 'telebirr', 'cbe_birr', 'chapa', 'stripe', 'paypal', 'bank_transfer']);

router.get('/providers', asyncHandler(async (_req, res) => {
  res.json({ data: listPaymentProviders() });
}));

router.get('/analytics', asyncHandler(async (req, res) => {
  await requirePaymentsAdmin(req);
  const days = Number(req.query.days) || 30;
  const analytics = await getPaymentAnalytics({ days, provider: req.query.provider });
  res.json({ data: analytics });
}));

router.get('/cod/eligibility', validate(z.object({
  parentOrderId: z.string().uuid().optional(),
  deliveryZone: z.string().min(2),
  amountEtb: z.coerce.number().positive()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await checkCodEligibility({
    parentOrderId: req.query.parentOrderId,
    customerId: req.user.id,
    deliveryZone: req.query.deliveryZone,
    amountEtb: req.query.amountEtb
  });
  res.json({ data: result });
}));

router.get('/refunds/list', validate(z.object({
  paymentId: z.string().uuid().optional(),
  status: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
}), 'query'), asyncHandler(async (req, res) => {
  await requirePaymentsAdmin(req);
  const result = await listRefunds(req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.get('/settlements', validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.string().optional()
}), 'query'), asyncHandler(async (req, res) => {
  await requirePaymentsAdmin(req);
  const result = await listSettlementBatches(req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.get('/settlements/:id', asyncHandler(async (req, res) => {
  await requirePaymentsAdmin(req);
  const batch = await getSettlementBatch(req.params.id);
  res.json({ data: batch });
}));

router.get('/', validate(z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.string().optional(),
  provider: z.string().optional()
}), 'query'), asyncHandler(async (req, res) => {
  const result = await listPayments(req.user.id, req.user.role, req.query);
  res.json({ data: result.items, meta: result.meta });
}));

router.get('/order/:parentOrderId', asyncHandler(async (req, res) => {
  const payment = await getPaymentByParentOrder(req.params.parentOrderId, req.user.id, req.user.role);
  res.json({ data: payment });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const payment = await getPaymentById(req.params.id, req.user.id, req.user.role);
  res.json({ data: payment });
}));

router.get('/:id/status', asyncHandler(async (req, res) => {
  const result = await getPaymentStatus(req.params.id, req.user.id, req.user.role);
  res.json({ data: result });
}));

router.get('/:id/transactions', asyncHandler(async (req, res) => {
  const result = await getTransactionHistory(req.params.id, req.user.id, req.user.role);
  res.json({ data: result });
}));

router.post('/', validate(z.object({
  parentOrderId: z.string().uuid(),
  paymentMethod: paymentMethodEnum,
  amountEtb: z.number().positive(),
  returnUrl: z.string().url().optional(),
  metadata: z.record(z.unknown()).optional()
})), asyncHandler(async (req, res) => {
  const idempotencyKey = req.headers['idempotency-key'] || req.headers['x-idempotency-key'];
  const result = await createPayment({
    parentOrderId: req.body.parentOrderId,
    customerId: req.user.id,
    paymentMethod: req.body.paymentMethod,
    amountEtb: req.body.amountEtb,
    idempotencyKey: idempotencyKey ? String(idempotencyKey) : undefined,
    returnUrl: req.body.returnUrl,
    metadata: req.body.metadata
  });
  res.status(result.duplicate ? 200 : 201).json({ data: result });
}));

router.post('/:id/authorize', asyncHandler(async (req, res) => {
  await requirePaymentsAdmin(req);
  const payment = await authorizePayment(req.params.id, req.user.id, req.user.role);
  res.json({ data: payment });
}));

router.post('/:id/capture', asyncHandler(async (req, res) => {
  const payment = await capturePayment(req.params.id, req.user.id, req.user.role, {
    actorIp: req.ip,
    actorUser: req.user
  });
  res.json({ data: payment });
}));

router.post('/:id/cancel', validate(z.object({ reason: z.string().optional() })), asyncHandler(async (req, res) => {
  const payment = await cancelPayment(req.params.id, req.user.id, req.user.role, req.body.reason);
  res.json({ data: payment });
}));

router.post('/:id/verify', asyncHandler(async (req, res) => {
  const result = await verifyPayment(req.params.id, req.user.id, req.user.role);
  res.json({ data: result });
}));

router.post('/:id/retry', asyncHandler(async (req, res) => {
  const idempotencyKey = req.headers['idempotency-key'] || req.headers['x-idempotency-key'];
  const result = await retryPayment(req.params.id, req.user.id, req.user.role, {
    idempotencyKey: idempotencyKey ? String(idempotencyKey) : undefined
  });
  res.json({ data: result });
}));

router.post('/:id/refund', validate(z.object({
  amountEtb: z.number().positive(),
  reason: z.string().min(3),
  requiresApproval: z.boolean().optional()
})), asyncHandler(async (req, res) => {
  if (req.user.role === 'admin') {
    await requirePaymentsAdmin(req);
  } else if (req.user.role !== 'vendor') {
    throw new HttpError(403, 'Only admin or vendor can initiate refunds');
  }
  const result = await refundPayment(req.params.id, {
    amountEtb: req.body.amountEtb,
    reason: req.body.reason,
    initiatedBy: req.user.id,
    requiresApproval: req.user.role === 'vendor' ? true : req.body.requiresApproval,
    actorRole: req.user.role,
    actorUserId: req.user.id
  });
  res.json({ data: result });
}));

router.post('/refunds/:refundId/approve', asyncHandler(async (req, res) => {
  await requirePaymentsAdmin(req);
  const result = await approvePaymentRefund(req.params.refundId, req.user.id);
  res.json({ data: result });
}));

router.post('/settlements', validate(z.object({
  periodStart: z.string().datetime(),
  periodEnd: z.string().datetime()
})), asyncHandler(async (req, res) => {
  await requirePaymentsAdmin(req);
  const batch = await createSettlementBatch({
    periodStart: req.body.periodStart,
    periodEnd: req.body.periodEnd,
    createdBy: req.user.id
  });
  res.status(201).json({ data: batch });
}));

router.post('/settlements/:id/finalize', asyncHandler(async (req, res) => {
  await requirePaymentsAdmin(req);
  const batch = await finalizeSettlementBatch(req.params.id, req.user.id);
  res.json({ data: batch });
}));

export default router;
