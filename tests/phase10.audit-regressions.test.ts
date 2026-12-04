import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import {
  BookingPaymentStatus,
  BookingStatus,
  CancellationPolicyType,
  RefundStatus,
  Role,
  VendorOperationalStatus,
  VendorVerificationStatus,
} from '../src/generated/prisma/enums.js';
import { signDevTestWebhookPayload } from '../src/integrations/payment-provider.service.js';
import { settlementsService } from '../src/modules/settlements/settlements.service.js';
import { phoneOtpService } from '../src/modules/verification/phone-otp.service.js';

const runId = `p10_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdEnquiryIds: string[] = [];
const createdWebhookEventIds: string[] = [];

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
    body: JSON.stringify({ name: `Audit ${label}`, email, password }),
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
  const setCookies = signinRes.headers.getSetCookie();
  const cookie = setCookies.map((c) => c.split(';')[0]).join('; ');
  return { userId, cookie };
}

describe('Phase 10 — Audit Regression Tests', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (createdWebhookEventIds.length > 0) {
      await prisma.paymentWebhookEvent.deleteMany({
        where: { eventId: { in: createdWebhookEventIds } },
      });
    }
    if (createdEnquiryIds.length > 0) {
      await prisma.paymentReconciliationRecord.deleteMany({
        where: { booking: { enquiryId: { in: createdEnquiryIds } } },
      });
      await prisma.refund.deleteMany({
        where: { booking: { enquiryId: { in: createdEnquiryIds } } },
      });
      await prisma.payment.deleteMany({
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
      await prisma.enquiry.deleteMany({
        where: { id: { in: createdEnquiryIds } },
      });
    }
    if (createdCategoryIds.length > 0) {
      await prisma.service.deleteMany({
        where: { categoryId: { in: createdCategoryIds } },
      });
      await prisma.category.deleteMany({
        where: { id: { in: createdCategoryIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }

    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('tracks paidAmountMinor on late payment after booking expiry so refund webhook succeeds', async () => {
    const consumer = await signupAndLogin('late_consumer');
    const vendorOwner = await signupAndLogin('late_vendor', [Role.VENDOR]);

    const category = await prisma.category.create({
      data: {
        name: `Audit Cat ${runId}`,
        slug: `audit-cat-${runId}`,
        isActive: true,
      },
    });
    createdCategoryIds.push(category.id);

    const vendor = await prisma.vendor.create({
      data: {
        ownerId: vendorOwner.userId,
        businessName: `Audit Vendor ${runId}`,
        slug: `audit-vendor-${runId}`,
        description: 'Professional event photography and videography studio.',
        contactEmail: `${runId}_v@example.test`,
        phoneNumber: '+919876543210',
        addressLine: '12 MG Road',
        city: 'Mumbai',
        state: 'Maharashtra',
        postalCode: '400001',
        country: 'India',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        phoneVerified: true,
      },
    });

    const service = await prisma.service.create({
      data: {
        vendorId: vendor.id,
        categoryId: category.id,
        name: 'Wedding Photography',
        description: 'Full day coverage',
        startingPriceMinor: 500000,
        currency: 'INR',
        isActive: true,
      },
    });

    const eventStart = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
    const enquiry = await prisma.enquiry.create({
      data: {
        consumerId: consumer.userId,
        vendorId: vendor.id,
        serviceId: service.id,
        eventType: 'Wedding',
        eventStartAt: eventStart,
        eventLocation: 'Mumbai Venue',
        eventCity: 'Mumbai',
        eventState: 'Maharashtra',
        requirements: 'Full day event coverage',
        budgetMinor: 1000000,
      },
    });
    createdEnquiryIds.push(enquiry.id);

    const quotation = await prisma.quotation.create({
      data: {
        enquiryId: enquiry.id,
        vendorId: vendor.id,
        consumerId: consumer.userId,
        serviceId: service.id,
        title: 'Wedding Package',
        serviceRequirements: 'Full day coverage',
        eventStartAt: eventStart,
        eventLocation: 'Mumbai Venue',
        eventCity: 'Mumbai',
        eventState: 'Maharashtra',
        subtotalMinor: 1000000,
        discountMinor: 0,
        totalAmountMinor: 1000000,
        requiredAdvanceMinor: 400000,
        remainingBalanceMinor: 600000,
        cancellationPolicy: CancellationPolicyType.MODERATE,
        status: 'ACCEPTED',
        acceptedAt: new Date(),
      },
    });

    const booking = await prisma.booking.create({
      data: {
        bookingReference: `BMV-AUDIT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        enquiryId: enquiry.id,
        quotationId: quotation.id,
        consumerId: consumer.userId,
        vendorId: vendor.id,
        quotationSnapshot: {},
        serviceStartAt: eventStart,
        eventLocation: 'Mumbai Venue',
        eventCity: 'Mumbai',
        eventState: 'Maharashtra',
        totalAmountMinor: 1000000,
        requiredAdvanceMinor: 400000,
        remainingBalanceMinor: 600000,
        cancellationPolicy: CancellationPolicyType.MODERATE,
        status: BookingStatus.AWAITING_PAYMENT,
        paymentStatus: BookingPaymentStatus.UNPAID,
        vendorApprovalDeadlineAt: new Date(Date.now() - 60_000),
        paymentDeadlineAt: new Date(Date.now() + 30 * 60_000),
      },
    });

    // Consumer initiates advance payment while booking is still AWAITING_PAYMENT
    const initRes = await fetch(
      `${baseUrl}/api/v1/bookings/${booking.id}/payments/advance`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: consumer.cookie,
          Origin: 'http://localhost:5000',
        },
        body: JSON.stringify({ idempotencyKey: `adv-${runId}` }),
      }
    );
    assert.equal(initRes.status, 201);
    const initJson = (await initRes.json()) as {
      data: { id: string; providerOrderId: string; amountMinor: number };
    };
    const { providerOrderId, amountMinor } = initJson.data;

    // Simulate payment deadline passing before webhook arrives
    await prisma.booking.update({
      where: { id: booking.id },
      data: { paymentDeadlineAt: new Date(Date.now() - 5_000) },
    });

    // Late payment.succeeded webhook arrives
    const lateEventId = `evt_late_${runId}`;
    createdWebhookEventIds.push(lateEventId);
    const latePayload = {
      eventId: lateEventId,
      eventType: 'payment.succeeded',
      providerOrderId,
      providerPaymentId: `pay_late_${runId}`,
      amountMinor,
      currency: 'INR',
    };
    const lateRaw = JSON.stringify(latePayload);
    const lateRes = await fetch(`${baseUrl}/api/v1/webhooks/payments/dev-test`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-payment-signature': signDevTestWebhookPayload(lateRaw),
      },
      body: lateRaw,
    });
    assert.equal(lateRes.status, 200);
    const lateJson = (await lateRes.json()) as {
      data: { reconciled: boolean; reason: string };
    };
    assert.equal(lateJson.data.reconciled, true);
    assert.equal(lateJson.data.reason, 'LATE_PAYMENT_AFTER_BOOKING_EXPIRY');

    const bookingAfterLate = await prisma.booking.findUnique({
      where: { id: booking.id },
    });
    assert.equal(bookingAfterLate?.status, BookingStatus.EXPIRED);
    assert.equal(bookingAfterLate?.paidAmountMinor, amountMinor);

    // Initiate refund for the late payment
    const refundInitRes = await fetch(
      `${baseUrl}/api/v1/bookings/${booking.id}/refunds`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: consumer.cookie,
          Origin: 'http://localhost:5000',
        },
        body: JSON.stringify({
          idempotencyKey: `ref-${runId}`,
          reason: 'Late payment refund',
        }),
      }
    );
    assert.equal(refundInitRes.status, 201);
    const refundInitJson = (await refundInitRes.json()) as {
      data: Array<{ id: string; providerRefundId: string; amountMinor: number }>;
    };
    const refundRecord = refundInitJson.data[0]!;

    // Refund webhook arrives and MUST succeed (not hit REFUND_EXCEEDS_COLLECTED_FUNDS)
    const refundEventId = `evt_ref_${runId}`;
    createdWebhookEventIds.push(refundEventId);
    const refundPayload = {
      eventId: refundEventId,
      eventType: 'refund.succeeded',
      providerRefundId: refundRecord.providerRefundId,
      amountMinor: refundRecord.amountMinor,
      currency: 'INR',
    };
    const refundRaw = JSON.stringify(refundPayload);
    const refundWhRes = await fetch(
      `${baseUrl}/api/v1/webhooks/payments/dev-test`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-payment-signature': signDevTestWebhookPayload(refundRaw),
        },
        body: refundRaw,
      }
    );
    assert.equal(refundWhRes.status, 200);
    const refundWhJson = (await refundWhRes.json()) as {
      data: { status: string; bookingPaymentStatus: string };
    };
    assert.equal(refundWhJson.data.status, 'REFUND_SUCCEEDED');
    assert.equal(
      refundWhJson.data.bookingPaymentStatus,
      BookingPaymentStatus.REFUNDED
    );

    const updatedRefund = await prisma.refund.findUnique({
      where: { id: refundRecord.id },
    });
    assert.equal(updatedRefund?.status, RefundStatus.SUCCEEDED);
  });

  it('does not poison webhook eventId when transaction fails (e.g. missing order)', async () => {
    const missingEventId = `evt_missing_${runId}`;
    const payload = {
      eventId: missingEventId,
      eventType: 'payment.succeeded',
      providerOrderId: `nonexistent_order_${runId}`,
      amountMinor: 10000,
      currency: 'INR',
    };
    const raw = JSON.stringify(payload);
    const sig = signDevTestWebhookPayload(raw);

    const firstRes = await fetch(`${baseUrl}/api/v1/webhooks/payments/dev-test`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-payment-signature': sig,
      },
      body: raw,
    });
    assert.equal(firstRes.status, 404);

    // Retry with the same eventId should still hit 404 (not be silently swallowed as deduplicated: true)
    const retryRes = await fetch(`${baseUrl}/api/v1/webhooks/payments/dev-test`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-payment-signature': sig,
      },
      body: raw,
    });
    assert.equal(retryRes.status, 404);
  });

  it('prevents concurrent phone OTP replay for the same valid OTP', async () => {
    const vendorUser = await signupAndLogin('otp_vendor', [Role.VENDOR]);
    const vendor = await prisma.vendor.create({
      data: {
        ownerId: vendorUser.userId,
        businessName: `OTP Vendor ${runId}`,
        slug: `otp-vendor-${runId}`,
        description: 'Vendor profile for concurrent OTP replay test.',
        contactEmail: `${runId}_otp@example.test`,
        phoneNumber: '+919876543211',
        addressLine: '45 Residency Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
        country: 'India',
      },
    });

    const otp = '123456';
    const otpHash = crypto
      .createHmac('sha256', env.BETTER_AUTH_SECRET)
      .update(`${vendor.id}:${otp}`)
      .digest('hex');

    await prisma.vendorPhoneOtp.create({
      data: {
        vendorId: vendor.id,
        phoneNumber: vendor.phoneNumber,
        otpHash,
        expiresAt: new Date(Date.now() + 10 * 60_000),
      },
    });

    const results = await Promise.allSettled([
      phoneOtpService.verifyPhoneOtp(vendorUser.userId, otp),
      phoneOtpService.verifyPhoneOtp(vendorUser.userId, otp),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
  });

  it('blocks manual settlement completion/failure when NODE_ENV=production', async () => {
    const originalNodeEnv = env.NODE_ENV;
    (env as { NODE_ENV: string }).NODE_ENV = 'production';
    try {
      await assert.rejects(
        () => settlementsService.completeSettlement('admin-1', 'stl-1'),
        /disabled in production/
      );
      await assert.rejects(
        () => settlementsService.failSettlement('admin-1', 'stl-1', 'test'),
        /disabled in production/
      );
    } finally {
      (env as { NODE_ENV: string }).NODE_ENV = originalNodeEnv;
    }
  });
});
