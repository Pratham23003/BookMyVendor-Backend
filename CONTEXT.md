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
