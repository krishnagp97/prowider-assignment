# Prowider – Lead Generation & Automatic Distribution System

A full-stack lead generation and automated distribution platform built with **Next.js (App Router, TypeScript)**, **PostgreSQL**, and **Prisma ORM**.

## Features Implemented
- **Customer Enquiry Form (`/request-service`)**: Public form with Zod validation and database-level duplicate prevention (same mobile number cannot submit twice for the same service, but can submit for different services).
- **Automatic Lead Distribution**:
  - **Service 1**: Mandatory `Provider 1` + 2 from `Providers 2, 3, 4`
  - **Service 2**: Mandatory `Provider 5` + 2 from `Providers 6, 7, 8`
  - **Service 3**: Mandatory `Providers 1 & 4` + 1 from `Providers 2, 3, 5, 6, 7, 8`
  - Persistent round-robin rotation stored in `AllocationState`
  - Monthly quota enforcement (`10` leads/month per provider) & active status checks
  - Marks leads as `PENDING_ALLOCATION` with `pendingReason` if mandatory/pool rules cannot be satisfied
- **Provider Testing Dashboard (`/dashboard`)**: Displays all 8 providers, services offered, monthly quota, total leads received, remaining quota, search, service filtering, pagination, and **automatic real-time updates** via Server-Sent Events (`/api/events`) with polling fallback.
- **Subscription & Payment Webhook Simulation**: `POST /api/subscribe` creates a `PENDING` payment; `POST /api/webhook/payment-success` verifies HMAC-SHA256 signatures, enforces `eventId` idempotency, handles failed payments, and resets provider monthly quota to `10` on success.
- **Error Handling & Recovery**: Notification failures are logged in `NotificationLog` without rolling back lead assignments and can be retried via `POST /api/notifications/retry`.
- **Protected Testing Panel (`/test-tools`)**: Secured via `TEST_TOOLS_SECRET` (`x-test-tools-secret` header) to test 1/10/20 simultaneous leads, payment webhooks, duplicate/invalid signatures, provider quotas, and retries.

---

## Installation & Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and set your PostgreSQL connection string and secrets:
   ```env
   DATABASE_URL="postgresql://postgres:postgres@localhost:5432/prowider?schema=public"
   WEBHOOK_SECRET="prowider-webhook-secret-2026"
   TEST_TOOLS_SECRET="prowider-admin-secret-2026"
   ```

3. **Push schema & seed the database**:
   ```bash
   npx prisma db push
   npx tsx prisma/seed.ts
   ```

4. **Run the development server**:
   ```bash
   npm run dev
   ```

---

## Database Design
- `Service`: 3 services (`SERVICE_1`, `SERVICE_2`, `SERVICE_3`).
- `Provider`: 8 providers (`PROVIDER_1`..`PROVIDER_8`) with `monthlyLeadQuota` (10), `leadsReceived`, `isActive`, and `subscriptionStatus`.
- `ProviderService`: Many-to-many mapping between providers and services.
- `Lead`: Customer enquiries with `@@unique([mobileNumber, serviceId])` enforcing the duplicate enquiry rule at the database level.
- `LeadAssignment`: Links `Lead` to `Provider` with `@@unique([leadId, providerId])` preventing duplicate assignments.
- `AllocationState`: Stores `rotationIndex` per `serviceId` so fair rotation persists across application restarts.
- `Payment` & `PaymentEvent`: Tracks pending/success/failed payments and webhook events with `eventId @unique` for idempotency.
- `NotificationLog`: Tracks `SENT` / `FAILED` notification deliveries and retry attempts.

---

## Lead Distribution & Concurrency
When a lead is submitted, `createAndDistributeLead` executes inside a PostgreSQL transaction (`prisma.$transaction`) and acquires row-level locks (`SELECT ... FOR UPDATE`) on candidate `Provider` rows (ordered by `id ASC` to prevent deadlocks) and the `AllocationState` row. This guarantees that even under 20+ simultaneous requests:
- No provider exceeds their monthly quota of 10.
- No provider receives the same lead twice.
- Round-robin rotation remains fair and atomic.
- No partially completed allocations occur.

---

## Webhook Security & Duplicate Prevention
- **HMAC-SHA256 Signature Verification**: `POST /api/webhook/payment-success` validates the `x-webhook-signature` header against the raw request body using `crypto.timingSafeEqual`. Invalid signatures return `401 Unauthorized`.
- **Idempotency**: Every webhook event carries a unique `eventId` stored in `PaymentEvent.eventId` (`@unique`). Repeated deliveries of the same `eventId` are detected and ignored without resetting quotas multiple times.

---

## API Documentation
- `POST /api/leads` — Submit a customer enquiry and trigger automatic distribution.
- `GET /api/dashboard?search=&service=&page=1&pageSize=5` — Fetch all 8 providers and paginated/filtered leads.
- `GET /api/events` — Server-Sent Events stream for real-time dashboard updates.
- `POST /api/subscribe` — Initiate a subscription (`PENDING` payment).
- `POST /api/webhook/payment-success` — Payment gateway webhook callback (requires `x-webhook-signature`).
- `POST /api/notifications/retry` — Retry failed `NotificationLog` entries.
- `POST /api/leads/retry-pending` — Retry `PENDING_ALLOCATION` leads.
- `GET / POST /api/test-tools` — Protected testing endpoints (requires `x-test-tools-secret`).
