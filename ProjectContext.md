# BookMyVendor — Master Project Context

Context snapshot: 3 December 2026. This document consolidates the established project vision, architecture, and Phase 1 backend implementation decisions for BookMyVendor. Proposed designs for future phases must not be treated as implemented features.

## 1. Instructions for the project GPT
Act as a technical collaborator for BookMyVendor. Maintain the marketplace scope and established decisions below. Explain architecture and implementation choices clearly, including tradeoffs. Do not silently introduce new business requirements, technologies, or entities. Distinguish established requirements, proposed designs, and implemented functionality. Ask for source code before claiming knowledge of actual implementation. Prefer incremental development and reuse existing engineering patterns where appropriate. Do not assume that microservices, Redis, queues or schedulers are required for every operation. Keep this context updated when the developer explicitly changes decisions.

## 2. Project vision and scope
BookMyVendor is a TypeScript + Node.js/Express + PostgreSQL/Prisma event vendor marketplace connecting consumers with professional event-service providers (with a separate React + TypeScript + Tailwind CSS frontend). It combines Fiverr-style vendor profiles and discovery with Airbnb-inspired registration and booking architecture. Tagline: **Find the right people for your perfect event.** Core journey: Discover → Connect → Finalize → Book.

Consumers currently find vendors through Instagram, Google, personal contacts and local references. BookMyVendor centralizes discovery, comparison, communication, customized quotations, payments and bookings. Vendors gain a platform to showcase their businesses and acquire customers.

Example event types: weddings, engagements, birthdays, corporate events and other celebrations. Example vendor categories: photographers, videographers, caterers, decorators, makeup artists, DJs/music services, florists and event planners.

**Established scope boundary:** This is a vendor marketplace, not an event management system. Consumers do not create a separate event before discovering or contacting vendors. Event details belong to enquiries, quotations and bookings. Do not introduce a standalone Event entity without a new explicit decision.

## 3. Stakeholders
Two primary stakeholders: Consumer and Vendor. Admin is a supporting operational role, not a primary marketplace stakeholder.

Consumer capabilities discussed: register/login; search by category or name; filter by location, price, ratings and availability; view vendor profiles and portfolios; message vendors; explain requirements; receive, accept or reject quotations; pay; track bookings; review completed services. Saved vendors and settings are proposed UI features.

Vendor capabilities discussed: register; create business profile; select categories; add descriptions; upload previous work; define services/packages/prices; set location and availability; receive enquiries; communicate; prepare quotations; manage booking requests and bookings; track earnings and reviews. Admin capabilities proposed: manage accounts, review vendors, handle reports.

## 4. Core business workflow
Consumer registers/logs in → discovers vendors → examines profile, portfolio, prices and ratings → contacts vendor → discusses event type, date, location, duration, requirements and budget → receives customized quotation → accepts quotation → pays → booking confirmed after verified payment → vendor delivers service → booking completed → consumer reviews vendor.

Vendor registers → creates business profile → adds services, pricing, portfolio and availability → publishes profile → receives enquiry → discusses requirements → sends quotation → consumer accepts → booking/payment statuses updated → provides service → completes booking.

Example: consumer needs wedding photography on 15 January in Ludhiana with budget ₹30,000. They search photographers and message a suitable vendor. Another illustrative scenario: consumer compares five vendors, contacts two, and accepts a customized ₹35,000 quotation. These are examples, not actual bookings or fixed prices.

The central value proposition is negotiated, quotation-based booking, not merely fixed-price checkout. Service/package prices may guide discovery; the accepted quotation determines the agreed booking terms.

## 5. Vendor registration and service architecture
Reference: existing Airbnb Hotel Service. Hotel → Property → Rooms → Availability maps conceptually to Vendor → Business profile → Services → Availability.

Registration flow: vendor account → business profile (business name, owner, contact, location) → services (category, description, packages, prices) → portfolio (images and previous work) → availability → published profile. Whether verification is required before publication remains open.

A vendor can have multiple services and portfolio entries. A photographer may offer wedding, pre-wedding, engagement and birthday photography, each with its own description and price. The vendor profile is analogous to a Fiverr freelancer profile.

