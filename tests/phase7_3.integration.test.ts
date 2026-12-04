import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type http from 'node:http';
import { after, before, describe, it } from 'node:test';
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

const runId = `p73_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdEnquiryIds: string[] = [];
const createdWebhookEventIds: string[] = [];
const createdSettlementIds: string[] = [];

let originalCommissionRateBps = 1000;
let vendorId = '';
let serviceId = '';
let adminUserId = '';
let consumerCookie = '';
let vendorCookie = '';
let adminCookie = '';
let bookingId = '';
let earningId = '';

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

async function sendSignedWebhook(payload: Record<string, unknown>) {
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

describe('Phase 7.3 — Commission, Earnings & Settlements Integration', () => {
  before(async () => {
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind ephemeral port');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const settings = await prisma.platformSettings.findUnique({
      where: { id: 'default' },
    });
    if (settings) {
      originalCommissionRateBps = settings.commissionRateBps;
    }

    const consumer = await signupAndLogin('consumer');
    const vendorOwner = await signupAndLogin('vendor', [Role.VENDOR]);
    const admin = await signupAndLogin('admin', [Role.ADMIN]);

    consumerCookie = consumer.cookie;
    vendorCookie = vendorOwner.cookie;
    adminCookie = admin.cookie;
    adminUserId = admin.userId;

    const category = await prisma.category.create({
      data: {
        name: `Test Cat ${runId}`,
        slug: `test-cat-${runId}`,
        isActive: true,
      },
    });
    createdCategoryIds.push(category.id);

    const vendor = await prisma.vendor.create({
      data: {
        ownerId: vendorOwner.userId,
        businessName: `Studio ${runId}`,
        slug: `studio-${runId}`,
        description: 'Vendor for settlement tests',
        contactEmail: `studio_${runId}@example.test`,
        phoneNumber: '+919999900701',
        addressLine: '700 Model Town',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400001',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: category.id,
              name: `Photography ${runId}`,
              description: 'Full event photography coverage',
              startingPriceMinor: 500_000,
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
      await prisma.platformSettings.upsert({
        where: { id: 'default' },
        create: {
          id: 'default',
          commissionRateBps: originalCommissionRateBps,
        },
        update: { commissionRateBps: originalCommissionRateBps },
      });

      if (createdSettlementIds.length > 0) {
        await prisma.vendorEarning.deleteMany({
          where: { settlementId: { in: createdSettlementIds } },
        });
        await prisma.settlement.deleteMany({
          where: { id: { in: createdSettlementIds } },
        });
      }

      if (createdEnquiryIds.length > 0) {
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
        await new Promise<void>((resolve, reject) =>
          server.close((err) => (err ? reject(err) : resolve()))
        );
      }
    }
  });

  it('verifies platform settings authz/validation and records snapshotted commission earnings on completion', async () => {
    const getSettingsRes = await fetch(
      `${baseUrl}/api/v1/admin/platform-settings`,
      { headers: { Cookie: adminCookie } }
    );
    assert.equal(getSettingsRes.status, 200);

    const forbiddenSettingsRes = await fetch(
      `${baseUrl}/api/v1/admin/platform-settings`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
        body: JSON.stringify({ commissionRateBps: 1200 }),
      }
    );
    assert.equal(forbiddenSettingsRes.status, 403);

    const invalidSettingsRes = await fetch(
      `${baseUrl}/api/v1/admin/platform-settings`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ commissionRateBps: 6000 }),
      }
    );
    assert.equal(invalidSettingsRes.status, 400);

    const patchSettingsRes = await fetch(
      `${baseUrl}/api/v1/admin/platform-settings`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminCookie,
        },
        body: JSON.stringify({ commissionRateBps: 1000 }),
      }
    );
    assert.equal(patchSettingsRes.status, 200);
    const settingsBody = (await patchSettingsRes.json()) as {
      data: { commissionRateBps: number };
    };
    assert.equal(settingsBody.data.commissionRateBps, 1000);

    const enquiryRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
      body: JSON.stringify({
        vendorId,
        serviceId,
        eventType: 'Corporate Gala',
        eventStartAt: new Date(
          Date.now() + 14 * 24 * 60 * 60 * 1000
        ).toISOString(),
        eventLocation: 'Grand Ballroom',
        eventCity: 'Mumbai',
        eventState: 'Maharashtra',
        budgetMinor: 250_000,
        requirements: 'Need photography for corporate gala.',
      }),
    });
    assert.equal(enquiryRes.status, 201);
    const enquiryBody = (await enquiryRes.json()) as { data: { id: string } };
    const enquiryId = enquiryBody.data.id;
    createdEnquiryIds.push(enquiryId);

    const createQuoteRes = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiryId}/quotations`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
        body: JSON.stringify({
          title: 'Corporate Gala Package',
          serviceRequirements: 'Full-day photography coverage.',
          requiredAdvanceMinor: 50_000,
          cancellationPolicy: CancellationPolicyType.MODERATE,
          items: [
            {
              title: 'Full-day coverage',
              quantity: 1,
              unitPriceMinor: 200_000,
            },
          ],
        }),
      }
    );
    assert.equal(createQuoteRes.status, 201);
    const quoteId = ((await createQuoteRes.json()) as { data: { id: string } }).data
      .id;

    const sendQuoteRes = await fetch(
      `${baseUrl}/api/v1/quotations/${quoteId}/send`,
      { method: 'POST', headers: { Cookie: vendorCookie } }
    );
    assert.equal(sendQuoteRes.status, 200);

    const acceptQuoteRes = await fetch(
      `${baseUrl}/api/v1/quotations/${quoteId}/accept`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(acceptQuoteRes.status, 200);
    const acceptBody = (await acceptQuoteRes.json()) as {
      data: { booking: { id: string; commissionRateBps: number } };
    };
    bookingId = acceptBody.data.booking.id;
    assert.equal(acceptBody.data.booking.commissionRateBps, 1000);

    const approveRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/approve`,
      { method: 'POST', headers: { Cookie: vendorCookie } }
    );
    assert.equal(approveRes.status, 200);

    const advInitRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/payments/advance`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
        body: JSON.stringify({ idempotencyKey: `adv-${runId}` }),
      }
    );
    assert.equal(advInitRes.status, 201);
    const advOrder = (
      (await advInitRes.json()) as {
        data: { providerOrderId: string; amountMinor: number };
      }
    ).data;

    const advWh = await sendSignedWebhook({
      eventId: `evt-adv-${runId}`,
      eventType: 'payment.succeeded',
      providerOrderId: advOrder.providerOrderId,
      providerPaymentId: `pay-adv-${runId}`,
      amountMinor: advOrder.amountMinor,
      currency: 'INR',
    });
    assert.equal(advWh.status, 200);

    const balInitRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/payments/balance`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
        body: JSON.stringify({ idempotencyKey: `bal-${runId}` }),
      }
    );
    assert.equal(balInitRes.status, 201);
    const balOrder = (
      (await balInitRes.json()) as {
        data: { providerOrderId: string; amountMinor: number };
      }
    ).data;

    const balWh = await sendSignedWebhook({
      eventId: `evt-bal-${runId}`,
      eventType: 'payment.succeeded',
      providerOrderId: balOrder.providerOrderId,
      providerPaymentId: `pay-bal-${runId}`,
      amountMinor: balOrder.amountMinor,
      currency: 'INR',
    });
    assert.equal(balWh.status, 200);

    const deliveredRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/mark-delivered`,
      { method: 'POST', headers: { Cookie: vendorCookie } }
    );
    assert.equal(deliveredRes.status, 200);

    const completedRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/confirm-completion`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(completedRes.status, 200);

    const vendorEarningsRes = await fetch(
      `${baseUrl}/api/v1/vendors/me/earnings`,
      { headers: { Cookie: vendorCookie } }
    );
    assert.equal(vendorEarningsRes.status, 200);
    const earningsBody = (await vendorEarningsRes.json()) as {
      data: {
        items: Array<{
          id: string;
          bookingId: string;
          grossAmountMinor: number;
          commissionRateBps: number;
          commissionAmountMinor: number;
          netAmountMinor: number;
          status: VendorEarningStatus;
        }>;
        summary: {
          availableNetMinor: number;
          totalCommissionMinor: number;
        };
      };
    };

    assert.equal(earningsBody.data.items.length, 1);
    const earning = earningsBody.data.items[0]!;
    earningId = earning.id;
    assert.equal(earning.bookingId, bookingId);
    assert.equal(earning.grossAmountMinor, 200_000);
    assert.equal(earning.commissionRateBps, 1000);
    assert.equal(earning.commissionAmountMinor, 20_000);
    assert.equal(earning.netAmountMinor, 180_000);
    assert.equal(earning.status, VendorEarningStatus.AVAILABLE);
    assert.equal(earningsBody.data.summary.availableNetMinor, 180_000);
    assert.equal(earningsBody.data.summary.totalCommissionMinor, 20_000);
  });

  it('supports idempotent settlement initiation, failure recovery, and webhook completion', async () => {
    const createRes1 = await fetch(`${baseUrl}/api/v1/admin/settlements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        vendorId,
        earningIds: [earningId],
        idempotencyKey: `stl-fail-${runId}`,
        notes: 'Initial payout attempt',
      }),
    });
    assert.equal(createRes1.status, 201);
    const s1 = (
      (await createRes1.json()) as {
        data: {
          id: string;
          status: SettlementStatus;
          netPayoutMinor: number;
        };
      }
    ).data;
    createdSettlementIds.push(s1.id);
    assert.equal(s1.status, SettlementStatus.PROCESSING);
    assert.equal(s1.netPayoutMinor, 180_000);

    const replayRes = await fetch(`${baseUrl}/api/v1/admin/settlements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        vendorId,
        earningIds: [earningId],
        idempotencyKey: `stl-fail-${runId}`,
      }),
    });
    assert.equal(replayRes.status, 200);

    const failRes = await fetch(
      `${baseUrl}/api/v1/admin/settlements/${s1.id}/fail`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ reason: 'Bank account validation failed' }),
      }
    );
    assert.equal(failRes.status, 200);
    const failedBody = (
      (await failRes.json()) as { data: { status: SettlementStatus } }
    ).data;
    assert.equal(failedBody.status, SettlementStatus.FAILED);

    const createRes2 = await fetch(`${baseUrl}/api/v1/admin/settlements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        vendorId,
        idempotencyKey: `stl-ok-${runId}`,
      }),
    });
    assert.equal(createRes2.status, 201);
    const s2 = (
      (await createRes2.json()) as {
        data: {
          id: string;
          providerPayoutId: string;
          netPayoutMinor: number;
          status: SettlementStatus;
        };
      }
    ).data;
    createdSettlementIds.push(s2.id);
    assert.equal(s2.status, SettlementStatus.PROCESSING);

    const payoutWhRes = await sendSignedWebhook({
      eventId: `evt-payout-${runId}`,
      eventType: 'payout.succeeded',
      providerPayoutId: s2.providerPayoutId,
      amountMinor: s2.netPayoutMinor,
      currency: 'INR',
    });
    assert.equal(payoutWhRes.status, 200);

    const vendorSettlementRes = await fetch(
      `${baseUrl}/api/v1/vendors/me/settlements/${s2.id}`,
      { headers: { Cookie: vendorCookie } }
    );
    assert.equal(vendorSettlementRes.status, 200);
    const settled = (
      (await vendorSettlementRes.json()) as {
        data: {
          status: SettlementStatus;
          earnings: Array<{ status: VendorEarningStatus }>;
        };
      }
    ).data;
    assert.equal(settled.status, SettlementStatus.COMPLETED);
    assert.equal(settled.earnings[0]!.status, VendorEarningStatus.SETTLED);

    const swaggerRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(swaggerRes.status, 200);
    const swagger = (await swaggerRes.json()) as {
      paths: Record<string, unknown>;
    };
    assert.ok(swagger.paths['/vendors/me/earnings']);
    assert.ok(swagger.paths['/admin/settlements']);
  });
});
