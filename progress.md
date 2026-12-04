# BookMyVendor Backend — Phase 1 Progress Report

**Date:** 2026-12-03  
**Repository:** `https://github.com/Pratham23003/BookMyVendor-Backend` (branch: `main`)  
**Phase:** Phase 1 — Backend Project Initialization  
**Status:** Phases 1–9 Completed & Verified (Development-Complete Backend; Production Blockers Documented in `docs/ProductionReadiness.md`)

---

## 1. Summary of Work Completed

Phase 1 backend foundation has been implemented and verified in `BookMyVendor-Backend` without modifying any global Git config, PowerShell execution policy, or system-wide settings.

### Completed & Verified Tasks
1. **Environment & Compatibility Check:**
   - Verified Node.js `v26.14.0` and npm `11.21.3` on Windows 11 PowerShell.
   - Selected mutually compatible dependency versions (`prisma@7.10.1`, `express@5.3.0`, `typescript@7.0.2`, `zod@4.6.7`, `tsx@4.23.15`).
2. **TypeScript & Package Configuration:**
   - Configured ESM (`"type": "module"`) in `package.json` with `"main": "dist/server.js"` and `"engines": { "node": ">=22.12.0" }`.
   - Configured strict TypeScript (`tsconfig.json`) using `NodeNext` module resolution, `rootDir: "src"`, `outDir: "dist"`, `strict: true`, and `noUncheckedIndexedAccess: true`.
3. **Express 5 Application & Server Lifecycle:**
   - Separated Express app setup (`src/app.ts`) from HTTP server startup and graceful shutdown (`src/server.ts`).
   - Added `helmet`, configurable `cors`, `express.json({ limit: '1mb' })`, `express.urlencoded({ extended: true })`, and `/api/v1` route versioning (`src/routes/index.ts`).
4. **Environment Validation:**
   - Implemented Zod-validated environment configuration in `src/config/env.ts` (`NODE_ENV`, `PORT`, `DATABASE_URL`, `CORS_ORIGIN`, `LOG_LEVEL`).
   - Created `.env.example` with safe placeholders; `.env` is excluded from Git via `.gitignore`.
5. **Winston Structured Logging:**
   - Configured `src/config/logger.ts` with colorized readable console logs in development and structured JSON logs in production.
   - Added `src/middlewares/request-logger.middleware.ts` logging HTTP method, path, status code, and duration without logging headers, tokens, or secrets.
6. **Standardized Responses & Centralized Error Handling:**
   - Implemented `ApiResponse` helpers (`src/utils/ApiResponse.ts`) and `ApiError` (`src/utils/ApiError.ts`).
   - Implemented `notFoundMiddleware` (`src/middlewares/not-found.middleware.ts`) and `errorMiddleware` (`src/middlewares/error.middleware.ts`) handling `ApiError`, `ZodError`, malformed JSON `SyntaxError`, and unexpected 500 errors (hiding stack traces and internal DB error details in production).
7. **Prisma 7 & PostgreSQL Configuration:**
   - Configured `prisma/schema.prisma` (`prisma-client` generator outputting to `src/generated/prisma`, PostgreSQL provider, no business models yet).
   - Configured `prisma.config.ts` and `src/config/database.ts` using `@prisma/adapter-pg` and `pg`.
   - Included `docker-compose.yml` for isolated local PostgreSQL 16 (`postgres:16-alpine`).
   - Note: In `src/modules/health/health.controller.ts`, `GET /api/v1/health/db` only exposes raw DB error details in `development` mode and returns a generic message in `production`.
8. **Health Endpoints & Swagger/OpenAPI Docs:**
   - Implemented `GET /api/v1/health` (liveness) and `GET /api/v1/health/db` (live PostgreSQL readiness via `SELECT 1`).
   - Configured Swagger/OpenAPI 3.0.3 (`src/config/swagger.ts`) served at `/api-docs` and `/api-docs.json`. Normalized glob paths with forward slashes so OpenAPI JSDoc annotations resolve properly on both Windows and Linux.
9. **Cross-Platform Contributor & Context Documentation:**
   - Updated `README.md` with an **Antigravity quick-start prompt** for less technical contributors, plus step-by-step setup instructions for both **Windows (PowerShell)** and **Linux (bash/zsh)**, including Neon DB, Docker & local PostgreSQL setup, verification commands, troubleshooting, and Git workflow.
   - Updated `ProjectContext.md` to reflect the Phase 1 PostgreSQL + Prisma 7 + Neon DB + TypeScript/Express 5 stack and current repository state.

---

## 2. Installed Dependencies (`package.json`)