Proposed models: User (authentication and role), Vendor (business information), Service (vendor offerings), Portfolio (previous work/images), Availability (dates/slots/capacity), Review (ratings and feedback). Relationships and collection boundaries are not finalized.

## 6. Airbnb booking implementation reference
The developer previously discussed an Airbnb implementation using Redis distributed locking with Redlock, pending bookings, UUID idempotency keys, Prisma transactions, SQL row-level locking with FOR UPDATE and booking status transitions.

Phase 1: customer requests room → acquire distributed lock on hotel resource (example `hotel:${hotelId}`) → create PENDING booking → generate UUID idempotency key → return booking ID and key.

Phase 2: client submits idempotency key → begin DB transaction → retrieve/lock idempotency record with FOR UPDATE → check finalized flag → transition PENDING to CONFIRMED → finalize idempotency record.

Purpose: Redis coordinates concurrent requests; lock TTL prevents indefinite locks; idempotency prevents repeated processing; transactions make related database writes atomic; FOR UPDATE serializes competing SQL row updates. This is a two-step application workflow, not distributed two-phase commit. The description is a discussion summary, not independently verified source code.

## 7. Adapted BookMyVendor booking design (proposed)
Accepted quotation → validate availability → acquire Redis lock if useful → create PENDING booking and reserve capacity → process payment → verify payment → update booking transactionally → CONFIRMED → COMPLETED after delivery.

Prevent double booking: two consumers may request the same photographer for overlapping times. A caterer or decoration business may have multiple teams and support simultaneous bookings. Availability and capacity must represent the real constrained resource, not automatically the entire vendor or each service independently.

Previously suggested conceptual Redis key: `vendor:${vendorId}:service:${serviceId}:slot:${dateTime}`. This is not finalized. It is insufficient by itself for overlapping arbitrary intervals or resources shared across services. Choose lock granularity after defining availability/capacity rules. PostgreSQL must enforce the actual booking invariant through unique constraints, transactions, and row-level locking (`SELECT ... FOR UPDATE`) or atomic conditional updates. Redis is optional additional coordination, not the sole correctness guarantee. Do not hold a short-lived distributed lock across customer payment interaction; use durable expiring reservations if implementing holds. These are engineering clarifications, not established business requirements.

Idempotency example: `{ "bookingId": 123, "idempotencyKey": "550e8400-e29b-41d4-a716-446655440000" }`. Retried requests should return the existing operation result rather than create duplicate bookings or payments. Scope keys to operations/users as appropriate; payment gateway idempotency and webhook deduplication may also be necessary.

Proposed booking statuses: PENDING, CONFIRMED, COMPLETED, REJECTED, CANCELLED, EXPIRED. Proposed payment statuses: PENDING, SUCCESSFUL, FAILED. Maintain payment status separately. Exact transitions, expiry, cancellation and refunds are not finalized.

## 8. Proposed data models
These are discussion-level fields, not final Prisma schemas. PostgreSQL identifiers (e.g., UUID or CUID) and foreign-key relations will be finalized in Phase 2.

### Booking
- id
- consumerId
- vendorId
- serviceId
- quotationId
- bookingDate
- startTime
- endTime
- bookingAmount
- paymentStatus
- bookingStatus
- createdAt
- updatedAt

### Quotation
- id
- consumerId
- vendorId
- serviceId
- description
- proposedAmount
- finalAmount
- validity
- status
- createdAt
- updatedAt

### IdempotencyKey
- id
- key (unique, subject to final scoping design)
- bookingId
- finalized
- createdAt
- updatedAt

Other conceptual entities: User, Vendor, Service, Portfolio, Availability, Review, Conversation/Message, Payment, Notification. Enquiry representation is not finalized. Event information can be embedded in relevant enquiry/quotation/booking records. A separate Event model is out of scope. Consider preserving agreed quotation terms in a booking snapshot; this is a recommendation rather than a finalized schema.

## 9. Airbnb Hotel Service architecture reference
Existing implementation discussed: Express server, controllers, services, repositories, Sequelize models, BullMQ queues, Redis, workers, node-cron, Zod validation and Winston logging.

