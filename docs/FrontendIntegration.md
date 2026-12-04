# BookMyVendor — Frontend Integration Guide

**Audience:** Frontend Team (React + TypeScript + Tailwind CSS)  
**API Base URL:** `http://localhost:5000/api/v1` (Auth: `http://localhost:5000/api/auth`)  
**Swagger / OpenAPI:** `http://localhost:5000/api-docs` (`GET /api-docs.json`)

---

## 1. Core Conventions

* **Authentication:** Better Auth HTTP-only cookie sessions. Every `fetch` / Axios request **must** send credentials:
  * `fetch(url, { credentials: 'include' })`
  * Axios: `withCredentials: true`
* **Response Envelopes:**
  * **Success:** `{ "success": true, "message": "...", "data": { ... } }`
  * **Error:** `{ "success": false, "message": "...", "errors": [{ "field": "...", "message": "..." }] }`
* **Monetary Units:** All amounts are stored and returned as **integer minor units** (`*Minor`, e.g., `3500000` = ₹35,000.00 INR). Format on the UI by dividing by `100`.
* **Dates & Timezones:** ISO-8601 UTC strings (`2026-12-15T10:00:00.000Z`).
* **Pagination:** `?page=1&limit=20` → returns `pagination: { page, limit, total, totalPages }`.

---

## 2. Key Endpoint Groups

### Authentication (`/api/auth/*` & `/api/v1/auth/*`)
* `POST /api/auth/sign-up/email` — `{ name, email, password }` (assigns `CONSUMER`; triggers verification email)
* `POST /api/auth/sign-in/email` — `{ email, password }`
* `POST /api/auth/sign-out`
* `GET /api/auth/get-session`
* `GET /api/auth/verify-email?token=...`
* `POST /api/auth/request-password-reset` & `POST /api/auth/reset-password`
* `GET /api/v1/auth/me` — Returns `{ user: { id, name, email, emailVerified, status, roles }, session }`

### Public Discovery & Saved Vendors (`/api/v1/vendors`, `/api/v1/categories`, `/api/v1/users/me/saved-vendors`)
* `GET /api/v1/categories` — Active categories
* `GET /api/v1/vendors?q=&category=&city=&state=&minPriceMinor=&maxPriceMinor=&minRating=&sort=&page=&limit=`
* `GET /api/v1/vendors/suggestions?q=` & `GET /api/v1/vendors/locations`
* `GET /api/v1/vendors/:slug`, `GET /api/v1/vendors/:slug/services`, `GET /api/v1/vendors/:slug/portfolio`, `GET /api/v1/vendors/:slug/reviews`, `GET /api/v1/vendors/:slug/reputation`
* `POST/DELETE /api/v1/users/me/saved-vendors/:vendorId`, `GET /api/v1/users/me/saved-vendors`

### Vendor Workspace (`/api/v1/vendors/*`)
* `POST /api/v1/vendors/onboard` — Consumer-to-vendor onboarding (preserves `CONSUMER`, adds `VENDOR`)
* `GET / PATCH /api/v1/vendors/me`
* `POST / DELETE /api/v1/vendors/me/logo` & `/cover` (`multipart/form-data`, field `file`)
* `POST / GET / PATCH / DELETE /api/v1/vendors/me/services`
* `POST / GET / PATCH / DELETE /api/v1/vendors/me/portfolio` & `POST / DELETE .../portfolio/:portfolioId/media` (`files[]`)
* `POST /api/v1/vendors/me/verification/phone/{request-otp,verify-otp}`
* `POST / GET /api/v1/vendors/me/verification`, `POST / GET / DELETE .../documents`, `POST .../submit`, `POST .../withdraw`
* `POST /api/v1/vendors/me/publish` & `POST /api/v1/vendors/me/unpublish`

### Enquiries, Messaging & Real-Time Socket.IO
* `POST /api/v1/enquiries`, `GET /api/v1/enquiries/me`, `GET /api/v1/vendors/me/enquiries`, `GET /api/v1/enquiries/:enquiryId`, `POST /api/v1/enquiries/:enquiryId/{decline,cancel,close}`
* `GET /api/v1/conversations`, `GET /api/v1/conversations/:conversationId/messages?afterId=`, `POST .../messages`, `POST .../read`
* **Socket.IO (`ws://localhost:5000`, `withCredentials: true`):**
  * **Client → Server:** `conversation:join`, `conversation:leave`, `message:send` (`{ conversationId, body, clientMessageId }`), `conversation:read`, `typing:start`, `typing:stop`
  * **Server → Client:** `message:new`, `typing:start`, `typing:stop`, `notification:new`, `notification:unread_count`

### Quotations, Bookings, Payments & Reviews
* `POST /api/v1/enquiries/:enquiryId/quotations`, `GET /api/v1/quotations/me`, `PATCH /api/v1/quotations/:quotationId`, `POST /api/v1/quotations/:quotationId/{send,revise,accept,reject,withdraw}`
* `GET /api/v1/bookings/me`, `GET /api/v1/vendors/me/bookings`, `GET /api/v1/bookings/:bookingId`, `POST /api/v1/bookings/:bookingId/{approve,reject,cancel,mark-delivered,confirm-completion}`
* `POST /api/v1/bookings/:bookingId/payments/{advance,balance}`, `GET /api/v1/bookings/:bookingId/payments`
* `POST /api/v1/bookings/:bookingId/review`, `PATCH /api/v1/reviews/:reviewId`, `POST /api/v1/reviews/:reviewId/reply`

### Notifications, Trust & Dashboards
* `GET /api/v1/notifications`, `GET /api/v1/notifications/unread-count`, `POST /api/v1/notifications/{:notificationId/read,read-all}`, `GET / PATCH /api/v1/notifications/preferences`
* `POST /api/v1/reports`, `POST / GET /api/v1/disputes`, `POST / GET /api/v1/vendors/me/appeals`
* `GET /api/v1/dashboards/consumer`, `GET /api/v1/dashboards/vendor`, `GET /api/v1/dashboards/admin`
