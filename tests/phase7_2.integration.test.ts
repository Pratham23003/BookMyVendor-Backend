import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  CancellationPolicyType,
  Role,
  VendorOperationalStatus,
  VendorVerificationStatus,
} from '../src/generated/prisma/enums.js';
import { signDevTestWebhookPayload } from '../src/integrations/payment-provider.service.js';

const runId = `p72_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdEnquiryIds: string[] = [];
const createdWebhookEventIds: string[] = [];

let vendorId = '';
let serviceId = '';
let consumerCookie = '';
let vendorCookie = '';
let adminCookie = '';
let adminUserId = '';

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

async function postSignedWebhook(payload: Record<string, unknown>) {
  createdWebhookEventIds.push(String(payload.eventId));
  const raw = JSON.stringify(payload);
  const sig = signDevTestWebhookPayload(raw);
  return fetch(`${baseUrl}/api/v1/webhooks/payments/dev-test`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-payment-signature': sig,
    },
    body: raw,
  });
}

async function createConfirmedBooking(daysAhead: number, payBalanceMinor = 0) {
  const enqRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
    body: JSON.stringify({
      vendorId,
      serviceId,
      eventType: 'Wedding',
      eventStartAt: new Date(
        Date.now() + daysAhead * 24 * 60 * 60 * 1000
      ).toISOString(),
      eventLocation: 'Grand Lawn',
      eventCity: 'Ludhiana',
      eventState: 'Punjab',
      requirements: 'Wedding catering & service.',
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
      headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
      body: JSON.stringify({
        title: 'Catering Package',
        serviceRequirements: 'Full catering service.',
        items: [{ title: 'Catering', quantity: 1, unitPriceMinor: 3000000 }],
        requiredAdvanceMinor: 1000000,
        cancellationPolicy: CancellationPolicyType.MODERATE,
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

  await fetch(`${baseUrl}/api/v1/bookings/${bookingId}/approve`, {
    method: 'POST',
    headers: { Cookie: vendorCookie },
  });

  const advRes = await fetch(
    `${baseUrl}/api/v1/bookings/${bookingId}/payments/advance`,
    { method: 'POST', headers: { Cookie: consumerCookie } }
  );
  const advOrder = (
    (await advRes.json()) as { data: { providerOrderId: string } }
  ).data.providerOrderId;

  await postSignedWebhook({
    eventId: `evt_adv_${bookingId}`,
    eventType: 'payment.succeeded',
    providerOrderId: advOrder,
    providerPaymentId: `pay_adv_${bookingId}`,
    amountMinor: 1000000,
    currency: 'INR',
  });

  if (payBalanceMinor > 0) {
    const balRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/payments/balance`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: consumerCookie,
        },
        body: JSON.stringify({ amountMinor: payBalanceMinor }),
      }
    );
    const balOrder = (
      (await balRes.json()) as { data: { providerOrderId: string } }
    ).data.providerOrderId;

    await postSignedWebhook({
      eventId: `evt_bal_${bookingId}`,
      eventType: 'payment.succeeded',
      providerOrderId: balOrder,
      providerPaymentId: `pay_bal_${bookingId}`,
      amountMinor: payBalanceMinor,
      currency: 'INR',
    });
  }

  return bookingId;
}

