# BookMyVendor Backend — Change Log & Session Context (`CONTEXT.md`)

This file tracks every change made across phases so Saksham, Pratham, and any future contributor/agent can see what was added, modified, migrated, and verified.

---

## Session Baseline — Step A (Local Setup & Baseline Verification)
- **`.env` (local only, gitignored):** Configured for `ep-damp-leaf` Neon PostgreSQL (`DATABASE_URL` + `DIRECT_URL`), `BETTER_AUTH_URL=http://localhost:5000`, generated 64-char hex `BETTER_AUTH_SECRET` and `VERIFICATION_ENCRYPTION_KEY`, and development-only safety flags (`VERIFICATION_LIVE_COLLECTION_ENABLED=false`, `MAIL_PROVIDER=dev-file`, `SMS_PROVIDER=dev-file`, `MALWARE_SCANNER_MODE=synthetic-dev`).
- **Baseline Checks Verified:**
  - `prisma:validate` & `prisma:generate` passed
  - `npx prisma migrate status` confirmed 4 existing migrations up to date
  - `typecheck` & `build` passed
  - `GET /api/v1/health` and `GET /api/v1/health/db` returned `200 OK`

---

## Phase 4 — Public Vendor Discovery, Search, Filtering, Ranking & Saved Vendors
- **Branch:** `feat/phase-4-discovery` (branched from `main`)

### 1. Database & Migration
- **`prisma/schema.prisma`:** Added `SavedVendor` model (`id` UUID v7, `userId`, `vendorId`, `createdAt`, `@@unique([userId, vendorId])`, indexes on `(userId, createdAt)` and `vendorId`) and relations on `User` and `Vendor`.
- **`prisma/migrations/20261204112814_add_saved_vendor/migration.sql`:** Created and applied `saved_vendor` table migration to Neon DB.

### 2. New & Updated Source Files
- **`src/config/discovery.ts`:** Added configurable ranking weights (`searchRelevance: 0.6`, `profileCompleteness: 0.25`, `portfolioCompleteness: 0.15`) and pagination defaults/limits.
- **`src/modules/discovery/`:**
  - `discovery.validator.ts`: Zod schemas for search/filter/sort/pagination queries, autocomplete suggestions, and slug/portfolioId params (`maxPrice >= minPrice` enforced).
  - `discovery.ranking.ts`: Pure ranking & completeness functions (`computeSearchRelevanceScore`, `computeProfileCompletenessScore`, `computePortfolioCompletenessScore`, `computeVendorRanking`) deducting active `RANKING_PENALTY` points.
  - `discovery.repository.ts`: Strict public eligibility filter (`VERIFIED`, `ACTIVE`, `isPublished`, active owner, no active blocking penalties, >= 1 active service in active category), single-service category + price filter, and public-only field projections.
  - `discovery.service.ts` & `discovery.controller.ts` & `discovery.routes.ts`: Implemented and documented:
    - `GET /api/v1/vendors`
    - `GET /api/v1/vendors/suggestions`
    - `GET /api/v1/vendors/locations`
    - `GET /api/v1/vendors/:slug`
    - `GET /api/v1/vendors/:slug/services`
    - `GET /api/v1/vendors/:slug/portfolio`
    - `GET /api/v1/vendors/:slug/portfolio/:portfolioId`
- **`src/modules/saved-vendors/`:**
  - `saved-vendors.validator.ts`, `saved-vendors.repository.ts`, `saved-vendors.service.ts`, `saved-vendors.controller.ts`, `saved-vendors.routes.ts`:
    - `POST /api/v1/users/me/saved-vendors/:vendorId` (concurrency-safe via `createMany({ skipDuplicates: true })`)
    - `GET /api/v1/users/me/saved-vendors` (preserves saved records when vendor becomes unavailable with `isAvailable: false, vendor: null`)
    - `DELETE /api/v1/users/me/saved-vendors/:vendorId`
- **`src/routes/index.ts`:** Mounted `vendorsRouter` before `discoveryRouter` on `/vendors` (so `/onboard` and `/me*` never collide with `/:slug`) and mounted `savedVendorsRouter` on `/users`.
- **`src/config/swagger.ts`:** Added `Discovery` and `Saved Vendors` OpenAPI tags.
- **`package.json`:** Added `"test": "tsx --test \"tests/**/*.test.ts\""`.
- **`TASKS.md` & `progress.md`:** Created phase/task tracker and updated Phase 4 completion status.

