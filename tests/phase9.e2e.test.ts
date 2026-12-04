import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { io as ioClient, type Socket } from 'socket.io-client';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  CancellationPolicyType,
  Role,
  SettlementStatus,
  VendorEarningStatus,
  VendorOperationalStatus,
  VendorVerificationStatus,
} from '../src/generated/prisma/enums.js';
import { signDevTestWebhookPayload } from '../src/integrations/payment-provider.service.js';
import { closeSocketServer, initSocketServer } from '../src/realtime/socket.js';

const runId = `p9_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdEnquiryIds: string[] = [];
const createdWebhookEventIds: string[] = [];
const createdSettlementIds: string[] = [];

let adminUserId = '';
let consumerCookie = '';
let vendorCookie = '';
let adminCookie = '';
let categoryId = '';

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
    body: JSON.stringify({ name: `E2E ${label}`, email, password }),
  });
  assert.equal(signupRes.status, 200);
  const userId = ((await signupRes.json()) as { user: { id: string } }).user.id;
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

async function postSignedWebhook(payload: Record<string, unknown>) {
  const raw = JSON.stringify(payload);
  const sig = signDevTestWebhookPayload(raw);
  createdWebhookEventIds.push(String(payload.eventId));
  return fetch(`${baseUrl}/api/v1/webhooks/payments/dev-test`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-payment-signature': sig,
    },
    body: raw,
  });
}

describe('Phase 9 — Full Marketplace E2E & Security Hardening Verification', () => {
  before(async () => {
    server = http.createServer(app);
    initSocketServer(server);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind ephemeral port');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const consumer = await signupAndLogin('consumer');
    const vendorOwner = await signupAndLogin('vendor');
    const admin = await signupAndLogin('admin', [Role.ADMIN]);

    consumerCookie = consumer.cookie;
    vendorCookie = vendorOwner.cookie;
    adminCookie = admin.cookie;
    adminUserId = admin.userId;

    const category = await prisma.category.create({
      data: {
        name: `E2E Event Decor ${runId}`,
        slug: `e2e-decor-${runId}`,
        isActive: true,
      },
    });
    categoryId = category.id;
    createdCategoryIds.push(category.id);
  });

  after(async () => {
    try {
      await closeSocketServer();

      if (createdSettlementIds.length > 0) {
        await prisma.vendorEarning.deleteMany({
          where: { settlementId: { in: createdSettlementIds } },
        });
        await prisma.settlement.deleteMany({
          where: { id: { in: createdSettlementIds } },
        });
      }

      if (createdEnquiryIds.length > 0) {
        await prisma.review.deleteMany({
          where: { booking: { enquiryId: { in: createdEnquiryIds } } },
        });
        await prisma.vendorEarning.deleteMany({
          where: { booking: { enquiryId: { in: createdEnquiryIds } } },
        });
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
    } finally {
      if (server) {
        server.closeAllConnections?.();
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }
  });

  it('enforces HTTP security headers, malformed JSON handling, and executes full marketplace lifecycle end-to-end', async () => {
    // 1. Security Headers & Hardening Checks
    const healthRes = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'x-request-id': `e2e-${runId}` },
    });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-request-id'), `e2e-${runId}`);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-powered-by'), null);
    assert.ok(healthRes.headers.get('ratelimit-policy') || healthRes.headers.get('ratelimit'));

    const dbHealthRes = await fetch(`${baseUrl}/api/v1/health/db`);
    assert.equal(dbHealthRes.status, 200);

    const badJsonRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: consumerCookie,
      },
      body: '{"brokenJson": ',
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = (await badJsonRes.json()) as {
      success: boolean;
      message: string;
    };
    assert.equal(badJsonBody.success, false);
    assert.equal(badJsonBody.message, 'Invalid JSON payload');

    // 2. Vendor Onboarding + Service Creation + Publish Eligibility
    const onboardRes = await fetch(`${baseUrl}/api/v1/vendors/onboard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
      body: JSON.stringify({
        businessName: `Grand Atelier ${runId}`,
        description:
          'Bespoke luxury wedding planning and full-service production studio.',
        contactEmail: `atelier_${runId}@example.test`,
        phoneNumber: '+919999901501',
        addressLine: '500 Park Square',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400001',
      }),
    });
    assert.equal(onboardRes.status, 201);
    const onboardData = (
      (await onboardRes.json()) as {
        data: { vendor: { id: string; slug: string } };
      }
    ).data.vendor;
    const vendorId = onboardData.id;

    const svcRes = await fetch(`${baseUrl}/api/v1/vendors/me/services`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
      body: JSON.stringify({
        categoryId,
        name: 'Luxury Floral Architecture',
        description: 'Custom stage, mandap, and reception ambiance.',
        startingPriceMinor: 500_000,
      }),
    });
    assert.equal(svcRes.status, 201);
    const serviceId = ((await svcRes.json()) as { data: { id: string } }).data
      .id;

    await prisma.vendor.update({
      where: { id: vendorId },
      data: {
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        phoneVerified: true,
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
      },
    });

    // 3. Discovery -> Enquiry -> Socket.IO Messaging
    const discRes = await fetch(`${baseUrl}/api/v1/vendors?q=${runId}`);
    assert.equal(discRes.status, 200);
    const discItems = (
      (await discRes.json()) as { data: { items: Array<{ id: string }> } }
    ).data.items;
    assert.equal(discItems.length, 1);
    assert.equal(discItems[0]!.id, vendorId);

    const enqRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
      body: JSON.stringify({
        vendorId,
        serviceId,
        eventType: 'Wedding Reception',
        eventStartAt: new Date(
          Date.now() + 21 * 24 * 60 * 60 * 1000
        ).toISOString(),
        eventLocation: 'Taj Ballroom',
        eventCity: 'Mumbai',
        eventState: 'Maharashtra',
        budgetMinor: 600_000,
        requirements: 'Full floral reception design and lighting.',
      }),
    });
    assert.equal(enqRes.status, 201);
    const enquiryId = ((await enqRes.json()) as { data: { id: string } }).data
      .id;
    createdEnquiryIds.push(enquiryId);

    const convRes = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiryId}/conversation`,
      { headers: { Cookie: consumerCookie } }
    );
    assert.equal(convRes.status, 200);
    const conversationId = (
      (await convRes.json()) as { data: { id: string } }
    ).data.id;

    const socket: Socket = ioClient(baseUrl, {
      extraHeaders: {
        Cookie: consumerCookie,
        Origin: 'http://localhost:5000',
      },
      transports: ['websocket'],
    });
    try {
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', () => resolve());
        socket.once('connect_error', reject);
      });
      await new Promise<void>((resolve, reject) => {
        socket.emit('conversation:join', { conversationId }, (ack: { ok: boolean; error?: string }) => {
          if (ack.ok) resolve();
          else reject(new Error(ack.error ?? 'join failed'));
        });
      });
      await new Promise<void>((resolve, reject) => {
        socket.emit(
          'message:send',
          {
            conversationId,
            body: 'Hello, can you include chandeliers?',
            clientMessageId: `msg-${runId}`,
          },
          (ack: { ok: boolean; error?: string }) => {
            if (ack.ok) resolve();
            else reject(new Error(ack.error ?? 'send failed'));
          }
        );
      });
    } finally {
      socket.disconnect();
    }

    // 4. Quotation -> Booking -> Advance & Balance Webhooks -> Completion
    const qRes = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiryId}/quotations`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
        body: JSON.stringify({
          title: 'Taj Ballroom Custom Decor',
          serviceRequirements: 'Florals + Chandeliers',
          requiredAdvanceMinor: 150_000,
          cancellationPolicy: CancellationPolicyType.MODERATE,
          items: [
            { title: 'Floral Design & Rigging', quantity: 1, unitPriceMinor: 500_000 },
          ],
        }),
      }
    );
    assert.equal(qRes.status, 201);
    const quotationId = ((await qRes.json()) as { data: { id: string } }).data
      .id;

    await fetch(`${baseUrl}/api/v1/quotations/${quotationId}/send`, {
      method: 'POST',
      headers: { Cookie: vendorCookie },
    });

    const acceptRes = await fetch(
      `${baseUrl}/api/v1/quotations/${quotationId}/accept`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(acceptRes.status, 200);
    const bookingId = (
      (await acceptRes.json()) as { data: { booking: { id: string } } }
    ).data.booking.id;

    const approveRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/approve`,
      { method: 'POST', headers: { Cookie: vendorCookie } }
    );
    assert.equal(approveRes.status, 200);

    const advInit = (
      (await (
        await fetch(`${baseUrl}/api/v1/bookings/${bookingId}/payments/advance`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
          body: JSON.stringify({ idempotencyKey: `adv-${runId}` }),
        })
      ).json()) as { data: { providerOrderId: string; amountMinor: number } }
    ).data;
    assert.equal(
      (
        await postSignedWebhook({
          eventId: `evt-adv-${runId}`,
          eventType: 'payment.succeeded',
          providerOrderId: advInit.providerOrderId,
          providerPaymentId: `pay-adv-${runId}`,
          amountMinor: advInit.amountMinor,
          currency: 'INR',
        })
      ).status,
      200
    );

    const balInit = (
      (await (
        await fetch(`${baseUrl}/api/v1/bookings/${bookingId}/payments/balance`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
          body: JSON.stringify({ idempotencyKey: `bal-${runId}` }),
        })
      ).json()) as { data: { providerOrderId: string; amountMinor: number } }
    ).data;
    assert.equal(
      (
        await postSignedWebhook({
          eventId: `evt-bal-${runId}`,
          eventType: 'payment.succeeded',
          providerOrderId: balInit.providerOrderId,
          providerPaymentId: `pay-bal-${runId}`,
          amountMinor: balInit.amountMinor,
          currency: 'INR',
        })
      ).status,
      200
    );

    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/bookings/${bookingId}/mark-delivered`, {
          method: 'POST',
          headers: { Cookie: vendorCookie },
        })
      ).status,
      200
    );
    assert.equal(
      (
        await fetch(
          `${baseUrl}/api/v1/bookings/${bookingId}/confirm-completion`,
          { method: 'POST', headers: { Cookie: consumerCookie } }
        )
      ).status,
      200
    );

    // 5. Review + Settlement + Dashboards verification
    const reviewRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/reviews`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
        body: JSON.stringify({
          rating: 5,
          comment: 'Seamless end-to-end execution!',
        }),
      }
    );
    assert.equal(reviewRes.status, 201);

    const settleRes = await fetch(`${baseUrl}/api/v1/admin/settlements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ vendorId, idempotencyKey: `stl-${runId}` }),
    });
    assert.equal(settleRes.status, 201);
    const settlement = (
      (await settleRes.json()) as {
        data: {
          id: string;
          providerPayoutId: string;
          netPayoutMinor: number;
        };
      }
    ).data;
    createdSettlementIds.push(settlement.id);
    assert.equal(settlement.netPayoutMinor, 450_000);

    assert.equal(
      (
        await postSignedWebhook({
          eventId: `evt-stl-${runId}`,
          eventType: 'payout.succeeded',
          providerPayoutId: settlement.providerPayoutId,
          amountMinor: settlement.netPayoutMinor,
          currency: 'INR',
        })
      ).status,
      200
    );

    const vDash = (
      (await (
        await fetch(`${baseUrl}/api/v1/dashboards/vendor`, {
          headers: { Cookie: vendorCookie },
        })
      ).json()) as {
        data: {
          profile: { averageRating: number; reviewCount: number };
          earnings: { settledNetMinor: number; totalCommissionMinor: number };
          settlements: Record<SettlementStatus, number>;
        };
      }
    ).data;
    assert.equal(vDash.profile.averageRating, 5);
    assert.equal(vDash.profile.reviewCount, 1);
    assert.equal(vDash.earnings.settledNetMinor, 450_000);
    assert.equal(vDash.earnings.totalCommissionMinor, 50_000);
    assert.equal(vDash.settlements.COMPLETED, 1);

    const earningRow = await prisma.vendorEarning.findUnique({
      where: { bookingId },
    });
    assert.equal(earningRow?.status, VendorEarningStatus.SETTLED);
  });
});