### Production Dependencies
- `@prisma/adapter-pg`: `^7.10.1`
- `@prisma/client`: `^7.10.1`
- `cors`: `^2.8.6`
- `dotenv`: `^18.0.10`
- `express`: `^5.3.0`
- `helmet`: `^8.3.0`
- `pg`: `^8.23.1`
- `swagger-jsdoc`: `^6.3.0`
- `swagger-ui-express`: `^5.0.1`
- `winston`: `^3.19.0`
- `zod`: `^4.6.7`

### Dev Dependencies
- `@types/cors`: `^2.8.19`
- `@types/express`: `^5.0.6`
- `@types/node`: `^26.6.11`
- `@types/pg`: `^8.23.1`
- `@types/swagger-jsdoc`: `^6.0.4`
- `@types/swagger-ui-express`: `^4.1.8`
- `prisma`: `^7.10.1`
- `tsx`: `^4.23.15`
- `typescript`: `^7.0.2`

---

## 3. Available npm Scripts

- `dev`: `tsx watch src/server.ts`
- `build`: `tsc`
- `start`: `node dist/server.js`
- `typecheck`: `tsc --noEmit`
- `prisma:generate`: `prisma generate`
- `prisma:validate`: `prisma validate`
- `prisma:migrate`: `prisma migrate dev`
- `prisma:studio`: `prisma studio`

---

## 4. Verification Results

All checks below were executed after the final code edits:
- `npm.cmd run prisma:validate` → **Passed** (`prisma/schema.prisma` is valid)
- `npm.cmd run prisma:generate` → **Passed** (generated Prisma Client 7.10.1 to `src/generated/prisma`)
- `npm.cmd run typecheck` → **Passed** (`tsc --noEmit`, 0 errors)
- `npm.cmd run build` → **Passed** (`tsc` compiled to `dist/`)
- Live server checks (`node dist/server.js`):
  - `GET /api/v1/health` → **200 OK**: `{"success":true,"message":"BookMyVendor API is running","data":{"status":"healthy"}}`
  - `GET /api/v1/health/db` → **200 OK**: `{"success":true,"message":"Database connection is healthy","data":{"status":"ready","database":"connected"}}` (verified against Neon DB)
  - `GET /api/v1/unknown-route` → **404 Not Found**: `{"success":false,"message":"Route not found: GET /api/v1/unknown-route","errors":[]}`
  - `POST /api/v1/health` (malformed JSON) → **400 Bad Request**: `{"success":false,"message":"Invalid JSON payload","errors":[]}`
  - `GET /api-docs.json` → **200 OK**: OpenAPI 3.0.3 JSON including `/health` and `/health/db` paths and response schemas.
- `.gitignore` check: `.env`, `node_modules/`, `dist/`, and `src/generated/prisma/` are ignored. No commits or pushes were made.

---

## 5. Pending / Open Decisions for Phase 2 (For GPT Decision Maker)