### 3. Automated Tests & Verification
- **`tests/discovery.unit.test.ts`:** 5 unit tests (search relevance, profile/portfolio completeness, ranking penalty deduction, query validation).
- **`tests/phase4.integration.test.ts`:** 5 live integration tests against Neon DB & Express app (eligibility & private-field exclusion, same-service category+price filtering, ranking penalty + deterministic sorting/pagination, public profile/services/portfolio/suggestions/locations + 404 for ineligible vendors, and concurrency-safe Saved Vendors + Better Auth cookie auth + unavailable vendor handling + Swagger spec).
- **Results:** `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**10 / 10 Passed**).

---

## Phase 5.1 — Consumer Enquiries
- **Branch:** `feat/phase-5.1-enquiries` (branched from `feat/phase-4-discovery`)

### 1. Database & Migration
- **`prisma/schema.prisma`:** Added `EnquiryStatus` enum (`OPEN`, `IN_DISCUSSION`, `DECLINED`, `CLOSED`, `CANCELLED`) and `Enquiry` model (`UUID v7`, `onDelete: Restrict` on `User` & `Vendor`, `onDelete: SetNull` on `Service`, indexes on `(consumerId, createdAt)`, `(vendorId, status, createdAt)`, and `serviceId`).
- **`prisma/migrations/20261204123253_add_consumer_enquiry/migration.sql`:** Created and applied `enquiry` table migration to Neon DB with `CHECK` constraints for positive `budgetMinor` and valid `eventEndAt >= eventStartAt`.

### 2. New & Updated Source Files
- **`src/modules/enquiries/`:**
  - `enquiries.validator.ts`: Zod validation for enquiry creation (future `eventStartAt`, `eventEndAt >= eventStartAt`, positive `budgetMinor`, ISO currency), pagination/status filter, and optional decline/cancel reason.
  - `enquiries.repository.ts` & `enquiries.service.ts`: Enforces self-enquiry rejection, vendor eligibility + `BOOKING_RESTRICTION` check, active vendor-owned service validation, duplicate active enquiry (`409`) and max-5 active enquiries per vendor (`409`) checks, participant-only access (`403`), historical access even after vendor suspension, and atomic status transitions.
  - `enquiries.controller.ts` & `enquiries.routes.ts`: Implemented with rate limiting (`30` / 15m on `POST /enquiries`) and Swagger docs:
    - `POST /api/v1/enquiries`
    - `GET /api/v1/enquiries/me`
    - `GET /api/v1/enquiries/:enquiryId`
    - `GET /api/v1/vendors/me/enquiries`
    - `POST /api/v1/enquiries/:enquiryId/decline`
    - `POST /api/v1/enquiries/:enquiryId/cancel`
    - `POST /api/v1/enquiries/:enquiryId/close`
- **`src/modules/vendors/vendors.routes.ts` & `src/routes/index.ts` & `src/config/swagger.ts`:** Wired routes and `Enquiries` OpenAPI tag.
- **`package.json`:** Restored exact `prisma@^7.10.1` and `swagger-jsdoc@^6.3.0` versions matching `package-lock.json`.
- **`TASKS.md` & `progress.md`:** Updated Phase 5.1 status to `VERIFIED`.

### 3. Automated Tests & Verification
- **`tests/enquiries.unit.test.ts`:** 2 unit tests (valid payload + past/invalid date/non-positive budget rejections).
- **`tests/phase5_1.integration.test.ts`:** 2 live integration tests against Neon DB & Express app (unauth/self-enquiry/restricted-vendor/service-mismatch checks, duplicate prevention, cross-user access blocking, decline/cancel/close transitions, historical access after vendor suspension, Swagger endpoints).
- **Results:** `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**14 / 14 Passed** across Phase 4 & 5.1).

---

## Phase 5.2 — Conversations & Messaging (REST + Socket.IO)
- **Branch:** `feat/phase-5.2-messaging` (branched from `feat/phase-5.1-enquiries`)

### 1. Database & Migration
- **`prisma/schema.prisma`:** Added `Conversation` (`enquiryId` unique), `Message` (`@@unique([conversationId, senderId, clientMessageId])`), and `ConversationReadState` (`@@unique([conversationId, userId])`), plus relations on `User`, `Vendor`, and `Enquiry`.
- **`prisma/migrations/20261204124027_add_conversations_messaging/migration.sql`:** Applied to Neon DB.

### 2. Dependencies & Source Changes
- **`package.json` / `package-lock.json`:** Installed `socket.io` and devDependency `socket.io-client`.
- **`src/middlewares/auth.middleware.ts`:** Extracted `authenticateNodeHeaders(headers)` for shared Better Auth HTTP + Socket.IO session verification.
- **`src/modules/enquiries/enquiries.repository.ts` & `enquiries.service.ts`:** Auto-creates a `Conversation` atomically when an enquiry is created; added `GET /api/v1/enquiries/:enquiryId/conversation`.
- **`src/modules/messaging/`:** Implemented validator, repository, service, controller, and Swagger-documented routes:
  - `GET /api/v1/conversations` (unread counts, latest preview, role filter)
  - `GET /api/v1/conversations/:conversationId`
  - `GET /api/v1/conversations/:conversationId/messages` (paginated + `afterId` reconnect recovery)
  - `POST /api/v1/conversations/:conversationId/messages` (idempotent via `clientMessageId`, transitions `OPEN` -> `IN_DISCUSSION`, rate-limited)
  - `POST /api/v1/conversations/:conversationId/read`
