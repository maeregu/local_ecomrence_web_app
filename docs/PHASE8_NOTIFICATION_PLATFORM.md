# Phase 8 — Enterprise Notification & Communication Platform

## 1. Architecture Diagram

```mermaid
flowchart TB
  subgraph Business["Business Modules"]
    Checkout[Checkout Service]
    Auth[Auth Routes]
    Marketplace[Marketplace Service]
    Vendor[Vendor Portal]
    Admin[Admin Portal]
  end

  subgraph EventLayer["Event Layer"]
    EB[eventBus.js]
    Outbox[(domain_event_outbox)]
  end

  subgraph NotificationCore["Notification Core"]
    NS[notificationService.js]
    Prefs[(notification_preferences)]
    Notif[(notifications)]
    Sched[(notification_scheduled)]
    Deliv[(notification_deliveries)]
    Tpl[(notification_templates)]
  end

  subgraph Channels["Pluggable Providers"]
    InApp[in_app]
    Email[email — console → SES/SendGrid]
    SMS[sms — Ethio Telecom / Africa's Talking / Twilio]
    Push[push — FCM ready]
  end

  subgraph Workers["Background Workers"]
    W1[Scheduled sender]
    W2[Retry processor]
  end

  Checkout --> EB
  Auth --> EB
  Marketplace --> EB
  Vendor --> EB
  Admin --> EB
  EB --> Outbox
  EB --> NS
  NS --> Prefs
  NS --> Notif
  NS --> Sched
  NS --> Deliv
  NS --> Tpl
  NS --> InApp
  NS --> Email
  NS --> SMS
  NS --> Push
  W1 --> NS
  W2 --> Deliv
```

## 2. Complete File Tree (Phase 8)

```
apps/api/src/
├── db/migrations/009_notification_platform.sql
├── routes/notifications.js
├── services/
│   ├── eventBus.js
│   ├── notificationService.js
│   └── notifications/
│       ├── orderEvents.js
│       ├── providers.js
│       └── templateEngine.js
apps/api/test/notification.integration.test.mjs
apps/web/
├── services/notificationService.js
├── hooks/useNotifications.js
└── app/account/notifications/page.jsx   (enhanced, same design language)
scripts/verify-phase8-notifications.ps1
docs/PHASE8_NOTIFICATION_PLATFORM.md
```

## 3. Event Flow Diagram

```mermaid
sequenceDiagram
  participant BL as Business Logic
  participant EB as Event Bus
  participant OB as Outbox
  participant NS as Notification Service
  participant PR as Provider
  participant DL as Delivery Log

  BL->>EB: publishDomainEvent(type, payload)
  EB->>OB: INSERT (idempotency_key)
  alt duplicate key
    EB-->>BL: { duplicate: true }
  else new event
    EB->>NS: processDomainEvent()
    NS->>NS: check preferences
    NS->>NS: render template
    NS->>NS: INSERT notifications
    NS->>DL: INSERT notification_deliveries
    NS->>PR: deliver(channel, payload)
    PR-->>NS: delivered / failed
    NS->>DL: UPDATE status
    EB->>OB: status = processed
  end
```

## 4. Notification Architecture

| Layer | Responsibility |
|-------|----------------|
| **Domain events** | Canonical business facts (`order.created`, `wishlist.price_dropped`, etc.) |
| **Outbox** | Durable, idempotent event log before side effects |
| **Notification service** | Maps events → user notifications, respects preferences |
| **Delivery log** | Per-channel attempts, analytics, retry state |
| **Providers** | Swappable channel adapters (console stubs today) |

Business modules **never** send email/SMS directly. They call `publishDomainEvent()` or `createNotification()`.

## 5. Provider Architecture

```javascript
// providers.js — registerProvider(channel, handler) for future SES, Twilio, FCM
PROVIDERS = { in_app, email, sms, push }
```

| Channel | Current adapter | Future |
|---------|-----------------|--------|
| in_app | Immediate (record only) | WebSocket |
| email | Console log | Amazon SES, SendGrid, Mailgun |
| sms | Console log | Ethio Telecom, Africa's Talking, Twilio |
| push | Console log | Firebase Cloud Messaging |
| whatsapp | Extension point | WhatsApp Business API |
| telegram | Extension point | Telegram Bot API |

