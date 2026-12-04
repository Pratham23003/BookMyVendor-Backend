import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  AppealStatus,
  BookingStatus,
  CancellationPolicyType,
  DisputeStatus,
  ReportReason,
  ReportStatus,
  ReportTargetType,
  Role,
  VendorEarningStatus,
  VendorOperationalStatus,
  VendorPenaltyType,
  VendorVerificationStatus,
} from '../src/generated/prisma/enums.js';

const runId = `p83_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdEnquiryIds: string[] = [];

let vendorId = '';
let serviceId = '';
let adminUserId = '';
let consumerCookie = '';
let outsiderCookie = '';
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

describe('Phase 8.3 — Reports, Disputes & Appeals Integration Tests', () => {
  before(async () => {
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind ephemeral port');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const consumer = await signupAndLogin('consumer');
    const outsider = await signupAndLogin('outsider');
    const vendorOwner = await signupAndLogin('vendor', [Role.VENDOR]);
    const admin = await signupAndLogin('admin', [Role.ADMIN]);

    consumerCookie = consumer.cookie;
    outsiderCookie = outsider.cookie;
    vendorCookie = vendorOwner.cookie;
    adminCookie = admin.cookie;
    adminUserId = admin.userId;

    const category = await prisma.category.create({
      data: {
        name: `Banquet ${runId}`,
        slug: `banquet-${runId}`,
        isActive: true,
      },
    });
    createdCategoryIds.push(category.id);

    const vendor = await prisma.vendor.create({
      data: {
        ownerId: vendorOwner.userId,
        businessName: `Palace ${runId}`,
        slug: `palace-${runId}`,
        description: 'Heritage banquet hall & event venue.',
        contactEmail: `palace_${runId}@example.test`,
        phoneNumber: '+919999901001',
        addressLine: '101 Palace Road',
        city: 'Udaipur',
        state: 'Rajasthan',
        postalCode: '313001',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: category.id,
              name: 'Banquet Hall',
              description: 'Full banquet package',
              startingPriceMinor: 400_000,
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
      if (vendorId) {
        await prisma.enforcementAppeal.deleteMany({ where: { vendorId } });
        await prisma.vendorPenalty.deleteMany({ where: { vendorId } });
      }

      if (createdUserIds.length > 0) {
        await prisma.contentReport.deleteMany({
          where: { reporterId: { in: createdUserIds } },
        });
      }

      if (createdEnquiryIds.length > 0) {
        await prisma.dispute.deleteMany({
          where: { booking: { enquiryId: { in: createdEnquiryIds } } },
        });
        await prisma.vendorEarning.deleteMany({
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

  it('handles content reports, booking disputes with settlement freeze + earning reversal, and vendor enforcement appeals', async () => {
    // 1. Self-report rejected (400); consumer report accepted (201) & duplicate blocked (409)
    const selfReportRes = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
      body: JSON.stringify({
        targetType: ReportTargetType.VENDOR,
        targetId: vendorId,
        reason: ReportReason.SPAM,
        description: 'Trying to self-report own vendor profile.',
      }),
    });
    assert.equal(selfReportRes.status, 400);

    const reportRes = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
      body: JSON.stringify({
        targetType: ReportTargetType.VENDOR,
        targetId: vendorId,
        reason: ReportReason.OFF_PLATFORM_SOLICITATION,
        description: 'Requested cash payment off the marketplace.',
      }),
    });
    assert.equal(reportRes.status, 201);
    const reportId = ((await reportRes.json()) as { data: { id: string } }).data
      .id;

    const dupReportRes = await fetch(`${baseUrl}/api/v1/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
      body: JSON.stringify({
        targetType: ReportTargetType.VENDOR,
        targetId: vendorId,
        reason: ReportReason.OFF_PLATFORM_SOLICITATION,
        description: 'Duplicate active report submission.',
      }),
    });
    assert.equal(dupReportRes.status, 409);

    const resolveReportRes = await fetch(
      `${baseUrl}/api/v1/admin/reports/${reportId}/resolve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          status: ReportStatus.RESOLVED_ACTION_TAKEN,
          resolutionNotes: 'Warning logged for off-platform solicitation.',
        }),
      }
    );
    assert.equal(resolveReportRes.status, 200);

    // 2. Create completed paid booking + AVAILABLE VendorEarning
    const enqRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
      body: JSON.stringify({
        vendorId,
        serviceId,
        eventType: 'Reception',
        eventStartAt: new Date(
          Date.now() + 7 * 24 * 60 * 60 * 1000
        ).toISOString(),
        eventLocation: 'Crystal Hall',
        eventCity: 'Udaipur',
        eventState: 'Rajasthan',
        budgetMinor: 400_000,
        requirements: 'Reception banquet & sound.',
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
          title: 'Reception Package',
          serviceRequirements: 'Banquet + catering.',
          requiredAdvanceMinor: 100_000,
          cancellationPolicy: CancellationPolicyType.MODERATE,
          items: [
            { title: 'Hall Rental', quantity: 1, unitPriceMinor: 300_000 },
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
        paidAmountMinor: 300_000,
        remainingBalanceMinor: 0,
      },
    });
    const completeRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/confirm-completion`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(completeRes.status, 200);

    // Consumer opens dispute -> 201
    const disputeRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/disputes`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
        body: JSON.stringify({
          category: 'POOR_QUALITY',
          summary: 'Air conditioning failed during dinner service',
          description:
            'The main banquet hall AC stopped working for 3 hours during peak dinner.',
          disputedAmountMinor: 150_000,
        }),
      }
    );
    assert.equal(disputeRes.status, 201);
    const disputeId = (
      (await disputeRes.json()) as { data: { id: string } }
    ).data.id;

    // Outsider cannot read or submit evidence -> 403
    const outsiderReadRes = await fetch(
      `${baseUrl}/api/v1/disputes/${disputeId}`,
      { headers: { Cookie: outsiderCookie } }
    );
    assert.equal(outsiderReadRes.status, 403);

    // Consumer and vendor submit evidence -> 201
    const ev1Res = await fetch(
      `${baseUrl}/api/v1/disputes/${disputeId}/evidence`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
        body: JSON.stringify({
          note: 'Attached thermostat photos and guest complaints.',
          attachments: [
            { url: 'https://example.com/photo1.jpg', label: 'Thermostat' },
          ],
        }),
      }
    );
    assert.equal(ev1Res.status, 201);

    const ev2Res = await fetch(
      `${baseUrl}/api/v1/disputes/${disputeId}/evidence`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
        body: JSON.stringify({
          note: 'Backup generator kicked in within 20 minutes.',
        }),
      }
    );
    assert.equal(ev2Res.status, 201);

    // Settlement initiation MUST be blocked while dispute is active -> 409
    const blockedSettleRes = await fetch(
      `${baseUrl}/api/v1/admin/settlements`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          vendorId,
          idempotencyKey: `blocked-stl-${runId}`,
        }),
      }
    );
    assert.equal(blockedSettleRes.status, 409);

    // Admin resolves dispute in favor of consumer with earning reversal -> 200
    const resolveDisputeRes = await fetch(
      `${baseUrl}/api/v1/admin/disputes/${disputeId}/resolve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          status: DisputeStatus.RESOLVED_FAVOR_CONSUMER,
          resolutionNotes: 'Verified AC outage; earning reversed for consumer refund.',
          outcomeAction: 'EARNING_REVERSED',
          reverseAvailableVendorEarning: true,
        }),
      }
    );
    assert.equal(resolveDisputeRes.status, 200);

    const earningAfter = await prisma.vendorEarning.findUnique({
      where: { bookingId },
    });
    assert.equal(earningAfter?.status, VendorEarningStatus.REVERSED);

    // 3. Admin issues SUSPENSION penalty -> suspended vendor appeals -> admin approves & auto-reinstates!
    const suspendRes = await fetch(
      `${baseUrl}/api/v1/admin/vendors/${vendorId}/penalties`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          penaltyType: VendorPenaltyType.SUSPENSION,
          reason: 'Repeated quality complaints under review',
        }),
      }
    );
    assert.equal(suspendRes.status, 201);
    const penaltyId = (
      (await suspendRes.json()) as { data: { penalty: { id: string } } }
    ).data.penalty.id;

    const appealRes = await fetch(`${baseUrl}/api/v1/vendors/me/appeals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
      body: JSON.stringify({
        penaltyId,
        reason: 'HVAC contractor replaced compressor and provided maintenance SLA.',
        supportingNotes: 'Service report #HVAC-991 verified.',
      }),
    });
    assert.equal(appealRes.status, 201);
    const appealId = ((await appealRes.json()) as { data: { id: string } }).data
      .id;

    const reviewAppealRes = await fetch(
      `${baseUrl}/api/v1/admin/appeals/${appealId}/review`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          status: AppealStatus.APPROVED,
          decisionNotes: 'HVAC repair certificate verified; suspension lifted.',
        }),
      }
    );
    assert.equal(reviewAppealRes.status, 200);

    const vendorAfter = await prisma.vendor.findUnique({
      where: { id: vendorId },
      select: { operationalStatus: true },
    });
    assert.equal(
      vendorAfter?.operationalStatus,
      VendorOperationalStatus.ACTIVE
    );

    const swaggerRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(swaggerRes.status, 200);
    const swagger = (await swaggerRes.json()) as {
      paths: Record<string, unknown>;
    };
    assert.ok(swagger.paths['/reports']);
    assert.ok(swagger.paths['/disputes/me']);
    assert.ok(swagger.paths['/vendors/me/appeals']);
  });
});
