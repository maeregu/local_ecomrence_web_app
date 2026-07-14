# Phase 9 — Enterprise Payment Platform

## 1. Architecture Diagram

```mermaid
flowchart TB
  subgraph Business["Business Modules"]
    Checkout[Checkout Service]
    Orders[Orders Routes]
    Admin[Admin Portal]
    Vendor[Vendor Portal]
  end

  subgraph PaymentCore["Payment Core"]
    PS[paymentService.js]
    SM[paymentStateMachine.js]
    RE[refundEngine.js]
    SS[settlementService.js]
    PA[paymentAnalytics.js]
    EB[eventBus.js]
  end

  subgraph Adapters["Provider Adapters"]
    COD[Cash on Delivery]
    TB[Telebirr]
    CBE[CBE Birr]
    CH[Chapa]
    ST[Stripe - future]
    PP[PayPal - future]
    BT[Bank Transfer - future]
  end

  subgraph Infra["Infrastructure"]
    WH[Webhook Queue]
    IDEM[Idempotency Store]
    AUDIT[Audit Logs]
    WORKER[Payment Workers]
  end

  Checkout --> PS
  Orders --> PS
  Admin --> PS
  Admin --> SS
  Admin --> RE
  PS --> SM
  PS --> EB
  PS --> RE
  PS --> COD
  PS --> TB
  PS --> CBE
  PS --> CH
  PS --> ST
  PS --> PP
  PS --> BT
  WH --> PS
  WORKER --> WH
  WORKER --> PS
  PS --> IDEM
  PS --> AUDIT
  PS --> PA
```

## 2. Complete File Tree

```
apps/api/src/
├── db/migrations/010_payment_platform.sql
├── routes/
│   ├── payments.js
│   └── webhooks.js
├── services/
│   ├── paymentService.js
│   ├── refundEngine.js
│   ├── settlementService.js
│   ├── paymentAnalytics.js
│   ├── domainEvents.js          (extended)
│   ├── checkoutService.js       (integrated)
│   └── payments/
│       ├── paymentStateMachine.js
│       ├── paymentEvents.js
│       └── providers/
│           ├── index.js
│           ├── cashOnDelivery.js
│           ├── telebirr.js
│           ├── cbeBirr.js
│           ├── chapa.js
│           ├── stripe.js
│           ├── paypal.js
│           └── bankTransfer.js
apps/api/test/payment.integration.test.mjs
apps/web/
├── services/paymentService.js
└── hooks/usePayments.js
scripts/verify-phase9-payments.ps1
docs/PHASE9_PAYMENT_PLATFORM.md
```

## 3. Payment Flow Diagram

```mermaid
sequenceDiagram
  participant C as Customer
  participant API as Checkout API
  participant PS as Payment Service
  participant AD as Provider Adapter
  participant GW as Gateway
  participant WH as Webhook Handler

  C->>API: POST /checkout (Idempotency-Key)
  API->>API: Create parent_order + vendor orders
  API->>PS: createPayment(parentOrderId, amount, method)
  PS->>AD: createPayment(ctx)
  AD->>GW: Initialize (Telebirr/Chapa/CBE) or COD eligibility
  GW-->>AD: reference + checkoutUrl
  AD-->>PS: pending + providerReference
  PS-->>API: payment record + checkoutUrl
  API-->>C: order + payment

  alt Digital payment
    C->>GW: Complete payment
    GW->>WH: POST /api/webhooks/{provider}
    WH->>WH: Verify signature, dedup, queue
    WH->>PS: processWebhookQueue → capture
    PS->>AD: verifyWebhook / capture
    PS->>PS: Update status → captured
  else COD
    C->>API: Receive order
    Note over PS: Vendor marks delivered
    API->>PS: capturePayment (admin/vendor)
    PS->>AD: capturePayment
    PS->>PS: status → captured
  end
```

## 4. Adapter Architecture

Every provider implements the same interface:

| Operation | Description |
|-----------|-------------|
| `createPayment` | Initialize payment / eligibility check |
| `authorizePayment` | Hold funds (digital) |
| `capturePayment` | Settle funds |
| `cancelPayment` | Void authorization |
| `refundPayment` | Return funds |
| `verifyPayment` | Poll provider status |
| `verifyWebhook` | Validate callback signature + parse event |

Registration:

```javascript
import { registerPaymentProvider } from './providers/index.js';
registerPaymentProvider('stripe', stripeLiveAdapter);
```

Business modules call only `paymentService` — never `fetch('telebirr.et')` directly.

## 5. Database Changes (`010_payment_platform.sql`)

| Table | Purpose |
|-------|---------|
| `payments` | Core payment record per parent order |
| `payment_transactions` | State transition audit trail |
| `payment_refunds` | Full/partial refunds with approval workflow |
| `payment_idempotency_keys` | Duplicate request prevention |
| `payment_webhook_logs` | Every webhook received |
| `payment_webhook_queue` | Async webhook processing + retries |
| `payment_provider_logs` | Gateway latency + availability |
| `payment_audit_logs` | Security audit trail |
| `settlement_batches` | Vendor payout batches |
| `settlement_items` | Per-order commission split |
| `payment_provider_config` | COD limits, provider toggles |
| `payment_provider_metadata_cache` | Cached provider metadata |

Extended `payment_method` enum: `chapa`, `stripe`, `paypal`, `bank_transfer`.

