import { Router } from 'express';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler, HttpError } from '../utils/http.js';
import { processWebhook } from '../services/paymentService.js';

const router = Router();

const webhookLimiter = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false
});

router.use(webhookLimiter);

function rawBodyParser(req, res, next) {
  if (req.rawBody) return next();
  express.json({ limit: '256kb' })(req, res, next);
}

async function handleProviderWebhook(provider, req, res) {
  const signature = req.headers['x-signature']
    || req.headers['x-telebirr-signature']
    || req.headers['x-cbe-signature']
    || req.headers['x-chapa-signature']
    || req.headers['chapa-signature']
    || req.body?.signature;

  const result = await processWebhook(provider, {
    payload: req.body,
    signature,
    rawBody: req.rawBody || JSON.stringify(req.body),
    headers: req.headers
  });

  res.json({ data: result });
}

router.post('/telebirr', rawBodyParser, asyncHandler(async (req, res) => {
  await handleProviderWebhook('telebirr', req, res);
}));

router.post('/cbe-birr', rawBodyParser, asyncHandler(async (req, res) => {
  await handleProviderWebhook('cbe_birr', req, res);
}));

router.post('/chapa', rawBodyParser, asyncHandler(async (req, res) => {
  await handleProviderWebhook('chapa', req, res);
}));

router.post('/stripe', rawBodyParser, asyncHandler(async (req, res) => {
  await handleProviderWebhook('stripe', req, res);
}));

router.post('/paypal', rawBodyParser, asyncHandler(async (req, res) => {
  await handleProviderWebhook('paypal', req, res);
}));

router.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'payment-webhooks' });
});

export default router;