- **`src/realtime/socket.ts` & `src/server.ts`:** Mounted Socket.IO with Better Auth cookie auth, `trustedOrigins` validation, participant room authorization, persist-before-broadcast, rate limiting, and clean shutdown (`conversation:join`, `conversation:leave`, `message:send`, `message:new`, `conversation:read`, `typing:start`, `typing:stop`).
- **`src/routes/index.ts`, `src/config/swagger.ts`, `TASKS.md`, `progress.md`:** Updated routes, Swagger `Messaging` tag, and trackers.

### 3. Automated Tests & Verification
- **`tests/messaging.unit.test.ts`:** 2 unit tests (message trimming/validation, oversized/invalid payload rejection).
- **`tests/phase5_2.integration.test.ts`:** 2 live integration tests (REST participant auth, concurrent idempotent `clientMessageId`, unread count + `/read`, Socket.IO auth & untrusted origin rejection, room join denial, real-time `message:new` broadcast, `afterId` recovery, suspended vendor restriction preserving historical reads, Swagger spec).
- **`tests/phase5_1.integration.test.ts`:** Updated teardown to remove auto-created `Conversation` rows before `Enquiry` cleanup.
- **Results:** `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**18 / 18 Passed**).

---

## Phase 6.1 — Customized Quotations
- **Branch:** `feat/phase-6.1-quotations` (branched from `feat/phase-5.2-messaging`)

### 1. Database & Migration
- **`prisma/schema.prisma`:** Added `CancellationPolicyType` (`FLEXIBLE`, `MODERATE`, `STRICT`), `QuotationStatus` (`DRAFT`, `SENT`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN`, `SUPERSEDED`), `Quotation`, `QuotationItem`, and `QuotationStatusHistory`.
- **`prisma/migrations/20261204124646_add_quotations/migration.sql`:** Applied to Neon DB with financial `CHECK` constraints (`subtotalMinor`, `discountMinor`, `totalAmountMinor`, `requiredAdvanceMinor`, `remainingBalanceMinor`, `validityHours`, `quotation_item` math) and partial unique index `quotation_one_accepted_per_enquiry_idx`.

### 2. New & Updated Source Files
- **`src/modules/quotations/`:**
  - `quotations.pricing.ts`: Server-side totals & expiry clamping (`min(sentAt + validityHours, eventStartAt)`).
  - `quotations.validator.ts`, `quotations.repository.ts`, `quotations.service.ts`, `quotations.controller.ts`, `quotations.routes.ts`: Implemented and documented:
    - `POST /api/v1/enquiries/:enquiryId/quotations`
    - `GET /api/v1/quotations/me`
    - `GET /api/v1/quotations/:quotationId`
    - `PATCH /api/v1/quotations/:quotationId` (`DRAFT` only)
    - `POST /api/v1/quotations/:quotationId/send`
    - `POST /api/v1/quotations/:quotationId/revise` (marks active `SENT` parent as `SUPERSEDED`)
    - `POST /api/v1/quotations/:quotationId/accept` (serialized with `SELECT ... FOR UPDATE` on `enquiry`)
    - `POST /api/v1/quotations/:quotationId/reject`
    - `POST /api/v1/quotations/:quotationId/withdraw`
- **`src/modules/enquiries/enquiries.routes.ts`, `src/routes/index.ts`, `src/config/swagger.ts`, `TASKS.md`, `progress.md`:** Wired routes, Swagger `Quotations` tag, and trackers.

### 3. Automated Tests & Verification
- **`tests/quotations.unit.test.ts`:** 3 unit tests (server-side pricing math, invalid discount/advance/quantity rejection, expiry clamping).
- **`tests/phase6_1.integration.test.ts`:** 2 live integration tests against Neon DB & Express app (backend-computed totals ignoring client spoofs, authorization, immutable sent terms, revision chain, automatic expiry, concurrent accept vs withdraw race, Swagger spec).
- **Results:** `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**23 / 23 Passed**).

---

## Phase 6.2 — Booking Lifecycle
- **Branch:** `feat/phase-6.2-bookings` (branched from `feat/phase-6.1-quotations`)

### 1. Database & Migration
- **`prisma/schema.prisma`:** Added `BookingStatus`, `BookingPaymentStatus`, `PlatformSettings`, `Booking`, `BookingStatusHistory`, `IdempotencyKey`, and `Cancellation`.
- **`prisma/migrations/20261204125419_add_booking_lifecycle/migration.sql`:** Applied to Neon DB with financial `CHECK` constraints on `platform_settings`, `booking`, and `cancellation`.

### 2. New & Updated Source Files
- **`src/modules/bookings/`:**
  - `bookings.policies.ts`: 24h vendor approval & 30m payment deadline calculators (clamped to `serviceStartAt`), booking reference generator, and exact Flexible/Moderate/Strict/Vendor/Unpaid cancellation refund matrix.
  - `bookings.validator.ts`, `bookings.repository.ts`, `bookings.service.ts`, `bookings.controller.ts`, `bookings.routes.ts`: Implemented and documented:
    - `GET /api/v1/bookings/me` & `GET /api/v1/vendors/me/bookings`
    - `GET /api/v1/bookings/:bookingId` & `GET /api/v1/bookings/:bookingId/history`
    - `POST /api/v1/bookings/:bookingId/approve` (sets 30m `paymentDeadlineAt`)
    - `POST /api/v1/bookings/:bookingId/reject`
    - `POST /api/v1/bookings/:bookingId/cancel` (records `Cancellation` snapshot)
    - `POST /api/v1/bookings/:bookingId/mark-delivered` (`CONFIRMED` -> `IN_PROGRESS`)
    - `POST /api/v1/bookings/:bookingId/confirm-completion` (`IN_PROGRESS` -> `COMPLETED`)
    - `processExpiredBookings()` idempotent batch expiry processor.
- **`src/modules/quotations/quotations.service.ts`:** Atomically creates `Booking` inside `acceptQuotation`.
- **`src/modules/vendors/vendors.routes.ts`, `src/routes/index.ts`, `src/config/swagger.ts`, `TASKS.md`, `progress.md`:** Wired routes, Swagger `Bookings` tag, and trackers.

### 3. Automated Tests & Verification
- **`tests/bookings.unit.test.ts`:** 2 unit tests (24h/30m deadline clamping, complete Flexible/Moderate/Strict/Vendor/Unpaid cancellation refund matrix).
- **`tests/phase6_2.integration.test.ts`:** 2 live integration tests against Neon DB & Express app (atomic booking creation, authorization, delivery/completion gating, overlapping manual approvals, concurrent approve vs reject race, expiry processing, Swagger spec).
- **`tests/phase6_1.integration.test.ts`:** Updated teardown to remove `Booking`/`Cancellation`/`BookingStatusHistory` before `Quotation` cleanup.
- **Results:** `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**27 / 27 Passed**).

