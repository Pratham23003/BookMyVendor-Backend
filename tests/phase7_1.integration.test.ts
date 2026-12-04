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

const runId = `p71_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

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

async function createPendingBooking(daysAhead: number): Promise<string> {
  const enqRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: consumerCookie,
    },
    body: JSON.stringify({
      vendorId,
      serviceId,
      eventType: 'Wedding',
      eventStartAt: new Date(
        Date.now() + daysAhead * 24 * 60 * 60 * 1000
      ).toISOString(),
      eventLocation: 'Royal Gardens',
      eventCity: 'Ludhiana',
      eventState: 'Punjab',
      requirements: 'Wedding decor and lighting package.',
      budgetMinor: 5000000,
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
        title: 'Decor Package',
        serviceRequirements: 'Full venue decor.',
        items: [{ title: 'Stage Decor', quantity: 1, unitPriceMinor: 3000000 }],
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
  assert.equal(acceptRes.status, 200);
  return ((await acceptRes.json()) as { data: { booking: { id: string } } }).data
    .booking.id;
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

describe('Phase 7.1 — Payment Infrastructure Integration Tests', () => {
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
        name: `Payment Category ${runId}`,
        slug: `${runId}-pay-cat`,
        isActive: true,
      },
    });
    createdCategoryIds.push(category.id);

    const consumerAuth = await signupAndLogin('consumer');
    consumerCookie = consumerAuth.cookie;

    const vendorAuth = await signupAndLogin('vendor', [Role.VENDOR]);
    vendorCookie = vendorAuth.cookie;

    const vendor = await prisma.vendor.create({
      data: {
        ownerId: vendorAuth.userId,
        businessName: `Payment Studio ${runId}`,
        slug: `${runId}-pay-studio`,
        description: 'Vendor for payment integration tests',
        contactEmail: `${runId}-v@example.test`,
        phoneNumber: '+919999900501',
        addressLine: '500 Sarabha Nagar',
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
              name: 'Decor',
              description: 'Venue decor',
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
    if (createdEnquiryIds.length > 0) {
      await prisma.paymentReconciliationRecord.deleteMany({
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

  it('processes advance, duplicate webhooks, partial/full balance, and blocks overpayment', async () => {
    const bookingId = await createPendingBooking(20);

    // Blocked before vendor approval -> 409
    const earlyAdv = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/payments/advance`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(earlyAdv.status, 409);

    // Vendor approves
    const approveRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/approve`,
      { method: 'POST', headers: { Cookie: vendorCookie } }
    );
    assert.equal(approveRes.status, 200);

    // Initiate advance twice -> idempotent replay
    const adv1 = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/payments/advance`,
      {
        method: 'POST',
        headers: {
          Cookie: consumerCookie,
          'Idempotency-Key': `adv-${runId}`,
        },
      }
    );
    assert.equal(adv1.status, 201);
    const adv1Data = (
      (await adv1.json()) as {
        data: { id: string; providerOrderId: string; amountMinor: number };
      }
    ).data;
    assert.equal(adv1Data.amountMinor, 1000000);

    const adv2 = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/payments/advance`,
      {
        method: 'POST',
        headers: {
          Cookie: consumerCookie,
          'Idempotency-Key': `adv-${runId}`,
        },
      }
    );
    assert.equal(adv2.status, 200);

    // Invalid webhook signature -> 401
    const badSig = await fetch(
      `${baseUrl}/api/v1/webhooks/payments/dev-test`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-payment-signature': 'invalid-sig',
        },
        body: JSON.stringify({
          eventId: `bad_${runId}`,
          eventType: 'payment.succeeded',
          providerOrderId: adv1Data.providerOrderId,
          amountMinor: 1000000,
          currency: 'INR',
        }),
      }
    );
    assert.equal(badSig.status, 401);

    // Valid webhook confirms booking + duplicate webhook is deduplicated
    const evtId = `evt_adv_${runId}`;
    const wh1 = await postSignedWebhook({
      eventId: evtId,
      eventType: 'payment.succeeded',
      providerOrderId: adv1Data.providerOrderId,
      providerPaymentId: `pay_adv_${runId}`,
      amountMinor: 1000000,
      currency: 'INR',
    });
    assert.equal(wh1.status, 200);
    const wh1Body = (
      (await wh1.json()) as {
        data: { bookingConfirmed: boolean; bookingPaymentStatus: string };
      }
    ).data;
    assert.equal(wh1Body.bookingConfirmed, true);
    assert.equal(wh1Body.bookingPaymentStatus, 'PARTIALLY_PAID');

    const wh2 = await postSignedWebhook({
      eventId: evtId,
      eventType: 'payment.succeeded',
      providerOrderId: adv1Data.providerOrderId,
      providerPaymentId: `pay_adv_${runId}`,
      amountMinor: 1000000,
      currency: 'INR',
    });
    assert.equal(wh2.status, 200);
    assert.equal(
      ((await wh2.json()) as { data: { deduplicated: boolean } }).data
        .deduplicated,
      true
    );

    // Overpayment rejected -> 400
    const overpay = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/payments/balance`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: consumerCookie,
        },
        body: JSON.stringify({ amountMinor: 2500000 }),
      }
    );
    assert.equal(overpay.status, 400);

    // Remaining balance (2000000) -> initiate & verify webhook -> FULLY_PAID
    const balRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/payments/balance`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: consumerCookie,
          'Idempotency-Key': `bal-${runId}`,
        },
        body: JSON.stringify({}),
      }
    );
    assert.equal(balRes.status, 201);
    const balData = (
      (await balRes.json()) as {
        data: { id: string; providerOrderId: string; amountMinor: number };
      }
    ).data;
    assert.equal(balData.amountMinor, 2000000);

    const whBal = await postSignedWebhook({
      eventId: `evt_bal_${runId}`,
      eventType: 'payment.succeeded',
      providerOrderId: balData.providerOrderId,
      providerPaymentId: `pay_bal_${runId}`,
      amountMinor: 2000000,
      currency: 'INR',
    });
    assert.equal(whBal.status, 200);
    assert.equal(
      ((await whBal.json()) as { data: { bookingPaymentStatus: string } }).data
        .bookingPaymentStatus,
      'FULLY_PAID'
    );

    // Further balance initiation rejected -> 409
    const extraBal = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/payments/balance`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(extraBal.status, 409);

    // Payment listing & detail endpoints
    const listPay = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/payments`,
      { headers: { Cookie: vendorCookie } }
    );
    assert.equal(listPay.status, 200);
    assert.equal(
      ((await listPay.json()) as { data: unknown[] }).data.length,
      2
    );

    const getPay = await fetch(`${baseUrl}/api/v1/payments/${balData.id}`, {
      headers: { Cookie: consumerCookie },
    });
    assert.equal(getPay.status, 200);
  });

  it('routes late payments after booking expiry to reconciliation without confirming booking', async () => {
    const expiredBookingId = await createPendingBooking(25);
    await fetch(`${baseUrl}/api/v1/bookings/${expiredBookingId}/approve`, {
      method: 'POST',
      headers: { Cookie: vendorCookie },
    });

    const advRes = await fetch(
      `${baseUrl}/api/v1/bookings/${expiredBookingId}/payments/advance`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(advRes.status, 201);
    const advOrder = (
      (await advRes.json()) as { data: { providerOrderId: string } }
    ).data.providerOrderId;

    // Force paymentDeadlineAt into the past
    await prisma.booking.update({
      where: { id: expiredBookingId },
      data: { paymentDeadlineAt: new Date(Date.now() - 60_000) },
    });

    const lateWh = await postSignedWebhook({
      eventId: `evt_late_${runId}`,
      eventType: 'payment.succeeded',
      providerOrderId: advOrder,
      providerPaymentId: `pay_late_${runId}`,
      amountMinor: 1000000,
      currency: 'INR',
    });
    assert.equal(lateWh.status, 200);
    const lateBody = (
      (await lateWh.json()) as {
        data: { reconciled: boolean; reason: string };
      }
    ).data;
    assert.equal(lateBody.reconciled, true);
    assert.equal(lateBody.reason, 'LATE_PAYMENT_AFTER_BOOKING_EXPIRY');

    const bookingAfter = await prisma.booking.findUniqueOrThrow({
      where: { id: expiredBookingId },
      select: { status: true },
    });
    assert.equal(bookingAfter.status, 'EXPIRED');

    // Swagger spec check
    const swaggerRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(swaggerRes.status, 200);
    const swagger = (await swaggerRes.json()) as { paths: Record<string, unknown> };
    assert.ok('/bookings/{bookingId}/payments/advance' in swagger.paths);
    assert.ok('/bookings/{bookingId}/payments/balance' in swagger.paths);
    assert.ok('/payments/{paymentId}' in swagger.paths);
    assert.ok('/webhooks/payments/{provider}' in swagger.paths);
  });
});
