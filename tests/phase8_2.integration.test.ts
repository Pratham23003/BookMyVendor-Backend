import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  BookingStatus,
  CancellationPolicyType,
  Role,
  VendorOperationalStatus,
  VendorPenaltyType,
  VendorVerificationStatus,
} from '../src/generated/prisma/enums.js';

const runId = `p82_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdEnquiryIds: string[] = [];

let alphaVendorId = '';
let alphaSlug = '';
let betaVendorId = '';
let betaSlug = '';
let serviceId = '';
let adminUserId = '';
let consumerCookie = '';
let alphaVendorCookie = '';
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

describe('Phase 8.2 — Reputation & Ranking Integration Tests', () => {
  before(async () => {
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind ephemeral port');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const consumer = await signupAndLogin('consumer');
    const alphaOwner = await signupAndLogin('alpha', [Role.VENDOR]);
    const betaOwner = await signupAndLogin('beta', [Role.VENDOR]);
    const admin = await signupAndLogin('admin', [Role.ADMIN]);

    consumerCookie = consumer.cookie;
    alphaVendorCookie = alphaOwner.cookie;
    adminCookie = admin.cookie;
    adminUserId = admin.userId;

    const category = await prisma.category.create({
      data: {
        name: `Sound ${runId}`,
        slug: `sound-${runId}`,
        isActive: true,
      },
    });
    createdCategoryIds.push(category.id);

    const alpha = await prisma.vendor.create({
      data: {
        ownerId: alphaOwner.userId,
        businessName: `${runId} Sound Alpha`,
        slug: `${runId}-sound-alpha`,
        description: 'Professional event sound & lighting production crew.',
        contactEmail: `alpha_${runId}@example.test`,
        phoneNumber: '+919999900901',
        addressLine: '101 Audio Street',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: category.id,
              name: 'DJ & Sound Rig',
              description: 'Concert line array setup',
              startingPriceMinor: 150_000,
              isActive: true,
            },
          ],
        },
      },
      include: { services: true },
    });
    alphaVendorId = alpha.id;
    alphaSlug = alpha.slug;
    serviceId = alpha.services[0]!.id;

    const beta = await prisma.vendor.create({
      data: {
        ownerId: betaOwner.userId,
        businessName: `${runId} Sound Beta`,
        slug: `${runId}-sound-beta`,
        description: 'Professional event sound & lighting production crew.',
        contactEmail: `beta_${runId}@example.test`,
        phoneNumber: '+919999900902',
        addressLine: '102 Audio Street',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: category.id,
              name: 'DJ & Sound Rig',
              description: 'Concert line array setup',
              startingPriceMinor: 150_000,
              isActive: true,
            },
          ],
        },
      },
    });
    betaVendorId = beta.id;
    betaSlug = beta.slug;
  });

  after(async () => {
    try {
      if (createdEnquiryIds.length > 0) {
        await prisma.vendorEarning.deleteMany({
          where: { booking: { enquiryId: { in: createdEnquiryIds } } },
        });
        await prisma.review.deleteMany({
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

      if (alphaVendorId || betaVendorId) {
        const vIds = [alphaVendorId, betaVendorId].filter(Boolean);
        await prisma.vendorPenalty.deleteMany({
          where: { vendorId: { in: vIds } },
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

  it('recomputes reputation automatically on completion/review/penalties and ranks discovery results', async () => {
    const enqRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
      body: JSON.stringify({
        vendorId: alphaVendorId,
        serviceId,
        eventType: 'Concert',
        eventStartAt: new Date(
          Date.now() + 14 * 24 * 60 * 60 * 1000
        ).toISOString(),
        eventLocation: 'Balewadi Stadium',
        eventCity: 'Pune',
        eventState: 'Maharashtra',
        budgetMinor: 200_000,
        requirements: 'Outdoor concert sound rig.',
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
        headers: { 'Content-Type': 'application/json', Cookie: alphaVendorCookie },
        body: JSON.stringify({
          title: 'Concert Audio',
          serviceRequirements: 'Sound + lighting.',
          requiredAdvanceMinor: 50_000,
          cancellationPolicy: CancellationPolicyType.MODERATE,
          items: [
            { title: 'Audio Rig', quantity: 1, unitPriceMinor: 150_000 },
          ],
        }),
      }
    );
    assert.equal(qRes.status, 201);
    const quotationId = ((await qRes.json()) as { data: { id: string } }).data.id;

    await fetch(`${baseUrl}/api/v1/quotations/${quotationId}/send`, {
      method: 'POST',
      headers: { Cookie: alphaVendorCookie },
    });

    const acceptRes = await fetch(
      `${baseUrl}/api/v1/quotations/${quotationId}/accept`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(acceptRes.status, 200);
    const bookingId = (
      (await acceptRes.json()) as { data: { booking: { id: string } } }
    ).data.booking.id;

    // Complete booking & post 5-star review -> triggers reputation recompute automatically
    await prisma.booking.update({
      where: { id: bookingId },
      data: {
        status: BookingStatus.IN_PROGRESS,
        deliveredAt: new Date(),
      },
    });
    const completeRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/confirm-completion`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(completeRes.status, 200);

    const reviewRes = await fetch(
      `${baseUrl}/api/v1/bookings/${bookingId}/reviews`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
        body: JSON.stringify({
          rating: 5,
          comment: 'Crystal clear sound and punctual crew.',
        }),
      }
    );
    assert.equal(reviewRes.status, 201);

    // Check public & vendor reputation endpoints
    const pubRepRes = await fetch(
      `${baseUrl}/api/v1/vendors/${alphaSlug}/reputation`
    );
    assert.equal(pubRepRes.status, 200);
    const pubRep = (
      (await pubRepRes.json()) as {
        data: {
          reputationScore: number;
          reputationTier: string;
          completedBookingsCount: number;
        };
      }
    ).data;
    assert.ok(pubRep.reputationScore > 50);
    assert.equal(pubRep.completedBookingsCount, 1);

    const myRepRes = await fetch(`${baseUrl}/api/v1/vendors/me/reputation`, {
      headers: { Cookie: alphaVendorCookie },
    });
    assert.equal(myRepRes.status, 200);
    const myRep = (
      (await myRepRes.json()) as {
        data: { recentSnapshots: Array<{ id: string }> };
      }
    ).data;
    assert.ok(myRep.recentSnapshots.length >= 2);

    // Alpha should outrank cold-start Beta in recommended & top_rated discovery
    const recRes = await fetch(
      `${baseUrl}/api/v1/vendors?q=${runId}&sort=recommended`
    );
    assert.equal(recRes.status, 200);
    const recItems = (
      (await recRes.json()) as {
        data: { items: Array<{ id: string; reputationScore: number }> };
      }
    ).data.items;
    assert.equal(recItems.length, 2);
    assert.equal(recItems[0]!.id, alphaVendorId);

    const filteredRes = await fetch(
      `${baseUrl}/api/v1/vendors?q=${runId}&minRating=4.5&sort=top_rated`
    );
    assert.equal(filteredRes.status, 200);
    const filteredItems = (
      (await filteredRes.json()) as { data: { items: Array<{ id: string }> } }
    ).data.items;
    assert.equal(filteredItems.length, 1);
    assert.equal(filteredItems[0]!.id, alphaVendorId);

    // Admin issues a heavy RANKING_PENALTY -> reputation drops & Beta overtakes Alpha
    const penaltyRes = await fetch(
      `${baseUrl}/api/v1/admin/vendors/${alphaVendorId}/penalties`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          penaltyType: VendorPenaltyType.RANKING_PENALTY,
          rankingPenalty: 40,
          reason: 'Late equipment setup complaint',
        }),
      }
    );
    assert.equal(penaltyRes.status, 201);
    const penaltyId = (
      (await penaltyRes.json()) as { data: { penalty: { id: string } } }
    ).data.penalty.id;

    const penalizedRecRes = await fetch(
      `${baseUrl}/api/v1/vendors?q=${runId}&sort=recommended`
    );
    const penalizedItems = (
      (await penalizedRecRes.json()) as { data: { items: Array<{ id: string }> } }
    ).data.items;
    assert.equal(penalizedItems[0]!.id, betaVendorId);

    // Admin revokes penalty & calls explicit recompute -> Alpha rebounds
    const revokeRes = await fetch(
      `${baseUrl}/api/v1/admin/vendors/${alphaVendorId}/penalties/${penaltyId}/revoke`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ reason: 'Issue resolved' }),
      }
    );
    assert.equal(revokeRes.status, 200);

    const recomputeRes = await fetch(
      `${baseUrl}/api/v1/admin/reputation/vendors/${alphaVendorId}/recompute`,
      { method: 'POST', headers: { Cookie: adminCookie } }
    );
    assert.equal(recomputeRes.status, 200);

    const recoveredRecRes = await fetch(
      `${baseUrl}/api/v1/vendors?q=${runId}&sort=recommended`
    );
    const recoveredItems = (
      (await recoveredRecRes.json()) as { data: { items: Array<{ id: string }> } }
    ).data.items;
    assert.equal(recoveredItems[0]!.id, alphaVendorId);

    // Unused betaSlug check (sanity) + Swagger check
    const betaPubRes = await fetch(
      `${baseUrl}/api/v1/vendors/${betaSlug}/reputation`
    );
    assert.equal(betaPubRes.status, 200);

    const swaggerRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(swaggerRes.status, 200);
    const swagger = (await swaggerRes.json()) as {
      paths: Record<string, unknown>;
    };
    assert.ok(swagger.paths['/vendors/me/reputation']);
    assert.ok(swagger.paths['/vendors/{slug}/reputation']);
  });
});
