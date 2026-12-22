# Prowider – Lead Generation & Automatic Distribution

**Live Demo:** [https://prowider-assignment-five.vercel.app/](https://prowider-assignment-five.vercel.app/)

A full-stack lead generation and automatic distribution platform built with **Next.js (App Router, TypeScript)**, **PostgreSQL (Neon)**, and **Prisma ORM**.

---

## 1. Installation & Local Setup

```bash
npm install
cp .env.example .env   # Add your PostgreSQL DATABASE_URL, WEBHOOK_SECRET, TEST_TOOLS_SECRET
npx prisma db push
npx tsx prisma/seed.ts
npm run dev
```

---

## 2. Database Setup & Deployment
- **Database**: Hosted on **Neon PostgreSQL** (`@prisma/client` v6).
- **Schema & Seed**: Applied with `npx prisma db push` and seeded with 3 services and 8 providers (`monthlyLeadQuota = 10`) via `npx tsx prisma/seed.ts`.
- **Deployment**: Hosted on **Vercel** with `DATABASE_URL`, `WEBHOOK_SECRET`, and `TEST_TOOLS_SECRET` configured in Vercel Environment Variables.

---

## 3. Database Design
- `Service` & `Provider`: 3 services (`SERVICE_1`–`SERVICE_3`) and 8 providers (`PROVIDER_1`–`PROVIDER_8`) linked via `ProviderService`.
- `Lead`: Stores customer enquiries with `@@unique([mobileNumber, serviceId])` to block duplicate enquiries for the same mobile + service at the DB level.
- `LeadAssignment`: Links leads to providers with `@@unique([leadId, providerId])` so no provider receives the same lead twice.
- `AllocationState`: Persists the round-robin `rotationIndex` per service across restarts.
- `Payment` & `PaymentEvent`: Tracks subscription payments and webhook events (`eventId @unique` for idempotency).
- `NotificationLog`: Records `SENT` / `FAILED` notifications for retry recovery.

---

## 4. Lead Distribution & Concurrency
- **Routing Rules**: Every lead is assigned to 3 providers (mandatory provider(s) + fair round-robin pool). If a mandatory provider is inactive or out of quota, the lead is marked `PENDING_ALLOCATION` with `pendingReason`.
- **Concurrency Safety**: Distribution runs inside `prisma.$transaction` using PostgreSQL row-level locks (`SELECT ... FOR UPDATE`) on candidate `Provider` rows and `AllocationState`. Even under 20+ simultaneous requests, quotas are never exceeded and no partial allocations occur.

---

## 5. Webhook Security & Duplicate Prevention
- **Signature Verification**: `POST /api/webhook/payment-success` verifies the `x-webhook-signature` header using HMAC-SHA256 (`crypto.timingSafeEqual`). Invalid signatures return `401 Unauthorized`.
- **Idempotency**: Each webhook event has a unique `eventId` stored in `PaymentEvent.eventId` (`@unique`). Duplicate webhook calls are ignored so quotas are never reset multiple times.

---

## 6. API Documentation
| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/leads` | `POST` | Submit enquiry & trigger automatic distribution |
| `/api/dashboard` | `GET` | Fetch 8 providers, quotas, and paginated/filtered leads |
| `/api/events` | `GET` | Server-Sent Events (SSE) stream for live dashboard updates |
| `/api/subscribe` | `POST` | Create a `PENDING` subscription payment |
| `/api/webhook/payment-success` | `POST` | Process HMAC-signed payment webhook & reset quota |
| `/api/notifications/retry` | `POST` | Retry failed `NotificationLog` entries |
| `/api/leads/retry-pending` | `POST` | Retry `PENDING_ALLOCATION` leads |
| `/api/test-tools` | `GET` / `POST` | Protected testing endpoints (`x-test-tools-secret` header) |

**Testing Panel (`/test-tools`) Password:** `prowider-admin-secret-2026` (or the value of `TEST_TOOLS_SECRET` in your environment).