---

## Phase 7.1 — Payment Infrastructure
- **Branch:** `feat/phase-7.1-payments` (branched from `feat/phase-6.2-bookings`)

### 1. Database & Migration
- **`prisma/schema.prisma`:** Added `PaymentTransactionStatus`, `PaymentPurpose`, `Payment`, `PaymentAttempt`, `PaymentWebhookEvent`, and `PaymentReconciliationRecord`.
- **`prisma/migrations/20261204130151_add_payment_infrastructure/migration.sql`:** Applied to Neon DB with financial `CHECK` constraints and partial unique index `payment_one_succeeded_advance_per_booking_idx`.

### 2. New & Updated Source Files
- **`src/integrations/payment-provider.service.ts`:** `PaymentProviderAdapter` + `dev-test` HMAC-SHA256 provider (explicitly fail-closed `503` when `NODE_ENV === 'production'` or `PAYMENT_PROVIDER=disabled`).
- **`src/modules/payments/` & `src/modules/bookings/bookings.routes.ts`:** Implemented and documented:
  - `POST /api/v1/bookings/:bookingId/payments/advance` (idempotent, requires `AWAITING_PAYMENT`, enforces 30m deadline)
  - `POST /api/v1/bookings/:bookingId/payments/balance` (idempotent, prevents overpayment across pending & succeeded payments)
  - `GET /api/v1/bookings/:bookingId/payments` & `GET /api/v1/payments/:paymentId`
  - `POST /api/v1/webhooks/payments/:provider` (HMAC signature check, `eventId` deduplication, atomic booking confirmation on advance, late-payment reconciliation without confirming expired bookings).
- **`src/config/env.ts`, `.env.example`, `src/app.ts`, `src/types/express.d.ts`, `src/utils/ApiError.ts`, `src/routes/index.ts`, `src/config/swagger.ts`, `TASKS.md`, `progress.md`:** Updated config, rawBody capture, `503` helper, Swagger `Payments` tag, and trackers.