1. **Database Hosting Decision (Confirmed & Verified — Neon DB):** Switched to **Neon DB** (serverless PostgreSQL). Updated `prisma.config.ts` to prefer `DIRECT_URL` (for Prisma CLI migrations) with fallback to `DATABASE_URL`, added optional `DIRECT_URL` validation in `src/config/env.ts`, and documented Neon DB setup in `README.md` and `.env.example`. Verified `GET /api/v1/health/db` returns `200 OK` against Neon DB.
2. **Authentication & Authorization (Phase 2 — Completed & Verified):**
   - Integrated **Better Auth** (`1.7.29`) with Prisma 7 PostgreSQL adapter, database-backed sessions, and HTTP-only cookies (`app.all('/api/auth/*splat', toNodeHandler(auth))` mounted before `express.json()`).
   - Applied migration `20261203182149_init_auth_schema` to Neon `neondb` (`User`, `Session`, `Account`, `Verification`, `UserRole`, `Role`, `AccountStatus`).
   - Enforced mandatory email verification (`requireEmailVerification: true`), default `CONSUMER` role assignment on signup, privilege escalation prevention (`status` `input: false`), `SUSPENDED`/`BANNED` blocking, `requireAuth` & `requireRoles` middlewares, `/api/v1/auth/me`, `/api/v1/auth/admin/verify`, and CLI-only `admin:create`.
   - **Verified end-to-end:** registration, unverified login rejection (`403`), email verification (`302`), anti-enumeration duplicate signup (`200` synthetic `token: null`, 1 DB row), invalid credentials (`401`), login + HTTP-only cookie + `/api/v1/auth/me` (`200`), unauthenticated rejection (`401`), `CONSUMER` blocked from admin route (`403`), privilege escalation prevented, `admin:create` + admin route (`200`), password reset flow (`200`), logout + session invalidation (`401`), and suspended user rejection (`403`).
   - **Email Delivery (Nodemailer SMTP Configured):** Added `nodemailer` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_PROVIDER=smtp|dev-file`) in `src/utils/email.ts` and `src/config/env.ts`. Production requires `MAIL_PROVIDER=smtp`; local dev defaults to `dev-file` (`logs/dev-emails.jsonl`) when SMTP credentials are not set.
3. **Phase 3.1 & 3.2 — Vendor Onboarding & Service Management (Completed & Verified):**
   - Updated `ProjectContext.md` with finalized business decisions (no availability/capacity engine, 48h quotation validity, 24h vendor approval, 30m payment window, advance + platform balance, Flexible/Moderate/Strict cancellation, 10% commission, milestone settlements, 1 vendor per user in V1).
   - Added `Vendor`, `Category`, `Service`, `VendorVerificationStatus`, and `VendorOperationalStatus` to `prisma/schema.prisma` (`UUID v7` IDs, `startingPriceMinor` integer minor units, `ON DELETE RESTRICT` on `Service.categoryId`) and applied migration `20261203183332_add_vendor_category_service` to Neon `neondb`.
   - Implemented `db:seed:categories` (idempotent seed for 8 initial categories), `GET /api/v1/categories`, `POST/PATCH /api/v1/admin/categories`, `POST /api/v1/vendors/onboard` (atomic transaction preserving `CONSUMER` + adding `VENDOR`), `GET/PATCH /api/v1/vendors/me`, and `POST/GET/PATCH/DELETE /api/v1/vendors/me/services`.
   - **Verified end-to-end:** health/auth baseline, unauthenticated (`401`) and suspended (`403`) onboarding rejection, consumer-to-vendor onboarding (`201`, `UNVERIFIED`/`isPublished: false`, both roles present), duplicate (`409`) and concurrent (`201, 409, 409`) onboarding protection, protected field rejection (`400`), consumer admin-category rejection (`403`), admin category create/deactivate (`201`/`200`), service CRUD, negative price & inactive category rejection (`400`), IDOR cross-vendor protection (`404`), and soft deactivation (`isActive: false`).
4. **Phase 3.3 — Portfolio & Media Management (Completed & Verified):**
   - Installed `cloudinary@^2.11.0`, `multer@^2.5.0`, `@types/multer@^2.3.0`, and `express-rate-limit@^8.7.5`.
   - Implemented `src/integrations/cloudinary.service.ts` (authenticated server-side uploads, explicit `503` when unconfigured, asset deletion with failure logging) and centralized limits in `src/config/media.ts` (JPEG/PNG/WebP, 5 MB, 10 images/portfolio, 20 portfolios/vendor, 30 uploads/15m).
   - Added `Portfolio` and `PortfolioMedia` (`UUID v7`, `@@unique([portfolioId, displayOrder])`), `Vendor.logoPublicId` & `Vendor.coverImagePublicId`, and DB `CHECK ("startingPriceMinor" > 0)` via migration `20261203184836_add_portfolio_media`.
   - Removed `logoUrl`/`coverImageUrl` from `POST /vendors/onboard` and `PATCH /vendors/me`; added `POST/DELETE /vendors/me/logo`, `POST/DELETE /vendors/me/cover`, `POST/GET/PATCH/DELETE /vendors/me/portfolio`, and `POST/DELETE /vendors/me/portfolio/:portfolioId/media` with magic-byte + dimension validation (`src/utils/image-validator.ts`) and compensating Cloudinary cleanup.
   - **Verified end-to-end (live Neon + live Cloudinary + mocked failure tests):** health & Swagger multipart docs, unauthenticated (`401`), unsupported/spoofed/oversized file rejections (`400`), live Cloudinary logo & cover upload/replace/delete, portfolio CRUD & multi-image upload, IDOR (`404`), 10-image & 20-portfolio concurrent limits, suspended vendor (`403`), and mocked compensating cleanup / Cloudinary failure handling.
5. **Phase 3.4 — Vendor Verification, Trust & Administrative Enforcement (Completed & Verified):**
   - Applied migration `20261203190810_add_verification_enforcement_audit` to Neon `neondb`: added `VendorOperationalStatus.BANNED`, `Vendor.{phoneVerified, phoneVerifiedAt, verifiedAt}`, `VendorPhoneOtp`, `VendorVerification` (with partial unique index `vendor_verification_one_active_per_vendor_idx`), `VerificationDocument`, `VerificationDocumentContent` (`BYTEA`), `VendorPenalty` (`CHECK ("rankingPenalty" >= 0)`), and `AuditLog`.
   - Implemented `src/utils/encryption.ts` (AES-256-GCM, 96-bit random IV, AAD binding, key versioning), `src/utils/document-validator.ts` (JPEG/PNG/PDF up to 2 MB), `src/integrations/document-scanner.service.ts` (synthetic EICAR dev boundary; fail-closed in prod), `src/integrations/verification-storage.service.ts`, `src/modules/verification/`, `src/modules/enforcement/`, and `src/modules/audit/`.
   - **Verified end-to-end:** AES-256-GCM encryption/tamper detection & fail-closed production gate, phone OTP & invalidation on phone change, draft concurrency (`[201, 409, 409]`), EICAR malware/size/type rejection, encrypted DB storage, submission prerequisites, locked evidence on `PENDING_REVIEW`, admin binary download (`Cache-Control: no-store`, exact bytes), approval/publication service gate, ranking penalty, suspension (preserving consumer `/auth/me`), verification revocation & reinstatement, permanent ban, append-only audit logs, storage usage stats, and retention deletion.
   - **Production Blockers (Fail-Closed):** Real SMS provider, internal malware scanner, admin MFA/step-up, and `VERIFICATION_LIVE_COLLECTION_ENABLED=true` are required before collecting real identity documents in production.
6. **Phase 4 — Public Vendor Discovery, Search, Filtering, Ranking & Saved Vendors (Completed & Verified):**
   - Branch: `feat/phase-4-discovery`. Added `SavedVendor` model (`@@unique([userId, vendorId])`) and applied migration `20261204112814_add_saved_vendor` to Neon `neondb`.
   - Implemented `src/config/discovery.ts`, `src/modules/discovery/` (`GET /api/v1/vendors`, `GET /api/v1/vendors/suggestions`, `GET /api/v1/vendors/locations`, `GET /api/v1/vendors/:slug`, `GET /api/v1/vendors/:slug/services`, `GET /api/v1/vendors/:slug/portfolio`, `GET /api/v1/vendors/:slug/portfolio/:portfolioId`), and `src/modules/saved-vendors/` (`POST/GET/DELETE /api/v1/users/me/saved-vendors*`).
   - Enforced strict public eligibility (`VERIFIED`, `ACTIVE`, `isPublished`, active owner, no blocking active penalties, >= 1 active service in active category), single-service category+price filtering, configurable 60/25/15 ranking minus active `RANKING_PENALTY`, and zero private field exposure.
   - Added automated test runner (`npm test` via `tsx --test`) with `tests/discovery.unit.test.ts` (5 unit tests) and `tests/phase4.integration.test.ts` (5 live Neon DB integration tests).
   - **Verified after final edits:** `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (10/10 passing).