Request path: HTTP request → router + Zod validation → controller → service → repository → Sequelize model/database.

Room-generation workflow: API request → controller → queue producer → Redis-backed BullMQ job → worker → room-generation service → check existing records → create missing records in batches. Scheduler periodically checks whether next-day availability needs generation and enqueues jobs instead of doing heavy database work directly.

Mapping: hotel registration → vendor registration; hotel profile → vendor profile; room categories → service categories; room creation → service creation; room availability → vendor availability; room pricing → service pricing; hotel images → portfolio; hotel booking → vendor booking.

Reuse layered architecture, validation, logging, transactions, idempotency and asynchronous jobs where justified. Do not blindly copy room generation. Vendor registration and normal service creation can be synchronous APIs. Potential background jobs: availability maintenance (if needed), bulk portfolio processing, notifications, reservation expiry. The latter are candidate use cases, not implemented features.

## 10. Application architecture and stack
Established backend stack (Phase 1): Node.js (`>= 22.12.0`), TypeScript (ES Modules, strict mode), Express 5, PostgreSQL (hosted on Neon DB for shared/cloud dev, with Docker PostgreSQL option for local), Prisma 7 (`@prisma/adapter-pg`), Zod validation, Winston logging, Helmet, CORS, Swagger/OpenAPI (`/api-docs`), and `tsx`.
Established frontend direction: React + TypeScript + Tailwind CSS (maintained in a separate repository by Aarti).
Future/unimplemented technologies (do not add prematurely): authentication (JWT vs. Better Auth — pending Phase 2 decision), Redis (optional locks/cache/queues), BullMQ (background jobs), Socket.IO (real-time messaging/notifications), cloud media storage, payment gateway, email service.

Frontend (consumer/vendor/admin interfaces) communicates via HTTP APIs (and optionally WebSocket in future phases) with the Node/Express modular-monolith backend. Backend handles authentication, authorization, business logic, and persistence in PostgreSQL via Prisma. Specific payment gateway, storage provider, and deployment topology are not finalized. Logical modularity does not imply separate deployed microservices.

## 11. Main logical modules
| Module | Responsibility |
|---|---|
| Authentication | Registration, login, role-based access |
| Vendor Management | Business profile management |
| Service Management | Services, packages, pricing |
| Portfolio | Previous work/media |
| Vendor Discovery | Search and filtering |
| Availability | Dates, slots, capacity |
| Messaging | Consumer-vendor communication |
| Quotation | Customized offers and acceptance/rejection |
| Booking | Reservation lifecycle and concurrency protection |
| Payment | Payment processing and verification |
| Reviews | Feedback after service completion |
| Notifications | Message, quotation and booking updates |
| Admin | Supporting account/platform oversight |

Discovery reads vendor/service information; profile displays portfolio; messaging supports negotiation; quotation records agreed terms; booking reserves availability; payment confirms payment outcome; notifications inform parties; reviews follow completion.

## 12. UI/UX direction
Initial exploration: purple gradients, glassmorphism, floating cards and search bar. Rejected as too crowded. Selected direction: warm, minimal, premium, human-centered editorial design.

Reference: AI Team Chat – Landing Page Design by Kris Anfalova, Dribbble: https://dribbble.com/shots/27932800-Landing-Page-Design-AI-Team-Chat

Palette:
- Warm ivory `#FBFAF5` — background.
- Terracotta `#A84B37` — primary actions.
- Deep brown `#542814` — typography/contrast.
- Soft peach `#D88F6B` — accent.

Design rules: elegant serif headings, clean sans-serif body text, generous whitespace, realistic human photography, subtle shadows, rounded corners, restrained floating UI cards for quotations/bookings/messages, no excessive gradients or unnecessary homepage sections.

Homepage: minimal navbar; headline “Find the right people for your perfect event.”; supporting description; primary CTA “Explore Vendors”; secondary CTA “Become a Vendor”; human-centered event professional imagery; simple vendor search. Hero image concept: cinematic event crowd with highlighted man and woman discussing event arrangements. Original generated image assets are not embedded in this text export.