### 3. Automated Tests & Verification
- **`tests/payments.unit.test.ts`:** 2 unit tests (HMAC webhook signature verification & tampering rejection, payload/amount validation).
- **`tests/phase7_1.integration.test.ts`:** 2 live integration tests against Neon DB & Express app (advance before approval blocked, idempotent advance, invalid webhook signature `401`, duplicate webhook deduplication, partial/full balance & overpayment prevention, late payment after expiry routed to reconciliation without confirming booking, Swagger spec).
- **Results:** `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**31 / 31 Passed**).

---

## Phase 7.2 — Cancellations & Refunds
- **Branch:** `feat/phase-7.2-refunds` (branched from `feat/phase-7.1-payments`)

### 1. Database & Migration
- **`prisma/schema.prisma`:** Added `RefundStatus`, `Refund`, and `RefundAttempt` (`onDelete: Restrict` on `Booking`, `Cancellation`, `Payment`, `User`).
- **`prisma/migrations/20261204131018_add_refunds/migration.sql`:** Applied to Neon DB with `CHECK ("amountMinor" > 0)`.

### 2. New & Updated Source Files
- **`src/integrations/payment-provider.service.ts`:** Added `createRefund` (`dev-test` only; fail-closed `503` in production).
- **`src/modules/refunds/`:**
  - `refunds.allocation.ts`: Pure multi-payment refund allocator (`allocateRefundAcrossPayments`) capping each payment to its remaining refundable balance.
  - `refunds.validator.ts`, `refunds.repository.ts`, `refunds.service.ts`, `refunds.controller.ts`, `refunds.routes.ts`: Implemented and documented:
    - `POST /api/v1/bookings/:bookingId/refunds` (idempotent allocation across settled payments for cancelled or late-paid expired bookings)
    - `GET /api/v1/bookings/:bookingId/refunds` & `GET /api/v1/refunds/:refundId`
    - `POST /api/v1/admin/bookings/:bookingId/cancel` (`Role.ADMIN`, configurable refund percentage + `AuditLog`)
- **`src/modules/payments/payments.validator.ts` & `payments.service.ts`:** Added verified `refund.succeeded` and `refund.failed` webhook handling updating `Refund`, `Payment.refundedAmountMinor`, `Booking.refundedAmountMinor`, and `Booking.paymentStatus`.
- **`src/modules/bookings/bookings.routes.ts`, `src/routes/index.ts`, `src/config/swagger.ts`, `TASKS.md`, `progress.md`:** Wired routes, Swagger `Refunds` tag, and trackers.

### 3. Automated Tests & Verification
- **`tests/refunds.unit.test.ts`:** 2 unit tests (multi-payment allocation + exhausted payment skipping).
- **`tests/phase7_2.integration.test.ts`:** 2 live integration tests against Neon DB & Express app (partial refund across Advance + Balance payments, duplicate refund prevention, `refund.succeeded` & `refund.failed` webhooks, admin cancellation + `AuditLog`, Swagger spec).
- **Results:** `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**35 / 35 Passed**).

---

## Phase 7.3 — Commission, Earnings & Settlements
- **Branch:** `feat/phase-7.3-settlements` (branched from `feat/phase-7.2-refunds`)

### 1. Database & Migration
- **`prisma/schema.prisma`:** Added `VendorEarningStatus`, `SettlementStatus`, `VendorEarning` (`bookingId` unique, snapshotted `commissionRateBps`, `grossAmountMinor`, `commissionAmountMinor`, `netAmountMinor`), `Settlement` (`settlementReference` unique, `[vendorId, idempotencyKey]` unique), and `SettlementAttempt`.
- **`prisma/migrations/20261204132230_add_commission_earnings_settlements/migration.sql`:** Applied to Neon DB.

### 2. New & Updated Source Files
- **`src/integrations/payment-provider.service.ts`:** Added `createPayout` (`dev-test` only; fail-closed `503` in production).
- **`src/modules/settlements/`:**
  - `settlements.utils.ts`: Pure integer basis-points commission calculator (`computeCommissionAndNet`) and `STL-YYYYMMDD-XXXXXXXX` reference generator.
  - `settlements.validator.ts`, `settlements.repository.ts`, `settlements.service.ts`, `settlements.controller.ts`, `settlements.routes.ts`: Implemented and documented:
    - `GET/PATCH /api/v1/admin/platform-settings` (0–5000 bps with `AuditLog`)
    - `GET /api/v1/vendors/me/earnings` & `GET /api/v1/admin/earnings` (with aggregated `available`, `processing`, `settled`, and commission totals)
    - `GET /api/v1/vendors/me/settlements` & `GET /api/v1/vendors/me/settlements/:settlementId`
    - `POST /api/v1/admin/settlements` (idempotent vendor payout batch locking `AVAILABLE` earnings under `FOR UPDATE`)
    - `GET /api/v1/admin/settlements` & `GET /api/v1/admin/settlements/:settlementId`
    - `POST /api/v1/admin/settlements/:settlementId/complete` & `/fail` (releases earnings back to `AVAILABLE` on failure)
- **`src/modules/bookings/bookings.service.ts`:** Automatically creates `VendorEarning` inside completion (`BOOKING_COMPLETED`) and 100%-forfeited cancellation (`CANCELLATION_FORFEITURE`) transactions.
- **`src/modules/payments/payments.validator.ts` & `payments.service.ts`:** Added verified `payout.succeeded` and `payout.failed` webhook reconciliation.
- **`src/modules/vendors/vendors.routes.ts`, `src/routes/index.ts`, `src/config/swagger.ts`, `TASKS.md`, `progress.md`:** Wired routes, Swagger `Settlements` tag, and trackers.