7. **Phase 5.1 — Consumer Enquiries (Completed & Verified):**
   - Branch: `feat/phase-5.1-enquiries` (branched from `feat/phase-4-discovery`). Added `EnquiryStatus` (`OPEN`, `IN_DISCUSSION`, `DECLINED`, `CLOSED`, `CANCELLED`) and `Enquiry` model (`onDelete: Restrict` on `User` and `Vendor`) + DB `CHECK` constraints (`"budgetMinor" IS NULL OR "budgetMinor" > 0`, `"eventEndAt" IS NULL OR "eventEndAt" >= "eventStartAt"`) via migration `20261204123253_add_consumer_enquiry`.
   - Implemented `src/modules/enquiries/` (`POST /api/v1/enquiries`, `GET /api/v1/enquiries/me`, `GET /api/v1/enquiries/:enquiryId`, `GET /api/v1/vendors/me/enquiries`, `POST /api/v1/enquiries/:enquiryId/decline`, `POST /api/v1/enquiries/:enquiryId/cancel`, `POST /api/v1/enquiries/:enquiryId/close`).
   - Enforced self-enquiry block, full vendor eligibility + `BOOKING_RESTRICTION` check, active vendor-owned service validation, rate limiting + duplicate active enquiry conflict checks, participant-only access, historical access preservation, and atomic state transitions.
   - **Verified after final edits:** `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (14/14 passing across Phase 4 + Phase 5.1 unit & live Neon DB integration tests).
8. **Phase 5.2 — Conversations & Messaging (Completed & Verified):**
   - Branch: `feat/phase-5.2-messaging` (branched from `feat/phase-5.1-enquiries`). Added `Conversation`, `Message` (`@@unique([conversationId, senderId, clientMessageId])`), and `ConversationReadState` (`@@unique([conversationId, userId])`) via migration `20261204124027_add_conversations_messaging`.
   - Installed `socket.io` (and `socket.io-client` devDependency), attached Socket.IO to `http.Server` in `src/server.ts` with graceful shutdown, and extracted `authenticateNodeHeaders` in `src/middlewares/auth.middleware.ts`.
   - Implemented `src/modules/messaging/` (`GET /api/v1/conversations`, `GET /api/v1/conversations/:conversationId`, `GET /api/v1/conversations/:conversationId/messages`, `POST /api/v1/conversations/:conversationId/messages`, `POST /api/v1/conversations/:conversationId/read`, `GET /api/v1/enquiries/:enquiryId/conversation`) and `src/realtime/socket.ts` (`conversation:join`, `conversation:leave`, `message:send`, `message:new`, `conversation:read`, `typing:start`, `typing:stop`).
   - Enforced Better Auth session + trusted-origin validation on WebSocket handshake, participant authorization, persist-before-broadcast, idempotent `clientMessageId`, reconnect recovery (`afterId`), vendor restriction enforcement while preserving historical reads, and per-user rate limits.
   - **Verified after final edits:** `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (18/18 passing across Phases 4, 5.1, and 5.2 unit + live Neon DB & Socket.IO integration tests).
