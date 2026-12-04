import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  BookingStatus,
  CancellationPolicyType,
  PaymentPurpose,
  PaymentTransactionStatus,
  Role,
  VendorOperationalStatus,
  VendorVerificationStatus,
} from '../src/generated/prisma/enums.js';

const runId = `p85_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdEnquiryIds: string[] = [];

let vendorId = '';
let serviceId = '';
let consumerUserId = '';
let consumerCookie = '';
let vendorCookie = '';
let adminCookie = '';

async function signupAndLogin(
  label: string,
  extraRoles: Role[] = []
): Promise<{ userId: string; cookie: string }> {
  const email = `${runId}_${label}@example.test`;
  const password = 'TestPassword!12345';

  const signupRes = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'http://localhost:5000',
    },
    body: JSON.stringify({ name: `Test ${label}`, email, password }),
  });
  assert.equal(signupRes.status, 200);
  const signupData = (await signupRes.json()) as { user: { id: string } };
  const userId = signupData.user.id;
  createdUserIds.push(userId);

  await prisma.user.update({
    where: { id: userId },
    data: { emailVerified: true },
  });

  for (const role of extraRoles) {
    await prisma.userRole.upsert({
      where: { userId_role: { userId, role } },
      create: { userId, role },
      update: {},
    });
  }

  const loginRes = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'http://localhost:5000',
    },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(loginRes.status, 200);

  const rawSetCookie = loginRes.headers.get('set-cookie') ?? '';
  const sessionCookie = rawSetCookie
    .split(',')
    .map((c) => c.split(';')[0].trim())
    .find((c) => c.startsWith('better-auth.session_token='));
  assert.ok(sessionCookie);

  return { userId, cookie: sessionCookie };
}

describe('Phase 8.5 — Dashboard APIs Integration Tests', () => {
  before(async () => {
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind ephemeral port');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const consumer = await signupAndLogin('consumer');
    const vendorOwner = await signupAndLogin('vendor', [Role.VENDOR]);
    const admin = await signupAndLogin('admin', [Role.ADMIN]);

    consumerUserId = consumer.userId;
    consumerCookie = consumer.cookie;
    vendorCookie = vendorOwner.cookie;
    adminCookie = admin.cookie;

    const category = await prisma.category.create({
      data: {
        name: `Lighting ${runId}`,
        slug: `lighting-${runId}`,
        isActive: true,
      },
    });
    createdCategoryIds.push(category.id);

    const vendor = await prisma.vendor.create({
      data: {
        ownerId: vendorOwner.userId,
        businessName: `Lumiere ${runId}`,
        slug: `lumiere-${runId}`,
        description: 'Architectural wedding & stage lighting design.',
        contactEmail: `lumiere_${runId}@example.test`,
        phoneNumber: '+919999901201',
        addressLine: '303 Spark Avenue',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: category.id,
              name: 'Ambient Venue Lighting',
              description: 'Full DMX indoor and garden lighting',
              startingPriceMinor: 250_000,
              isActive: true,
            },
          ],
        },
      },
      include: { services: true },
    });
    vendorId = vendor.id;
    serviceId = vendor.services[0]!.id;
  });

  after(async () => {
    try {
      if (createdEnquiryIds.length > 0) {
        await prisma.review.deleteMany({
          where: { booking: { enquiryId: { in: createdEnquiryIds } } },
        });
        await prisma.vendorEarning.deleteMany({
          where: { booking: { enquiryId: { in: createdEnquiryIds } } },
        });
        await prisma.payment.deleteMany({
          where: { booking: { enquiryId: { in: createdEnquiryIds } } },
        });
        await prisma.bookingStatusHistory.deleteMany({
          where: { booking: { enquiryId: { in: createdEnquiryIds } } },
        });
        await prisma.cancellation.deleteMany({
          where: { booking: { enquiryId: { in: createdEnquiryIds } } },
        });
        await prisma.booking.deleteMany({
          where: { enquiryId: { in: createdEnquiryIds } },
        });
        await prisma.quotation.deleteMany({
          where: { enquiryId: { in: createdEnquiryIds } },
        });
        await prisma.conversation.deleteMany({
          where: { enquiryId: { in: createdEnquiryIds } },
        });
        await prisma.enquiry.deleteMany({
          where: { id: { in: createdEnquiryIds } },
        });
      }

      if (createdUserIds.length > 0) {
        await prisma.savedVendor.deleteMany({
          where: { userId: { in: createdUserIds } },
        });
        await prisma.user.deleteMany({
          where: { id: { in: createdUserIds } },
        });
      }

      if (createdCategoryIds.length > 0) {
        await prisma.category.deleteMany({
          where: { id: { in: createdCategoryIds } },
        });
      }
    } finally {
      if (server) {
        server.closeAllConnections?.();
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }
  });

  it('enforces RBAC on dashboards and aggregates consumer, vendor, and admin metrics accurately', async () => {
    // 1. RBAC checks
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/dashboards/consumer`)).status,
      401
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/dashboards/vendor`, {
          headers: { Cookie: consumerCookie },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/admin/dashboard`, {
          headers: { Cookie: vendorCookie },
        })
      ).status,
      403
    );

    // 2. Seed real lifecycle state
    const saveRes = await fetch(
      `${baseUrl}/api/v1/users/me/saved-vendors/${vendorId}`,
      {
        method: 'POST',
        headers: { Cookie: consumerCookie },
      }
    );
    assert.equal(saveRes.status, 201);

    const enqRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
      body: JSON.stringify({
        vendorId,
        serviceId,
        eventType: 'Engagement',
        eventStartAt: new Date(
          Date.now() + 10 * 24 * 60 * 60 * 1000
        ).toISOString(),
        eventLocation: 'Glass House',
        eventCity: 'Bengaluru',
        eventState: 'Karnataka',
        budgetMinor: 300_000,
        requirements: 'Warm ambient architectural lighting.',
      }),
    });
    assert.equal(enqRes.status, 201);
    const enquiryId = ((await enqRes.json()) as { data: { id: string } }).data
      .id;
    createdEnquiryIds.push(enquiryId);

    const qRes = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiryId}/quotations`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
        body: JSON.stringify({
          title: 'Ambient Lighting Package',
          serviceRequirements: 'DMX lighting setup.',
          requiredAdvanceMinor: 50_000,
          cancellationPolicy: CancellationPolicyType.FLEXIBLE,
          items: [
            { title: 'DMX Lights', quantity: 1, unitPriceMinor: 250_000 },
          ],
        }),
      }
    );
    assert.equal(qRes.status, 201);
    const quotationId = ((await qRes.json()) as { data: { id: string } }).data.id;

    await fetch(`${baseUrl}/api/v1/quotations/${quotationId}/send`, {
      method: 'POST',
      headers: { Cookie: vendorCookie },
    });

    const acceptRes = await fetch(
      `${baseUrl}/api/v1/quotations/${quotationId}/accept`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    const bookingId = (
      (await acceptRes.json()) as { data: { booking: { id: string } } }
    ).data.booking.id;

    await prisma.booking.update({
      where: { id: bookingId },
      data: {
        status: BookingStatus.IN_PROGRESS,
        deliveredAt: new Date(),
        paidAmountMinor: 250_000,
        remainingBalanceMinor: 0,
      },
    });
    await prisma.payment.create({
      data: {
        bookingId,
        consumerId: consumerUserId,
        vendorId,
        purpose: PaymentPurpose.ADVANCE,
        provider: 'dev-test',
        idempotencyKey: `dash-pay-${runId}`,
        amountMinor: 250_000,
        status: PaymentTransactionStatus.SUCCEEDED,
        succeededAt: new Date(),
      },
    });

    const completeRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/confirm-completion`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(completeRes.status, 200);

    const revRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/reviews`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
        body: JSON.stringify({
          rating: 5,
          comment: 'Sublime lighting ambiance for our event.',
        }),
      }
    );
    assert.equal(revRes.status, 201);

    // 3. Query Consumer Dashboard
    const cDashRes = await fetch(
      `${baseUrl}/api/v1/dashboards/consumer?periodDays=30`,
      { headers: { Cookie: consumerCookie } }
    );
    assert.equal(cDashRes.status, 200);
    const cDash = (
      (await cDashRes.json()) as {
        data: {
          enquiries: { total: number };
          bookings: { COMPLETED: number; periodBookingsCount: number };
          payments: { totalPaidMinor: number; netSpentMinor: number };
          savedVendorsCount: number;
          reviewsSubmittedCount: number;
          recentBookings: Array<{ id: string }>;
        };
      }
    ).data;
    assert.equal(cDash.enquiries.total, 1);
    assert.equal(cDash.bookings.COMPLETED, 1);
    assert.equal(cDash.bookings.periodBookingsCount, 1);
    assert.equal(cDash.payments.totalPaidMinor, 250_000);
    assert.equal(cDash.payments.netSpentMinor, 250_000);
    assert.equal(cDash.savedVendorsCount, 1);
    assert.equal(cDash.reviewsSubmittedCount, 1);
    assert.equal(cDash.recentBookings.length, 1);

    // 4. Query Vendor Dashboard
    const vDashRes = await fetch(
      `${baseUrl}/api/v1/dashboards/vendor?periodDays=30`,
      { headers: { Cookie: vendorCookie } }
    );
    assert.equal(vDashRes.status, 200);
    const vDash = (
      (await vDashRes.json()) as {
        data: {
          profile: {
            id: string;
            averageRating: number;
            reviewCount: number;
            activeServicesCount: number;
          };
          bookings: { COMPLETED: number; periodCompletedBookingsCount: number };
          earnings: {
            availableNetMinor: number;
            totalCommissionMinor: number;
            periodNetEarnedMinor: number;
          };
          unreadNotificationsCount: number;
        };
      }
    ).data;
    assert.equal(vDash.profile.id, vendorId);
    assert.equal(vDash.profile.averageRating, 5);
    assert.equal(vDash.profile.reviewCount, 1);
    assert.equal(vDash.profile.activeServicesCount, 1);
    assert.equal(vDash.bookings.COMPLETED, 1);
    assert.equal(vDash.bookings.periodCompletedBookingsCount, 1);
    assert.equal(vDash.earnings.availableNetMinor, 225_000);
    assert.equal(vDash.earnings.totalCommissionMinor, 25_000);
    assert.equal(vDash.earnings.periodNetEarnedMinor, 225_000);
    assert.ok(vDash.unreadNotificationsCount >= 1);

    // 5. Query Admin Dashboard
    const aDashRes = await fetch(
      `${baseUrl}/api/v1/admin/dashboard?periodDays=30`,
      { headers: { Cookie: adminCookie } }
    );
    assert.equal(aDashRes.status, 200);
    const aDash = (
      (await aDashRes.json()) as {
        data: {
          users: { total: number; periodNewUsers: number };
          vendors: { totalVendors: number; verifiedVendors: number };
          marketplaceFunnel: { totalEnquiries: number; totalQuotations: number };
          financials: {
            gmvPaidMinor: number;
            platformCommissionEarnedMinor: number;
            availableToSettleMinor: number;
          };
        };
      }
    ).data;
    assert.ok(aDash.users.total >= 3);
    assert.ok(aDash.users.periodNewUsers >= 3);
    assert.ok(aDash.vendors.verifiedVendors >= 1);
    assert.ok(aDash.marketplaceFunnel.totalEnquiries >= 1);
    assert.ok(aDash.financials.gmvPaidMinor >= 250_000);
    assert.ok(aDash.financials.platformCommissionEarnedMinor >= 25_000);
    assert.ok(aDash.financials.availableToSettleMinor >= 225_000);

    const swaggerRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(swaggerRes.status, 200);
    const swagger = (await swaggerRes.json()) as {
      paths: Record<string, unknown>;
    };
    assert.ok(swagger.paths['/dashboards/consumer']);
    assert.ok(swagger.paths['/dashboards/vendor']);
    assert.ok(swagger.paths['/admin/dashboard']);
  });
});