### 3. Automated Tests & Verification
- **`tests/settlements.unit.test.ts`:** 3 unit tests (commission & net math, rounding/clamping edge cases, settlement reference format).
- **`tests/phase7_3.integration.test.ts`:** 2 live integration tests against Neon DB & Express app (platform settings authz/validation, completed booking snapshotted earning math, idempotent settlement initiation, failure recovery releasing earnings, verified `payout.succeeded` webhook completion, Swagger spec).
- **`tests/phase6_2.integration.test.ts` & `tests/phase7_2.integration.test.ts`:** Updated teardown to remove `VendorEarning` before `Booking` cleanup.
- **Results:** `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**40 / 40 Passed** across 16 suites).

---

## Phase 8.1 — Reviews & Ratings
- **Branch:** `feat/phase-8.1-reviews` (branched from `feat/phase-7.3-settlements`)

### 1. Database & Migration
- **`prisma/schema.prisma`:** Added `ReviewStatus`, `Review` (`bookingId` unique, `rating` 1..5), `Vendor.averageRating`, and `Vendor.reviewCount`.
- **`prisma/migrations/20261204135010_add_reviews_and_ratings/migration.sql`:** Applied to Neon DB.

### 2. New & Updated Source Files
- **`src/modules/reviews/`:**
  - `reviews.utils.ts`: Pure rating aggregator (`computeRatingSummary`) returning `averageRating` (2 decimals), `reviewCount`, and `1..5` histogram.
  - `reviews.validator.ts`, `reviews.repository.ts`, `reviews.service.ts`, `reviews.controller.ts`, `reviews.routes.ts`: Implemented and documented:
    - `POST /api/v1/bookings/:bookingId/reviews` (consumer-only, `COMPLETED` bookings only, 1 review per booking)
    - `GET /api/v1/reviews/me` & `PATCH /api/v1/reviews/:reviewId`
    - `POST /api/v1/reviews/:reviewId/reply` (`Role.VENDOR` owner official reply)
    - `GET /api/v1/vendors/me/reviews` & `GET /api/v1/vendors/:slug/reviews`
    - `GET /api/v1/admin/reviews` & `POST /api/v1/admin/reviews/:reviewId/moderate` (with `AuditLog` + transactional rating recomputation)
- **`src/modules/discovery/discovery.repository.ts` & `discovery.service.ts`:** Exposed `averageRating` and `reviewCount` in public vendor search cards and profiles.
- **`src/modules/bookings/bookings.routes.ts`, `src/modules/vendors/vendors.routes.ts`, `src/routes/index.ts`, `src/config/swagger.ts`, `TASKS.md`, `progress.md`:** Wired routes, Swagger `Reviews` tag, and trackers.

### 3. Automated Tests & Verification
- **`tests/reviews.unit.test.ts`:** 2 unit tests (rating average/histogram rounding, integer 1..5 & moderation payload validation).
- **`tests/phase8_1.integration.test.ts`:** 1 comprehensive live integration test against Neon DB & Express app (non-completed/wrong-consumer/duplicate blocks, rating average recalculation on create/edit/hide, vendor reply authorization, public profile & review list PII stripping, admin moderation + `AuditLog`, Swagger spec).
- **Results:** `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**43 / 43 Passed** across 18 suites).

---

## Phase 8.2 — Reputation & Ranking
- **Branch:** `feat/phase-8.2-reputation-ranking` (branched from `feat/phase-8.1-reviews`)

### 1. Database & Migration
- **`prisma/schema.prisma`:** Added `ReputationTier` (`NEW`, `BRONZE`, `SILVER`, `GOLD`, `TOP_RATED`), `Vendor.reputationScore` (default `50`), `Vendor.reputationTier`, `Vendor.reputationUpdatedAt`, and `VendorReputationSnapshot`.
- **`prisma/migrations/20261204135737_add_reputation_and_ranking/migration.sql`:** Applied to Neon DB.

### 2. New & Updated Source Files
- **`src/modules/reputation/`:**
  - `reputation.scoring.ts`: Pure deterministic reputation breakdown engine (`computeReputationBreakdown`: confidence-smoothed ratings, completion reliability, enquiry responsiveness, experience, penalty deductions, and `NEW`–`TOP_RATED` tier thresholds).
  - `reputation.validator.ts`, `reputation.repository.ts`, `reputation.service.ts`, `reputation.controller.ts`, `reputation.routes.ts`: Implemented and documented:
    - `GET /api/v1/vendors/me/reputation` (vendor score, breakdown & snapshot history)
    - `GET /api/v1/vendors/:slug/reputation` (public eligible vendor reputation summary)
    - `POST /api/v1/admin/reputation/vendors/:vendorId/recompute` & `POST /api/v1/admin/reputation/recompute-all` (with `AuditLog`)
- **Automatic Hooks:** Wired transactional recomputation in `src/modules/reviews/reviews.service.ts`, `src/modules/bookings/bookings.service.ts`, and `src/modules/enforcement/enforcement.service.ts`.
- **Discovery & Ranking (`src/config/discovery.ts` & `src/modules/discovery/*`):** Updated weights (`0.45` search relevance, `0.20` profile completeness, `0.10` portfolio completeness, `0.25` reputationScore minus active penalties), added `minRating` filter, added `top_rated` / `most_reviewed` sort modes, and exposed `reputationScore`/`reputationTier` on public discovery cards and profiles.
- **`src/modules/vendors/vendors.routes.ts`, `src/routes/index.ts`, `src/config/swagger.ts`, `TASKS.md`, `progress.md`:** Wired routes, Swagger `Reputation` tag, and trackers.

