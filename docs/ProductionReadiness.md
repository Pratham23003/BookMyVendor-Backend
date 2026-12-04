# BookMyVendor — Production Readiness & Open Owner Decisions

**Status:** Development-complete & Phase 10.1 audited backend (Phases 1–10.1). **Not yet production-ready** until the blockers and unresolved business policies below are addressed.

---

## 1. Fail-Closed Production Blockers (Code-Enforced)

1. **Transactional Email (`MAIL_PROVIDER`):**
   * `NODE_ENV=production` requires `MAIL_PROVIDER=smtp` with valid `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `MAIL_FROM`.
2. **Verification Document Collection (`VERIFICATION_LIVE_COLLECTION_ENABLED`):**
   * `NODE_ENV=production` refuses verification document uploads and decryption (`503`) unless `VERIFICATION_LIVE_COLLECTION_ENABLED=true`, `VERIFICATION_ENCRYPTION_KEY` (256-bit key), `SMS_PROVIDER` (live), and `MALWARE_SCANNER_MODE` (live) are configured.
3. **SMS OTP Provider (`SMS_PROVIDER`):**
   * Currently uses `dev-file` (`logs/dev-sms.jsonl`). Requires an approved Indian SMS provider (e.g., MSG91 / Twilio / AWS SNS with DLT templates) before production.
4. **Malware Screening (`MALWARE_SCANNER_MODE`):**
   * Currently uses `synthetic-dev` (EICAR signature check). Requires a privacy-preserving internal scanner (e.g., ClamAV daemon) before accepting real identity documents.
5. **Administrator MFA & Step-Up Authentication:**
   * `requireRecentAdminAuth` enforces session recency, but Better Auth `twoFactor` MFA enrollment/enforcement for `ADMIN` accounts is not yet enabled.
6. **Payment & Settlement Gateway (`PAYMENT_PROVIDER`):**
   * Currently uses `dev-test` (development/test-only mock adapter with HMAC-SHA256 webhook verification). Production requires an approved Indian marketplace payment gateway (e.g., Razorpay Route / Cashfree / Stripe Connect) and `PAYMENT_WEBHOOK_SECRET`.
7. **Encryption Key Management & Backups:**
   * Store `VERIFICATION_ENCRYPTION_KEY` in a secrets manager/KMS outside the database. Use `VERIFICATION_PREVIOUS_ENCRYPTION_KEYS` when rotating key versions. Note that Neon PITR/backups retain deleted `BYTEA` rows until backup expiration.

---

## 2. Decisions Requiring Owner Approval

* Real payment gateway selection & gateway fee allocation
* Minimum permissible advance payment percentage (when `< 100%`)
* Remaining balance payment deadline before service start
* Exact milestone settlement release deadlines & advance release conditions
* Post-delivery dispute window duration & automatic booking completion deadline
* Production identity document retention period (currently defaults to `30` days)
* Production deployment platform, monitoring/alerting, and tax/GST invoicing treatment

---

## 3. Production Deployment Checklist

* Set `NODE_ENV=production`, `HTTPS` reverse proxy, strict `CORS_ORIGIN`, `TRUSTED_ORIGINS`, and `BETTER_AUTH_URL`.
* Run `npx prisma migrate deploy` (never `migrate dev` or `migrate reset`) against production PostgreSQL.
* Seed initial categories (`npm run db:seed:categories`) and provision initial admin via CLI (`npm run admin:create`).
* Verify `GET /api/v1/health` and `GET /api/v1/health/db` return `200 OK`.
