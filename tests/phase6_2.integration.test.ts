import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  BookingPaymentStatus,
  BookingStatus,
  CancellationPolicyType,
  Role,
  VendorOperationalStatus,
  VendorVerificationStatus,
} from '../src/generated/prisma/enums.js';
import { bookingsService } from '../src/modules/bookings/bookings.service.js';

const runId = `p62_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdEnquiryIds: string[] = [];

let vendorId = '';
let serviceId = '';

let consumerCookie = '';
let otherConsumerCookie = '';
let vendorCookie = '';
let otherVendorCookie = '';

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
  assert.ok(signupRes.status === 200 || signupRes.status === 201);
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
      update: {},
      create: { userId, role },
    });
  }

  const signinRes = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'http://localhost:5000',
    },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(signinRes.status, 200);
  const rawCookie = signinRes.headers.get('set-cookie');
  assert.ok(rawCookie);
  const cookie = rawCookie.split(';')[0] ?? '';

  return { userId, cookie };
}

async function createAndAcceptQuotation(
  eventStartAt: Date,
  activeConsumerCookie: string = consumerCookie
): Promise<{
  enquiryId: string;
  quotationId: string;
  bookingId: string;
}> {
  const enqRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: activeConsumerCookie,
    },
    body: JSON.stringify({
      vendorId,
      serviceId,
      eventType: 'Wedding',
      eventStartAt: eventStartAt.toISOString(),
      eventLocation: 'Grand Lawn',
      eventCity: 'Ludhiana',
      eventState: 'Punjab',
      requirements: 'Full-day wedding photography coverage.',
      budgetMinor: 4000000,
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
      headers: {
        'Content-Type': 'application/json',
        Cookie: vendorCookie,
      },
      body: JSON.stringify({
        title: 'Wedding Photo Package',
        serviceRequirements: 'Full day coverage with edited gallery.',
        items: [{ title: 'Photography', quantity: 1, unitPriceMinor: 3000000 }],
        requiredAdvanceMinor: 1000000,
        cancellationPolicy: CancellationPolicyType.MODERATE,
      }),
    }
  );
  assert.equal(qRes.status, 201);
  const quotationId = ((await qRes.json()) as { data: { id: string } }).data.id;

  const sendRes = await fetch(
    `${baseUrl}/api/v1/quotations/${quotationId}/send`,
    { method: 'POST', headers: { Cookie: vendorCookie } }
  );
  assert.equal(sendRes.status, 200);

  const acceptRes = await fetch(
    `${baseUrl}/api/v1/quotations/${quotationId}/accept`,
    { method: 'POST', headers: { Cookie: activeConsumerCookie } }
  );
  assert.equal(acceptRes.status, 200);
  const acceptBody = (await acceptRes.json()) as {
    data: { booking: { id: string } };
  };
  return {
    enquiryId,
    quotationId,
    bookingId: acceptBody.data.booking.id,
  };
}

describe('Phase 6.2 — Booking Lifecycle Integration Tests', () => {
  before(async () => {
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind ephemeral port');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const category = await prisma.category.create({
      data: {
        name: `Booking Category ${runId}`,
        slug: `${runId}-book-cat`,
        isActive: true,
      },
    });
    createdCategoryIds.push(category.id);

    const consumerAuth = await signupAndLogin('consumer');
    consumerCookie = consumerAuth.cookie;

    const otherConsumerAuth = await signupAndLogin('other_consumer');
    otherConsumerCookie = otherConsumerAuth.cookie;

    const vendorAuth = await signupAndLogin('vendor', [Role.VENDOR]);
    vendorCookie = vendorAuth.cookie;

    const otherVendorAuth = await signupAndLogin('other_vendor', [Role.VENDOR]);
    otherVendorCookie = otherVendorAuth.cookie;

    const vendor = await prisma.vendor.create({
      data: {
        ownerId: vendorAuth.userId,
        businessName: `Booking Studio ${runId}`,
        slug: `${runId}-book-studio`,
        description: 'Vendor for booking lifecycle tests',
        contactEmail: `${runId}-v@example.test`,
        phoneNumber: '+919999900401',
        addressLine: '200 Civil Lines',
        city: 'Ludhiana',
        state: 'Punjab',
        postalCode: '141001',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: category.id,
              name: 'Wedding Photo',
              description: 'Full day wedding shoot',
              startingPriceMinor: 3000000,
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
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    }
    if (createdEnquiryIds.length > 0) {
      await prisma.bookingStatusHistory.deleteMany({
        where: { booking: { enquiryId: { in: createdEnquiryIds } } },
      });
      await prisma.vendorEarning.deleteMany({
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
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    if (createdCategoryIds.length > 0) {
      await prisma.category.deleteMany({
        where: { id: { in: createdCategoryIds } },
      });
    }
  });

  it('creates booking atomically on accept, enforces approval/delivery/completion rules, and permits overlapping manual approvals', async () => {
    const sharedEventDate = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
    const { bookingId } = await createAndAcceptQuotation(sharedEventDate);

    // Consumer & unrelated vendor cannot approve -> 403
    const consumerApprove = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/approve`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(consumerApprove.status, 403);

    const otherApprove = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/approve`,
      { method: 'POST', headers: { Cookie: otherVendorCookie } }
    );
    assert.equal(otherApprove.status, 403);

    // Cannot mark delivered before approval/payment -> 409
    const earlyDeliver = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/mark-delivered`,
      { method: 'POST', headers: { Cookie: vendorCookie } }
    );
    assert.equal(earlyDeliver.status, 409);

    // Vendor approves within 24h -> AWAITING_PAYMENT + 30m paymentDeadlineAt
    const approveRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/approve`,
      { method: 'POST', headers: { Cookie: vendorCookie } }
    );
    assert.equal(approveRes.status, 200);
    const approved = (
      (await approveRes.json()) as {
        data: { status: string; paymentDeadlineAt: string; commissionRateBps: number };
      }
    ).data;
    assert.equal(approved.status, 'AWAITING_PAYMENT');
    assert.ok(approved.paymentDeadlineAt);
    assert.equal(approved.commissionRateBps, 1000);

    // Overlapping date booking from another consumer can also be manually approved (no availability lock!)
    const { bookingId: overlappingBookingId } = await createAndAcceptQuotation(
      sharedEventDate,
      otherConsumerCookie
    );
    const approveOverlap = await fetch(
      `${baseUrl}/api/v1/bookings/${overlappingBookingId}/approve`,
      { method: 'POST', headers: { Cookie: vendorCookie } }
    );
    assert.equal(approveOverlap.status, 200);

    // Simulate trusted verified advance payment -> CONFIRMED
    await prisma.booking.update({
      where: { id: bookingId },
      data: {
        status: BookingStatus.CONFIRMED,
        paymentStatus: BookingPaymentStatus.PARTIALLY_PAID,
        paidAmountMinor: 1000000,
        confirmedAt: new Date(),
      },
    });

    // Consumer cannot confirm completion before vendor marks delivered -> 409
    const earlyComplete = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/confirm-completion`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(earlyComplete.status, 409);

    // Vendor marks delivered -> IN_PROGRESS, then consumer confirms completion -> COMPLETED
    const deliverRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/mark-delivered`,
      { method: 'POST', headers: { Cookie: vendorCookie } }
    );
    assert.equal(deliverRes.status, 200);
    assert.equal(
      ((await deliverRes.json()) as { data: { status: string } }).data.status,
      'IN_PROGRESS'
    );

    const completeRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/confirm-completion`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(completeRes.status, 200);
    assert.equal(
      ((await completeRes.json()) as { data: { status: string } }).data.status,
      'COMPLETED'
    );

    // Completed booking cannot be cancelled -> 409
    const cancelCompleted = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/cancel`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(cancelCompleted.status, 409);

    // History & listings work
    const historyRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/history`,
      { headers: { Cookie: consumerCookie } }
    );
    assert.equal(historyRes.status, 200);
    const history = (
      (await historyRes.json()) as { data: Array<{ toStatus: string }> }
    ).data;
    assert.ok(history.some((h) => h.toStatus === 'COMPLETED'));

    const myBookings = await fetch(`${baseUrl}/api/v1/bookings/me`, {
      headers: { Cookie: consumerCookie },
    });
    assert.equal(myBookings.status, 200);

    const vendorBookings = await fetch(`${baseUrl}/api/v1/vendors/me/bookings`, {
      headers: { Cookie: vendorCookie },
    });
    assert.equal(vendorBookings.status, 200);
  });

  it('handles concurrent approve vs reject safely and processes expired bookings', async () => {
    const { bookingId: raceBookingId } = await createAndAcceptQuotation(
      new Date(Date.now() + 25 * 24 * 60 * 60 * 1000)
    );

    const [approveRes, rejectRes] = await Promise.all([
      fetch(`${baseUrl}/api/v1/bookings/${raceBookingId}/approve`, {
        method: 'POST',
        headers: { Cookie: vendorCookie },
      }),
      fetch(`${baseUrl}/api/v1/bookings/${raceBookingId}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: vendorCookie,
        },
        body: JSON.stringify({ reason: 'Testing concurrent approve vs reject' }),
      }),
    ]);

    const statuses = [approveRes.status, rejectRes.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    // Expiry processing test
    const { bookingId: expBookingId } = await createAndAcceptQuotation(
      new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    );
    await prisma.booking.update({
      where: { id: expBookingId },
      data: { vendorApprovalDeadlineAt: new Date(Date.now() - 60_000) },
    });

    const expiredCount = await bookingsService.processExpiredBookings();
    assert.ok(expiredCount >= 1);

    const approveExpired = await fetch(
      `${baseUrl}/api/v1/bookings/${expBookingId}/approve`,
      { method: 'POST', headers: { Cookie: vendorCookie } }
    );
    assert.equal(approveExpired.status, 409);

    // Swagger spec check
    const swaggerRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(swaggerRes.status, 200);
    const swagger = (await swaggerRes.json()) as { paths: Record<string, unknown> };
    assert.ok('/bookings/me' in swagger.paths);
    assert.ok('/bookings/{bookingId}' in swagger.paths);
    assert.ok('/bookings/{bookingId}/approve' in swagger.paths);
    assert.ok('/vendors/me/bookings' in swagger.paths);
  });
});