### 3. Automated Tests & Verification
- **`tests/reputation.unit.test.ts`:** 3 unit tests (cold-start neutral 50 baseline & 1-review smoothing, `TOP_RATED` + penalty deduction math, `computeVendorRanking` reputation integration).
- **`tests/phase8_2.integration.test.ts`:** 1 live integration test against Neon DB & Express app (automatic recomputation after completion/review, public & vendor reputation endpoints, `recommended`/`top_rated`/`minRating` ranking, `RANKING_PENALTY` issue/revoke rank inversion & recovery, admin recompute + Swagger spec).
- **Results:** `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**47 / 47 Passed** across 20 suites).

---

## Phase 8.3 — Reports, Disputes & Appeals
- **Branch:** `feat/phase-8.3-disputes-reports-appeals` (branched from `feat/phase-8.2-reputation-ranking`)

### 1. Database & Migration
- **`prisma/schema.prisma`:** Added `ReportTargetType`, `ReportReason`, `ReportStatus`, `DisputeStatus`, `AppealStatus`, `ContentReport`, `Dispute` (`disputeReference` unique), `DisputeEvidence`, and `EnforcementAppeal`.
- **`prisma/migrations/20261204140714_add_reports_disputes_appeals/migration.sql`:** Applied to Neon DB.

### 2. New & Updated Source Files
- **`src/modules/disputes/`:**
  - `disputes.utils.ts`: `DSP-YYYYMMDD-XXXXXXXX` reference generator and disputable/active/terminal status helpers.
  - `disputes.validator.ts`, `disputes.repository.ts`, `disputes.service.ts`, `disputes.controller.ts`, `disputes.routes.ts`: Implemented and documented:
    - Reports: `POST /api/v1/reports`, `GET /api/v1/reports/me`, `GET /api/v1/admin/reports`, `POST /api/v1/admin/reports/:reportId/resolve`
    - Disputes: `POST /api/v1/bookings/:bookingId/disputes`, `GET /api/v1/disputes/me`, `GET /api/v1/disputes/:disputeId`, `POST /api/v1/disputes/:disputeId/evidence`, `GET /api/v1/admin/disputes`, `POST /api/v1/admin/disputes/:disputeId/resolve` (supports consumer-favor `VendorEarning` reversal + reputation refresh + `AuditLog`)
    - Appeals: `POST/GET /api/v1/vendors/me/appeals`, `GET /api/v1/admin/appeals`, `POST /api/v1/admin/appeals/:appealId/review` (auto-revokes penalty & reinstates suspended vendor on approval + `AuditLog`)
- **`src/modules/settlements/settlements.service.ts`:** Freezes payout initiation (`409 Conflict`) for any earning tied to a booking with an active dispute.
- **`src/modules/bookings/bookings.routes.ts`, `src/modules/vendors/vendors.routes.ts`, `src/routes/index.ts`, `src/config/swagger.ts`, `TASKS.md`, `progress.md`:** Wired routes, Swagger `Trust & Safety` tag, and trackers.

### 3. Automated Tests & Verification
- **`tests/disputes.unit.test.ts`:** 2 unit tests (dispute reference format & state helpers, Zod validation for reports & disputes).
- **`tests/phase8_3.integration.test.ts`:** 1 live integration test against Neon DB & Express app (self-report block, duplicate report block, admin resolution, dispute opening & evidence submission, settlement freeze `409`, admin dispute resolution reversing earning, suspended vendor appeal & auto-reinstatement on approval, Swagger spec).
- **Results:** `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**50 / 50 Passed** across 22 suites).

---

## Phase 8.4 — Notifications
- **Branch:** `feat/phase-8.4-notifications` (branched from `feat/phase-8.3-disputes-reports-appeals`)

### 1. Database & Migration
- **`prisma/schema.prisma`:** Added `NotificationCategory`, `Notification`, and `NotificationPreference` (`@@unique([userId, category])`, cascading delete on `User`).
- **`prisma/migrations/20261204141510_add_notifications/migration.sql`:** Applied to Neon DB.

### 2. New & Updated Source Files
- **`src/realtime/socket.ts` & `src/utils/email.ts`:** Auto-joined authenticated sockets to `user:<userId>` rooms, exported `emitToUserRoom`, and widened `sendTransactionalEmail` to support `purpose: 'notification'`.
- **`src/modules/notifications/`:**
  - `notifications.utils.ts`: Default per-category channel preference rules (email off for noisy `MESSAGE` category) and override merger.
  - `notifications.validator.ts`, `notifications.repository.ts`, `notifications.service.ts`, `notifications.controller.ts`, `notifications.routes.ts`: Implemented and documented:
    - `GET /api/v1/notifications`, `GET /api/v1/notifications/unread-count`
    - `POST /api/v1/notifications/:notificationId/read` (ownership-checked) & `POST /api/v1/notifications/read-all`
    - `GET/PUT /api/v1/notifications/preferences`
    - `POST /api/v1/admin/notifications/broadcast` (`Role.ADMIN` with `AuditLog`)