### Pages discussed
Public: Homepage, Explore Vendors, Vendor Profile, Login, Consumer Registration, Vendor Registration.
Consumer: Dashboard, My Bookings, Messages, Saved Vendors, Reviews, Settings.
Vendor: Dashboard, My Business Profile, My Services, Portfolio, Booking Requests, Quotations, Messages, Earnings, Settings.
Admin UI is supporting and not fully specified.

## 13. Development workflow and current known state
- **Backend repository:** `https://github.com/Pratham23003/BookMyVendor-Backend` (branch: `main`), led by Pratham Deora.
- **Frontend:** Maintained separately by Aarti (scaffolding started in Lovable).
- **Workflow:** Antigravity IDE + GitHub for version control.
- **Current Phase 1 state (verified):** Backend project initialized with TypeScript (ESM), Express 5, Zod env validation, Winston logging, centralized error handling, Prisma 7 + `@prisma/adapter-pg` connected to Neon DB (`GET /api/v1/health` and `GET /api/v1/health/db` verified `200 OK`), and Swagger/OpenAPI docs at `/api-docs`. See `progress.md` for full verification details.

## 14. Proposed development roadmap
1. Phase 1 — Backend initialization (Done): TypeScript, Express 5, Prisma 7 + Neon DB, logging, error handling, health checks, Swagger docs.
2. Phase 2 — Schema & authentication: Finalize JWT vs. Better Auth, core Prisma models, consumer/vendor registration, role authorization.
3. Vendor management: profiles, categories, services, portfolio, pricing, availability.
4. Discovery: listings, search/filter, profiles, galleries.
5. Communication: messaging, Socket.IO, notifications.
6. Quotations: enquiries, create offers, accept/reject.
7. Booking: availability validation, reservation creation, concurrency, idempotency, lifecycle.
8. Payments: gateway integration, verification, confirmation, payment records.
9. Finalization: reviews, admin, testing, deployment.

Items 2–9 represent proposed sequencing, not completed work.

## 15. Decision register
Established: event vendor marketplace; consumer and vendor primary roles; admin supporting; no standalone event creation; Airbnb-inspired vendor registration; Fiverr-style profiles/portfolio; customized quotation-based bookings; platform payments; TypeScript + Express 5 + PostgreSQL (Neon DB) + Prisma 7 backend; modular monolith layered architecture; React + TypeScript + Tailwind CSS frontend (separate repo); warm editorial UI direction; Antigravity + GitHub workflow.

Proposed engineering choices: PostgreSQL transactions, `FOR UPDATE` row locking, and idempotency keys for booking protection; Redis/BullMQ/Socket.IO in later phases only where justified; model fields and statuses above; development roadmap. Exact Phase 2+ implementation remains subject to design and code review.

Open business decisions explicitly discussed:
1. Availability: daily, individual time slots or service-specific capacity? How are shared teams and overlapping bookings handled?
2. Quotation validity: how long is an offer valid?
3. Payment model: full payment or advance/deposit?
4. Cancellation: what happens when consumer or vendor cancels?
5. Vendor verification: required before publication?
6. Payment distribution: commission and vendor payouts?

Additional technical questions to resolve during implementation (not previously finalized): payment gateway, refund and expiry handling, database indexes and reservation invariants, messaging persistence, media storage, authentication details, API contracts, deployment architecture, whether to start with a modular monolith or independently deployed services.

## 16. Guiding principles
Keep the initial system manageable while preserving correctness. Separate logical responsibilities. Adapt Airbnb patterns to event-service capacity rather than treating every vendor as a hotel room. Keep the database authoritative. Verify payment server-side before confirmation. Preserve idempotency and authorization. Do not add unnecessary event management features or infrastructure. Ask the developer to resolve open business rules before finalizing affected schemas and APIs.

## 17. Context limitations
This export captures the full substantive project overview visible in this chat, including the prior assistant's account of earlier discussions. It does not include unrelated personal memory, hidden instructions, actual Airbnb source files, Lovable assets, or unverified historical messages. Any implementation clarifications added here are explicitly proposals. The GPT should request actual code and updated decisions when necessary.