## 6. Webhook Flow

```
Gateway POST → /api/webhooks/{provider}
  → verifyWebhook (signature)
  → INSERT payment_webhook_logs
  → replay check (idempotency_key unique per provider)
  → INSERT payment_webhook_queue
  → Worker: processWebhookQueue()
  → capturePayment / update status
  → exponential backoff on failure (max 5 attempts)
```

## 7. Refund Flow

```
Admin/Vendor → POST /api/payments/:id/refund
  → refundEngine.processRefund()
  → amount ≤ captured - already_refunded
  → if amount > threshold → pending_approval
  → else → provider.refundPayment()
  → payment status → refunded | partially_refunded
  → publishDomainEvent(PAYMENT_REFUNDED)
  → audit log

Admin → POST /api/payments/refunds/:id/approve
  → executeRefund()
```

## 8. Settlement Architecture

```
Captured payments in period
  → createSettlementBatch(periodStart, periodEnd)
  → For each vendor order:
      gross = order.total_etb
      commission = gross × marketplace_fee%
      vendor_earnings = gross - commission
  → settlement_items + settlement_batches
  → finalizeSettlementBatch()
  → publishDomainEvent(PAYOUT_PROCESSED) per vendor
  → Future: bank transfer integration
```

## 9. Security Strategy

| Threat | Mitigation |
|--------|------------|
| Card data exposure | Never store PAN/CVV — PCI-conscious token-only |
| Webhook spoofing | HMAC signature verification per provider |
| Replay attacks | Unique idempotency_key on webhook_logs |
| Duplicate charges | payment_idempotency_keys + checkout idempotency |
| Credential leakage | All secrets via `process.env` |
| Secret rotation | Env-based keys; no hardcoded values |
| Audit | payment_audit_logs + payment_transactions |
| Auth | All payment routes require JWT; webhooks rate-limited |

## 10. Performance Strategy

| Technique | Implementation |
|-----------|----------------|
| Async webhooks | `payment_webhook_queue` + background worker |
| Retry backoff | `2^attempts` minutes, cap 60 |
| Provider metadata cache | `payment_provider_metadata_cache` with TTL |
| Indexed queries | status, customer, provider_reference |
| Worker batching | 25 items per tick |
| Latency tracking | `payment_provider_logs.latency_ms` |

## 11. Future Readiness

Extension points prepared for:

- **Subscriptions** — `payments.metadata` + recurring reference field
- **Escrow** — authorized → held → captured split via settlement
- **Installments** — partial capture amounts on `payments.captured_amount_etb`
- **Split payments** — `settlement_items` per vendor order
- **Multi-currency** — `payments.currency` column (default ETB)
- **International gateways** — Stripe/PayPal stubs registered

## 12. Environment Variables

```env
# Telebirr
TELEBIRR_SANDBOX=true
TELEBIRR_APP_ID=
TELEBIRR_APP_KEY=
TELEBIRR_MERCHANT_ID=
TELEBIRR_PUBLIC_KEY=
TELEBIRR_WEBHOOK_SECRET=
TELEBIRR_CALLBACK_URL=

# CBE Birr
CBE_BIRR_SANDBOX=true
CBE_BIRR_MERCHANT_CODE=
CBE_BIRR_API_KEY=
CBE_BIRR_WEBHOOK_SECRET=

# Chapa
CHAPA_SANDBOX=true
CHAPA_SECRET_KEY=
CHAPA_PUBLIC_KEY=
CHAPA_WEBHOOK_SECRET=

# Platform
PAYMENT_EXPIRY_HOURS=24
REFUND_AUTO_APPROVE_THRESHOLD=5000
MARKETPLACE_COMMISSION_RATE=2.5
PAYMENT_WORKER_INTERVAL_MS=60000
API_PUBLIC_URL=http://localhost:4000
```

## 13. API Surface

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/payments/providers` | List adapters |
| GET | `/api/payments/cod/eligibility` | COD rules check |
| POST | `/api/payments` | Create payment |
| POST | `/api/payments/:id/capture` | Capture |
| POST | `/api/payments/:id/refund` | Refund |
| POST | `/api/payments/:id/verify` | Verify with provider |
| GET | `/api/payments/analytics` | Admin metrics |
| POST | `/api/webhooks/telebirr` | Telebirr callback |
| POST | `/api/webhooks/chapa` | Chapa webhook |

## 14. Why This Is Production-Ready

1. **Provider-independent** — Business logic never calls gateways directly.
2. **State machine** — All transitions validated; no illegal status jumps.
3. **Idempotent** — Checkout + payment + webhook deduplication.
4. **Observable** — Transactions, provider logs, analytics, audit trail.
5. **Secure** — Signature verification, replay protection, no card storage.
6. **Resilient** — Queued webhooks, exponential backoff, safe retries.
7. **Ethiopian gateways** — Telebirr, CBE Birr, Chapa with sandbox stubs.
8. **COD production-ready** — Eligibility, limits, regional/vendor restrictions.
9. **Settlement-ready** — Commission split, batch payouts, vendor earnings.
10. **Extensible** — `registerPaymentProvider()` for Stripe/PayPal/bank transfer.
11. **Tested** — Integration tests + verify script for CI gates.
12. **UI preserved** — No redesign; `paymentService.js` + `usePayments` hook via apiClient.