Templates live in `notification_templates` with `{{variable}}` substitution via `templateEngine.js`.

## 6. Database Changes (`009_notification_platform.sql`)

| Table | Purpose |
|-------|---------|
| `notifications` (extended) | `title`, `event_type`, `is_archived`, `metadata`, `idempotency_key` |
| `notification_preferences` | Per-user category × channel toggles |
| `notification_templates` | Localized, branded templates |
| `notification_deliveries` | Delivery status, retries, analytics |
| `notification_scheduled` | Deferred notifications |
| `domain_event_outbox` | Transactional outbox / dedup |
| `push_device_tokens` | Web/Android/iOS registration |

Indexes: idempotency, list pagination, full-text search, retry queue, scheduled due dates.

## 7. Retry Strategy

```
Failed delivery
  → attempts++
  → next_retry_at = now + 2^attempts minutes (cap 60)
  → max_attempts = 5
  → last_error logged
  → ready for dead-letter queue extension
```

`runNotificationWorkers()` processes scheduled notifications and retries every 60s (configurable via `NOTIFICATION_WORKER_INTERVAL_MS`).

## 8. Security Strategy

| Threat | Mitigation |
|--------|------------|
| Spoofing | Notifications always created server-side from domain events |
| Spam | Rate limits on messaging; idempotency keys on events |
| Duplicates | `idempotency_key` on outbox + notifications |
| Unauthorized access | All routes require auth; updates scoped by `user_id` |
| Ownership | `markRead`, `archive`, `delete` validate `user_id` match |

## 9. Performance Strategy

- **Batch**: Worker processes 25–50 items per tick
- **Queue**: Outbox decouples write path from delivery
- **Pagination**: API `page`/`limit` with indexed queries
- **Lazy loading**: Frontend infinite scroll via IntersectionObserver
- **Caching**: Unread count endpoint for header badge
- **Dedup**: Idempotency keys prevent duplicate notifications

## 10. Future Scalability Strategy

| Extension | Integration point |
|-----------|-------------------|
| Kafka / RabbitMQ / Redis Streams | Replace in-process `EventEmitter` in `eventBus.js`; consume outbox |
| Amazon SES / SendGrid | `registerProvider('email', sesAdapter)` |
| Firebase Cloud Messaging | `registerProvider('push', fcmAdapter)` + `push_device_tokens` |
| Dead-letter queue | Failed deliveries where `attempts >= max_attempts` |
| WebSocket | Real-time in-app push via `subscribeDomainEvent` |

## 11. API Surface

`GET/PATCH/POST/DELETE /api/notifications/*`

- List, search, filter, archive
- Mark read/unread, mark all read
- Preferences CRUD
- Push token registration
- Delivery analytics
- Admin worker trigger

Legacy routes (`/api/customer/notifications`, vendor, admin) delegate to the same service.

## 12. Why This Is Production-Ready

1. **Decoupled architecture** — Business logic emits events; delivery is async and channel-agnostic.
2. **Idempotent outbox** — Safe retries and duplicate prevention at the event layer.
3. **Preference-aware** — Users control channels per category; settings sync to `notification_preferences`.
4. **Observable** — Every delivery logged with status, attempts, and errors.
5. **Extensible providers** — One-line adapter registration for real email/SMS/push vendors.
6. **Template engine** — DB-backed templates with localization and HTML/plain variants.
7. **Scheduled + retry workers** — Background processing without blocking HTTP requests.
8. **Security by design** — Ownership checks, no client-side notification creation.
9. **Tested** — Integration tests + verify script for CI gates.
10. **UI preserved** — Notification center enhanced within existing design system (`leaf`, `ink`, `shadow-soft`).

## Domain Events Reference

| Event | Trigger |
|-------|---------|
| `order.created` | Checkout complete |
| `order.confirmed/packed/shipped/delivered/cancelled` | Status transitions |
| `vendor.new_order` | New vendor order |
| `vendor.low_stock` | Inventory below threshold |
| `vendor.approved/suspended` | Admin vendor actions |
| `review.received/replied` | Review lifecycle |
| `wishlist.price_dropped/back_in_stock` | Wishlist alerts |
| `message.received` | Conversation message |
| `security.password_changed/login_success/alert` | Auth & security |
| `promotion.started` | Admin broadcast |
| `admin.vendor_application` | Vendor registration |