9. **Phase 6.1 — Customized Quotations (Completed & Verified):**
   - Branch: `feat/phase-6.1-quotations` (branched from `feat/phase-5.2-messaging`). Added `CancellationPolicyType` (`FLEXIBLE`, `MODERATE`, `STRICT`), `QuotationStatus` (`DRAFT`, `SENT`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN`, `SUPERSEDED`), `Quotation`, `QuotationItem`, and `QuotationStatusHistory` with financial `CHECK` constraints and partial unique index `quotation_one_accepted_per_enquiry_idx` via migration `20261204124646_add_quotations`.
   - Implemented `src/modules/quotations/` (`POST /api/v1/enquiries/:enquiryId/quotations`, `GET /api/v1/quotations/me`, `GET /api/v1/quotations/:quotationId`, `PATCH /api/v1/quotations/:quotationId`, `POST /api/v1/quotations/:quotationId/send`, `POST /api/v1/quotations/:quotationId/revise`, `POST /api/v1/quotations/:quotationId/accept`, `POST /api/v1/quotations/:quotationId/reject`, `POST /api/v1/quotations/:quotationId/withdraw`).
   - Enforced backend-calculated totals, immutable sent/superseded revisions, 48h default expiry clamped to `eventStartAt`, automatic expiry checks, vendor eligibility, participant authorization, and `SELECT ... FOR UPDATE` serialization of concurrent accept/withdraw/revise transitions.
   - **Verified after final edits:** `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (23/23 passing across Phases 4, 5.1, 5.2, and 6.1).
10. **Phase 6.2 — Booking Lifecycle (Completed & Verified):**
   - Branch: `feat/phase-6.2-bookings` (branched from `feat/phase-6.1-quotations`). Added `BookingStatus`, `BookingPaymentStatus`, `PlatformSettings`, `Booking` (`quotationId` unique, `bookingReference` unique, immutable `quotationSnapshot`, locked `commissionRateBps`), `BookingStatusHistory`, `IdempotencyKey`, and `Cancellation` with financial `CHECK` constraints via migration `20261204125419_add_booking_lifecycle`.
   - Wired `quotationsService.acceptQuotation` to atomically create the `Booking` (`PENDING_APPROVAL`, 24h approval deadline clamped to `serviceStartAt`).
   - Implemented `src/modules/bookings/` (`GET /api/v1/bookings/me`, `GET /api/v1/vendors/me/bookings`, `GET /api/v1/bookings/:bookingId`, `POST /api/v1/bookings/:bookingId/approve`, `/reject`, `/cancel`, `/mark-delivered`, `/confirm-completion`, `GET /api/v1/bookings/:bookingId/history`), plus `processExpiredBookings` batch expiry and exact Flexible/Moderate/Strict cancellation matrix calculations (`bookings.policies.ts`).
   - Enforced `SELECT ... FOR UPDATE` serialization, overlapping manual approvals without availability locks, and separation of `BookingStatus` from `BookingPaymentStatus`.
   - **Verified after final edits:** `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (27/27 passing across Phases 4, 5.1, 5.2, 6.1, and 6.2).
11. **Phase 7.1 — Payment Infrastructure (Completed & Verified):**
   - Branch: `feat/phase-7.1-payments` (branched from `feat/phase-6.2-bookings`). Added `PaymentTransactionStatus`, `PaymentPurpose`, `Payment`, `PaymentAttempt`, `PaymentWebhookEvent`, and `PaymentReconciliationRecord` with financial `CHECK` constraints and partial unique index `payment_one_succeeded_advance_per_booking_idx` via migration `20261204130151_add_payment_infrastructure`.
   - Added `PAYMENT_PROVIDER` / `PAYMENT_WEBHOOK_SECRET` in `src/config/env.ts` & `.env.example`, `rawBody` capture in `src/app.ts`, `ApiError.serviceUnavailable`, and `src/integrations/payment-provider.service.ts` (`dev-test` HMAC-SHA256 adapter; fail-closed `503` in production).
   - Implemented `src/modules/payments/` (`POST /api/v1/bookings/:bookingId/payments/advance`, `POST /api/v1/bookings/:bookingId/payments/balance`, `GET /api/v1/bookings/:bookingId/payments`, `GET /api/v1/payments/:paymentId`, `POST /api/v1/webhooks/payments/:provider`).
   - Enforced idempotency keys, overpayment bounds, signed webhook verification, event deduplication, atomic booking confirmation on verified advance, and reconciliation routing (`LATE_PAYMENT_AFTER_BOOKING_EXPIRY`) without confirming expired bookings.
   - **Verified after final edits:** `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (31/31 passing across Phases 4–7.1).
12. **Phase 7.2 — Cancellations & Refunds (Completed & Verified):**
   - Branch: `feat/phase-7.2-refunds` (branched from `feat/phase-7.1-payments`). Added `RefundStatus`, `Refund`, and `RefundAttempt` with `CHECK ("amountMinor" > 0)` via migration `20261204131018_add_refunds`.
   - Extended `payment-provider.service.ts` with `createRefund` (`dev-test` only; fail-closed `503` in production) and `paymentsService.processWebhook` with `refund.succeeded` / `refund.failed` reconciliation.
   - Implemented `src/modules/refunds/` (`POST /api/v1/bookings/:bookingId/refunds`, `GET /api/v1/bookings/:bookingId/refunds`, `GET /api/v1/refunds/:refundId`, `POST /api/v1/admin/bookings/:bookingId/cancel`).
   - Enforced multi-payment refund allocation (`refunds.allocation.ts`), duplicate refund prevention, never marking refunds succeeded without verified webhook confirmation, and `AuditLog` recording on admin cancellations.
   - **Verified after final edits:** `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (35/35 passing across Phases 4–7.2).
13. **Phase 7.3 — Commission, Earnings & Settlements (Completed & Verified):**
   - Branch: `feat/phase-7.3-settlements` (branched from `feat/phase-7.2-refunds`). Added `VendorEarningStatus`, `SettlementStatus`, `VendorEarning`, `Settlement`, and `SettlementAttempt` via migration `20261204132230_add_commission_earnings_settlements`.
   - Extended `payment-provider.service.ts` with `createPayout` (`dev-test` only; fail-closed `503` in production) and `paymentsService.processWebhook` with `payout.succeeded` / `payout.failed` reconciliation.
   - Wired `bookingsService.confirmCompletion` (`BOOKING_COMPLETED`) and 100% forfeited cancellations (`CANCELLATION_FORFEITURE`) to atomically record snapshotted `VendorEarning` entries using the booking's locked `commissionRateBps`.
   - Implemented `src/modules/settlements/` (`GET/PATCH /api/v1/admin/platform-settings`, `GET /api/v1/vendors/me/earnings`, `GET /api/v1/vendors/me/settlements*`, `GET /api/v1/admin/earnings`, `POST/GET /api/v1/admin/settlements*`, `POST /api/v1/admin/settlements/:settlementId/complete`, `POST /api/v1/admin/settlements/:settlementId/fail`) with idempotency keys, vendor row locking, `AuditLog` records, and earning release on payout failure.
   - **Verified after final edits:** `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (40/40 passing across Phases 4–7.3).
14. **Phase 8.1 — Reviews & Ratings (Completed & Verified):**
   - Branch: `feat/phase-8.1-reviews` (branched from `feat/phase-7.3-settlements`). Added `ReviewStatus` (`PUBLISHED`, `HIDDEN`, `REMOVED`), `Review` (`bookingId` unique, `rating` 1..5), and `Vendor.{averageRating, reviewCount}` via migration `20261204135010_add_reviews_and_ratings`.
   - Implemented `src/modules/reviews/` (`POST /api/v1/bookings/:bookingId/reviews`, `GET /api/v1/reviews/me`, `PATCH /api/v1/reviews/:reviewId`, `POST /api/v1/reviews/:reviewId/reply`, `GET /api/v1/vendors/me/reviews`, `GET /api/v1/vendors/:slug/reviews`, `GET /api/v1/admin/reviews`, `POST /api/v1/admin/reviews/:reviewId/moderate`).
   - Enforced `COMPLETED`-booking-only eligibility, 1 review per booking, vendor row locking with transactional rating recalculation, public star histogram + PII exclusion, and `AuditLog` tracking on admin moderation.
   - Exposed `averageRating` and `reviewCount` on public discovery vendor listings and profiles (`src/modules/discovery/discovery.repository.ts`, `discovery.service.ts`).
   - **Verified after final edits:** `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (43/43 passing across Phases 4–8.1).
15. **Phase 8.2 — Reputation & Ranking (Completed & Verified):**
   - Branch: `feat/phase-8.2-reputation-ranking` (branched from `feat/phase-8.1-reviews`). Added `ReputationTier` (`NEW`, `BRONZE`, `SILVER`, `GOLD`, `TOP_RATED`), `Vendor.{reputationScore, reputationTier, reputationUpdatedAt}`, and `VendorReputationSnapshot` via migration `20261204135737_add_reputation_and_ranking`.
   - Implemented `src/modules/reputation/` (`reputation.scoring.ts` with 45/30/15/10 weighted confidence-smoothed scoring + penalty deductions + tier qualification, plus `GET /api/v1/vendors/me/reputation`, `GET /api/v1/vendors/:slug/reputation`, `POST /api/v1/admin/reputation/vendors/:vendorId/recompute`, `POST /api/v1/admin/reputation/recompute-all`).
   - Wired automatic transactional reputation recomputation into `reviewsService` (create/edit/moderate), `bookingsService` (completion / vendor cancellation), and `enforcementService` (ranking penalty issue/revoke).
   - Upgraded `src/config/discovery.ts` and `src/modules/discovery/*` (`45/20/10/25` weights integrating `reputationScore`, `minRating` filter, `top_rated` / `most_reviewed` sorts, and public `reputationScore`/`reputationTier` fields).
   - **Verified after final edits:** `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (47/47 passing across Phases 4–8.2).
16. **Phase 8.3 — Reports, Disputes & Appeals (Completed & Verified):**
   - Branch: `feat/phase-8.3-disputes-reports-appeals` (branched from `feat/phase-8.2-reputation-ranking`). Added `ReportTargetType`, `ReportReason`, `ReportStatus`, `DisputeStatus`, `AppealStatus`, `ContentReport`, `Dispute`, `DisputeEvidence`, and `EnforcementAppeal` via migration `20261204140714_add_reports_disputes_appeals`.
   - Implemented `src/modules/disputes/` covering:
     - Content/Abuse Reports (`POST /api/v1/reports`, `GET /api/v1/reports/me`, `GET /api/v1/admin/reports`, `POST /api/v1/admin/reports/:reportId/resolve`) with target existence, self-report prevention, duplicate active report prevention, and `AuditLog`.
     - Booking Disputes (`POST /api/v1/bookings/:bookingId/disputes`, `GET /api/v1/disputes/me`, `GET /api/v1/disputes/:disputeId`, `POST /api/v1/disputes/:disputeId/evidence`, `GET /api/v1/admin/disputes`, `POST /api/v1/admin/disputes/:disputeId/resolve`) with settlement hold (`settlementsService.createAndInitiateSettlement` rejects disputed bookings with `409`), consumer-favor `VendorEarning` reversal, and reputation refresh.
     - Vendor Enforcement Appeals (`POST/GET /api/v1/vendors/me/appeals`, `GET /api/v1/admin/appeals`, `POST /api/v1/admin/appeals/:appealId/review`) with automatic penalty revocation and suspension reinstatement upon admin approval.
   - **Verified after final edits:** `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (50/50 passing across Phases 4–8.3).
17. **Phase 8.4 — Notifications (Completed & Verified):**
   - Branch: `feat/phase-8.4-notifications` (branched from `feat/phase-8.3-disputes-reports-appeals`). Added `NotificationCategory`, `Notification`, and `NotificationPreference` (`@@unique([userId, category])`) via migration `20261204141510_add_notifications`.
   - Updated `src/realtime/socket.ts` to auto-join connected sockets to `user:<userId>` and emit live `notification:new` & `notification:unread_count` events; widened `src/utils/email.ts` (`purpose: 'notification'`).
   - Implemented `src/modules/notifications/` (`GET /api/v1/notifications`, `GET /api/v1/notifications/unread-count`, `POST /api/v1/notifications/:notificationId/read`, `POST /api/v1/notifications/read-all`, `GET/PUT /api/v1/notifications/preferences`, `POST /api/v1/admin/notifications/broadcast`) with per-category channel opt-out enforcement and `AuditLog`.
   - Wired non-fatal notification dispatchers across `enquiriesService`, `bookingsService`, `settlementsService`, `reviewsService`, and `disputesService`.
   - **Verified after final edits:** `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (53/53 passing across Phases 4–8.4 including live Socket.IO notification push tests).
18. **Phase 8.5 — Dashboard APIs (Consumer, Vendor, Admin) (Completed & Verified):**
   - Branch: `feat/phase-8.5-dashboards` (branched from `feat/phase-8.4-notifications`; read/aggregation layer requiring no schema migration).
   - Implemented `src/modules/dashboards/` exposing `GET /api/v1/dashboards/consumer`, `GET /api/v1/dashboards/vendor`, and `GET /api/v1/admin/dashboard` with configurable `periodDays` (1–365), strict RBAC enforcement (`requireAuth`, `Role.VENDOR`, `Role.ADMIN`), parallelized Prisma aggregations covering funnel metrics, booking statuses, spend/earnings/commission GMV financials, reputation/ratings, saved vendors, unread notifications, and Trust & Safety moderation queues.
   - **Verified after final edits:** `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (55/55 passing across Phases 4–8.5).
19. **Phase 9 — Security Hardening, E2E & Production Readiness (Completed & Verified):**
   - Branch: `feat/phase-9-hardening-e2e` (branched from `feat/phase-8.5-dashboards`).
   - Added `src/middlewares/request-id.middleware.ts` (`X-Request-Id` validation/generation + `req.requestId`), `src/middlewares/rate-limit.middleware.ts` (`authRateLimiter` + `apiRateLimiter` using `express-rate-limit`), and updated `src/middlewares/request-logger.middleware.ts` + `src/middlewares/error.middleware.ts` (`mapErrorToHttp` sanitizing Prisma `P2002`/`P2025` and hiding internal `500` details in production).
   - Hardened `src/config/env.ts` & `.env.example` (`ENABLE_API_DOCS` production gate, `TRUST_PROXY_HOPS`, required `PAYMENT_WEBHOOK_SECRET` in production when enabled), `src/app.ts` (`trust proxy`, explicit `x-powered-by` disabled, Helmet `cross-origin` policy, gated Swagger), and `src/server.ts` (`unhandledRejection` / `uncaughtException` safe handlers).
   - Added `tests/security.unit.test.ts` (3 security unit tests) and `tests/phase9.e2e.test.ts` (full end-to-end marketplace journey from vendor onboard -> discovery -> enquiry -> Socket.IO messaging -> quotation -> booking -> advance/balance webhooks -> delivery/completion -> review -> payout settlement webhook -> dashboards).
   - **Verified after final edits:** `prisma validate` (valid), `npm run typecheck` (0 errors), `npm run build` (0 errors), and `npm test` (**59/59 passing across 28 suites** covering Phases 4–9).
20. **All Phases 1–9 Completed:**
   - All planned backend phases are implemented, tested, and merged (`PR #1` through `PR #14`, `main` at `31175ae` with `59/59` tests passing across `28` suites).
   - Gmail SMTP (`160860031@ggi.ac.in`) configured and verified in `.env`; `SakshamHandoff.md` cleaned up from backend repo.
21. **Frontend Repository Split & Initial Integration (Completed & Verified):**
   - Extracted PR #15 `frontend/` into separate repository `BookMyVendor-Frontend` (`Pratham23003/BookMyVendor-Frontend`, `main` at `2e8aaf0`).
   - Added `.env.example` (`VITE_API_BASE_URL=http://localhost:5000`), `src/lib/api-client.ts` (`credentials: "include"`, `ApiClientError`, `/api/v1` envelope unwrapping), `src/lib/auth-api.ts`, `src/hooks/use-auth.ts`, and `src/lib/marketplace-api.ts`.
   - Wired `auth-form.tsx` (login/signup), `shared.tsx` (`SiteHeader` session state & sign-out), `explore.tsx` (`/api/v1/categories` & `/api/v1/vendors`), `vendors.$vendorId.tsx` (`/api/v1/vendors/:slug`), and `vendor.dashboard.tsx` (`/api/v1/vendors/me`, `/api/v1/vendors/onboard`, `PATCH /api/v1/vendors/me`).
   - Updated backend `.env` `CORS_ORIGIN` to `http://localhost:5173,http://localhost:3000`.
   - **Verified:** `BookMyVendor-Frontend` `vitest run` (**1/1 passing**) and `vite build` (client + SSR/Nitro builds succeeded with 0 errors).
22. **Phase 10.1 — Comprehensive Backend Audit, QA & Hardening (`fix/phase-10-backend-audit`):**
   - Conducted full-stack audit across 46 Prisma models, 28 enums, 16 migrations, auth/RBAC, verification encryption, bookings, payments, refunds, settlements, Socket.IO, discovery, reviews/reputation, disputes, notifications, dashboards, and API contracts.
   - **Fixed confirmed defects:**
     - `AUD-01`: Late/post-expiry `payment.succeeded` now increments `booking.paidAmountMinor` & updates `paymentStatus` so subsequent refunds succeed cleanly.
     - `AUD-02`: Moved `paymentWebhookEvent.create` inside `prisma.$transaction` so failed/unmatched webhook deliveries do not poison retries.
     - `AUD-03`: Blocked manual `completeSettlement` / `failSettlement` overrides in `NODE_ENV=production` (must come from verified provider webhooks).
     - `AUD-04`: Added `FOR UPDATE` row lock on `dispute` in `resolveAdminDispute`.
     - `AUD-05`: Added atomic conditional `consumedAt: null` update in `verifyPhoneOtp` to prevent concurrent OTP replay.
     - `AUD-06`: Socket.IO `assertActiveSession()` now calls `socket.disconnect(true)` on `401`/`403` failures.
     - `AUD-07`: Added `take: 500` recipient cap on `targetRole` admin notification broadcasts.
   - Added `docs/audit/*` (8 audit deliverables) and `tests/phase10.audit-regressions.test.ts`.