- **Domain Event Hooks:** Wired non-fatal `notifyUserSafely` calls in `src/modules/enquiries/enquiries.service.ts`, `src/modules/bookings/bookings.service.ts`, `src/modules/settlements/settlements.service.ts`, `src/modules/reviews/reviews.service.ts`, and `src/modules/disputes/disputes.service.ts`.
- **`src/routes/index.ts`, `src/config/swagger.ts`, `TASKS.md`, `progress.md`:** Wired routes, Swagger `Notifications` tag, and trackers.

### 3. Automated Tests & Verification
- **`tests/notifications.unit.test.ts`:** 2 unit tests (default preferences/merging, preference & broadcast validation).
- **`tests/phase8_4.integration.test.ts`:** 1 live integration test against Neon DB, Express & Socket.IO (real-time `notification:new` delivery on enquiry creation, unread count & inbox listing, IDOR `403`, single & bulk read, opt-out preference honoring on admin broadcast, Swagger spec).
- **Results:** `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**53 / 53 Passed** across 24 suites).

---

## Phase 8.5 — Dashboard APIs (Consumer, Vendor, Admin)
- **Branch:** `feat/phase-8.5-dashboards` (branched from `feat/phase-8.4-notifications`)

### 1. Database & Migration
- Read/aggregation layer over Phases 1–8.4 models; no database schema migration required.

### 2. New & Updated Source Files
- **`src/modules/dashboards/`:**
  - `dashboards.validator.ts`: `dashboardQuerySchema` (`periodDays`: 1..365, default 30).
  - `dashboards.service.ts`, `dashboards.controller.ts`, `dashboards.routes.ts`: Implemented and documented:
    - `GET /api/v1/dashboards/consumer`: Enquiries/quotations/bookings breakdowns, active awaiting quotations, payment spend/refund totals, saved vendors, reviews, open disputes, unread notifications, and recent bookings.
    - `GET /api/v1/dashboards/vendor`: Vendor profile/reputation summary, enquiry/quotation/booking pipeline, net/commission/available/settled earnings, settlement counts, Trust & Safety alerts, unread notifications, and upcoming bookings.
    - `GET /api/v1/admin/dashboard`: Platform user/vendor counts, funnel metrics, GMV/refund/commission/settlement financials, open reconciliation count, and verification/report/dispute/appeal/moderation queues.
- **`src/routes/index.ts`, `src/config/swagger.ts`, `TASKS.md`, `progress.md`:** Wired routes, Swagger `Dashboards` tag, and trackers.

### 3. Automated Tests & Verification
- **`tests/dashboards.unit.test.ts`:** 1 unit test (periodDays default, string coercion, and range rejection).
- **`tests/phase8_5.integration.test.ts`:** 1 live integration test against Neon DB & Express app (401/403 RBAC checks, end-to-end consumer spend/bookings/saved/review metrics, vendor earnings/commission/unread metrics, admin GMV/funnel metrics, Swagger spec).
- **Results:** `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**55 / 55 Passed** across 26 suites).

---

## Phase 9 — Security Hardening, E2E & Production Readiness
- **Branch:** `feat/phase-9-hardening-e2e` (branched from `feat/phase-8.5-dashboards`)

### 1. Security Hardening & Production Config
- **`src/middlewares/request-id.middleware.ts` & `src/types/express.d.ts`:** Validates safe `X-Request-Id` headers or issues UUID v4 correlation IDs on every request/response and propagates `requestId` into `request-logger.middleware.ts` and `error.middleware.ts`.
- **`src/middlewares/rate-limit.middleware.ts`:** `createSecurityRateLimiter` factory + `apiRateLimiter` and `authRateLimiter` enforcing `429` JSON `ErrorEnvelope` responses with standard `RateLimit` headers.
- **`src/middlewares/error.middleware.ts`:** Exported `mapErrorToHttp` mapping Prisma `P2002`/`P2025` cleanly and suppressing internal stack/message details on `500` errors in production.
- **`src/config/env.ts`, `.env.example`, `src/app.ts`, `src/server.ts`:** Added `ENABLE_API_DOCS` (production Swagger gate), `TRUST_PROXY_HOPS`, required `PAYMENT_WEBHOOK_SECRET` check in production when enabled, disabled `x-powered-by`, configured Helmet `crossOriginResourcePolicy`, and added `unhandledRejection` / `uncaughtException` crash handling.

### 2. Automated Tests & Verification
- **`tests/security.unit.test.ts`:** 3 unit tests (`X-Request-Id` sanitization, Prisma/production error sanitization, HTTP `429` rate limiter enforcement).
- **`tests/phase9.e2e.test.ts`:** Full live marketplace E2E suite against Neon DB, Express & Socket.IO (security headers, malformed JSON `400`, onboard -> service -> discovery -> enquiry -> Socket.IO chat -> quotation -> booking -> advance & balance webhooks -> completion -> review -> settlement + `payout.succeeded` webhook -> vendor dashboard verification).
- **Results:** `npx.cmd prisma validate` (Pass), `npm.cmd run typecheck` (Pass), `npm.cmd run build` (Pass), `npm.cmd test` (**59 / 59 Passed** across 28 suites).