describe('Phase 7.2 — Cancellations & Refunds Integration Tests', () => {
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
        name: `Refund Category ${runId}`,
        slug: `${runId}-ref-cat`,
        isActive: true,
      },
    });
    createdCategoryIds.push(category.id);

    const consumerAuth = await signupAndLogin('consumer');
    consumerCookie = consumerAuth.cookie;

    const vendorAuth = await signupAndLogin('vendor', [Role.VENDOR]);
    vendorCookie = vendorAuth.cookie;

    const adminAuth = await signupAndLogin('admin', [Role.ADMIN]);
    adminUserId = adminAuth.userId;
    adminCookie = adminAuth.cookie;

    const vendor = await prisma.vendor.create({
      data: {
        ownerId: vendorAuth.userId,
        businessName: `Refund Studio ${runId}`,
        slug: `${runId}-ref-studio`,
        description: 'Vendor for refund tests',
        contactEmail: `${runId}-v@example.test`,
        phoneNumber: '+919999900601',
        addressLine: '600 Model Town',
        city: 'Ludhiana',
        state: 'Punjab',
        postalCode: '141002',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: category.id,
              name: 'Catering',
              description: 'Event catering',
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
    if (createdWebhookEventIds.length > 0) {
      await prisma.paymentWebhookEvent.deleteMany({
        where: { eventId: { in: createdWebhookEventIds } },
      });
    }
    if (adminUserId) {
      await prisma.auditLog.deleteMany({
        where: { actorUserId: adminUserId },
      });
    }
    if (createdEnquiryIds.length > 0) {
      await prisma.refund.deleteMany({
        where: { booking: { enquiryId: { in: createdEnquiryIds } } },
      });
      await prisma.paymentReconciliationRecord.deleteMany({
        where: { booking: { enquiryId: { in: createdEnquiryIds } } },
      });
      await prisma.payment.deleteMany({
        where: { booking: { enquiryId: { in: createdEnquiryIds } } },
      });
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

  it('allocates multi-payment partial refunds, prevents duplicates, and reconciles via webhooks', async () => {
    // 10 days ahead + MODERATE policy -> 50% of 2,500,000 = 1,250,000
    const bookingId = await createConfirmedBooking(10, 1500000);

    const cancelRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/cancel`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
        body: JSON.stringify({ reason: 'Guest count changed' }),
      }
    );
    assert.equal(cancelRes.status, 200);
    const cancelData = (
      (await cancelRes.json()) as {
        data: {
          cancellation: {
            refundPercentage: number;
            refundableAmountMinor: number;
          };
        };
      }
    ).data;
    assert.equal(cancelData.cancellation.refundPercentage, 50);
    assert.equal(cancelData.cancellation.refundableAmountMinor, 1250000);

    // Initiate refunds -> allocates 1,000,000 on advance + 250,000 on balance
    const refRes1 = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/refunds`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: consumerCookie,
        },
        body: JSON.stringify({ reason: 'Partial refund request' }),
      }
    );
    assert.equal(refRes1.status, 201);
    const refunds = (
      (await refRes1.json()) as {
        data: Array<{
          id: string;
          providerRefundId: string;
          amountMinor: number;
          status: string;
        }>;
      }
    ).data;
    assert.equal(refunds.length, 2);
    assert.equal(
      refunds.reduce((s, r) => s + r.amountMinor, 0),
      1250000
    );
    assert.ok(refunds.every((r) => r.status === 'PROCESSING'));

    // Duplicate initiation returns 200 replay without creating extra refunds
    const refRes2 = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/refunds`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(refRes2.status, 200);

    // Confirm both via signed refund.succeeded webhooks
    for (const r of refunds) {
      const wh = await postSignedWebhook({
        eventId: `evt_ref_${r.id}`,
        eventType: 'refund.succeeded',
        providerRefundId: r.providerRefundId,
        amountMinor: r.amountMinor,
        currency: 'INR',
      });
      assert.equal(wh.status, 200);
    }

    const bookingAfter = await prisma.booking.findUniqueOrThrow({
      where: { id: bookingId },
      select: { refundedAmountMinor: true, paymentStatus: true },
    });
    assert.equal(bookingAfter.refundedAmountMinor, 1250000);
    assert.equal(bookingAfter.paymentStatus, 'PARTIALLY_REFUNDED');

    // Get refund detail & list
    const listRef = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/refunds`,
      { headers: { Cookie: vendorCookie } }
    );
    assert.equal(listRef.status, 200);

    const getRef = await fetch(
      `${baseUrl}/api/v1/refunds/${refunds[0]!.id}`,
      { headers: { Cookie: consumerCookie } }
    );
    assert.equal(getRef.status, 200);
  });

  it('supports admin cancellation, handles refund.failed webhooks, and updates Swagger', async () => {
    const bookingId = await createConfirmedBooking(5, 0);

    // Non-admin blocked -> 403
    const nonAdmin = await fetch(
      `${baseUrl}/api/v1/admin/bookings/${bookingId}/cancel`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
        body: JSON.stringify({ reason: 'Unauthorized attempt' }),
      }
    );
    assert.equal(nonAdmin.status, 403);

    // Admin cancels with 100% refund
    const adminCancel = await fetch(
      `${baseUrl}/api/v1/admin/bookings/${bookingId}/cancel`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          reason: 'Force majeure admin intervention',
          refundPercentage: 100,
        }),
      }
    );
    assert.equal(adminCancel.status, 200);

    const refInit = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/refunds`,
      { method: 'POST', headers: { Cookie: adminCookie } }
    );
    assert.equal(refInit.status, 201);
    const refund = (
      (await refInit.json()) as {
        data: Array<{ id: string; providerRefundId: string; amountMinor: number }>;
      }
    ).data[0]!;

    // Simulate refund.failed webhook
    const failWh = await postSignedWebhook({
      eventId: `evt_ref_fail_${refund.id}`,
      eventType: 'refund.failed',
      providerRefundId: refund.providerRefundId,
      amountMinor: refund.amountMinor,
      currency: 'INR',
      failureReason: 'Bank gateway timeout',
    });
    assert.equal(failWh.status, 200);

    const failedRefund = await prisma.refund.findUniqueOrThrow({
      where: { id: refund.id },
      select: { status: true, failureReason: true },
    });
    assert.equal(failedRefund.status, 'FAILED');
    assert.equal(failedRefund.failureReason, 'Bank gateway timeout');

    // Swagger spec check
    const swaggerRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(swaggerRes.status, 200);
    const swagger = (await swaggerRes.json()) as { paths: Record<string, unknown> };
    assert.ok('/bookings/{bookingId}/refunds' in swagger.paths);
    assert.ok('/refunds/{refundId}' in swagger.paths);
    assert.ok('/admin/bookings/{bookingId}/cancel' in swagger.paths);
  });
});
