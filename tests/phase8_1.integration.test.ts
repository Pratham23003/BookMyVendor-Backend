import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  BookingStatus,
  CancellationPolicyType,
  ReviewStatus,
  Role,
  VendorOperationalStatus,
  VendorVerificationStatus,
} from '../src/generated/prisma/enums.js';

const runId = `p81_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdEnquiryIds: string[] = [];

let vendorId = '';
let vendorSlug = '';
let serviceId = '';
let adminUserId = '';
let consumer1Cookie = '';
let consumer2Cookie = '';
let vendorCookie = '';
let otherVendorCookie = '';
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

async function createBookingInStatus(
  consumerCookie: string,
  targetStatus: BookingStatus
): Promise<string> {
  const enqRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
    body: JSON.stringify({
      vendorId,
      serviceId,
      eventType: 'Wedding',
      eventStartAt: new Date(
        Date.now() + 10 * 24 * 60 * 60 * 1000
      ).toISOString(),
      eventLocation: 'Heritage Courtyard',
      eventCity: 'Jaipur',
      eventState: 'Rajasthan',
      budgetMinor: 300_000,
      requirements: 'Wedding floral & stage decor.',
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
        title: 'Decor Package',
        serviceRequirements: 'Full venue decor.',
        requiredAdvanceMinor: 50_000,
        cancellationPolicy: CancellationPolicyType.MODERATE,
        items: [
          {
            title: 'Stage & Entrance',
            quantity: 1,
            unitPriceMinor: 250_000,
          },
        ],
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
    { method: 'POST', headers: { Cookie: consumerCookie } }
  );
  assert.equal(acceptRes.status, 200);
  const bookingId = (
    (await acceptRes.json()) as { data: { booking: { id: string } } }
  ).data.booking.id;

  if (targetStatus !== BookingStatus.PENDING_APPROVAL) {
    await prisma.booking.update({
      where: { id: bookingId },
      data: {
        status: targetStatus,
        ...(targetStatus === BookingStatus.COMPLETED
          ? { completedAt: new Date(), deliveredAt: new Date() }
          : {}),
      },
    });
  }

  return bookingId;
}

describe('Phase 8.1 — Reviews & Ratings Integration Tests', () => {
  before(async () => {
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind ephemeral port');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const consumer1 = await signupAndLogin('c1');
    const consumer2 = await signupAndLogin('c2');
    const vendorOwner = await signupAndLogin('v1', [Role.VENDOR]);
    const otherVendor = await signupAndLogin('v2', [Role.VENDOR]);
    const admin = await signupAndLogin('admin', [Role.ADMIN]);

    consumer1Cookie = consumer1.cookie;
    consumer2Cookie = consumer2.cookie;
    vendorCookie = vendorOwner.cookie;
    otherVendorCookie = otherVendor.cookie;
    adminCookie = admin.cookie;
    adminUserId = admin.userId;

    const category = await prisma.category.create({
      data: {
        name: `Decor ${runId}`,
        slug: `decor-${runId}`,
        isActive: true,
      },
    });
    createdCategoryIds.push(category.id);

    const vendor = await prisma.vendor.create({
      data: {
        ownerId: vendorOwner.userId,
        businessName: `Royal Decor ${runId}`,
        slug: `royal-decor-${runId}`,
        description: 'Luxury wedding decor studio',
        contactEmail: `royal_${runId}@example.test`,
        phoneNumber: '+919999900801',
        addressLine: '800 Pink City Road',
        city: 'Jaipur',
        state: 'Rajasthan',
        postalCode: '302001',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: category.id,
              name: 'Wedding Decor',
              description: 'Stage and mandap floral setup',
              startingPriceMinor: 250_000,
              isActive: true,
            },
          ],
        },
      },
      include: { services: true },
    });
    vendorId = vendor.id;
    vendorSlug = vendor.slug;
    serviceId = vendor.services[0]!.id;
  });

  after(async () => {
    try {
      if (createdEnquiryIds.length > 0) {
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

  it('restricts reviews to completed bookings, updates vendor rating aggregates, and supports consumer edits & vendor replies', async () => {
    const uncompletedBookingId = await createBookingInStatus(
      consumer1Cookie,
      BookingStatus.CONFIRMED
    );

    const earlyRes = await fetch(
      `${baseUrl}/api/v1/bookings/${uncompletedBookingId}/reviews`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumer1Cookie },
        body: JSON.stringify({
          rating: 5,
          comment: 'Trying to review before completion.',
        }),
      }
    );
    assert.equal(earlyRes.status, 409);

    const completed1Id = await createBookingInStatus(
      consumer1Cookie,
      BookingStatus.COMPLETED
    );

    const wrongConsumerRes = await fetch(
      `${baseUrl}/api/v1/bookings/${completed1Id}/reviews`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumer2Cookie },
        body: JSON.stringify({
          rating: 1,
          comment: 'Trying to review another consumer booking.',
        }),
      }
    );
    assert.equal(wrongConsumerRes.status, 403);

    const create1Res = await fetch(
      `${baseUrl}/api/v1/bookings/${completed1Id}/reviews`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumer1Cookie },
        body: JSON.stringify({
          rating: 5,
          title: 'Dream wedding setup',
          comment: 'Punctual team and gorgeous floral stage.',
        }),
      }
    );
    assert.equal(create1Res.status, 201);
    const create1Body = (await create1Res.json()) as {
      data: {
        review: { id: string; rating: number };
        vendorAggregate: { averageRating: number; reviewCount: number };
      };
    };
    assert.equal(create1Body.data.vendorAggregate.averageRating, 5);
    assert.equal(create1Body.data.vendorAggregate.reviewCount, 1);

    const dupRes = await fetch(
      `${baseUrl}/api/v1/bookings/${completed1Id}/reviews`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumer1Cookie },
        body: JSON.stringify({
          rating: 4,
          comment: 'Duplicate review attempt.',
        }),
      }
    );
    assert.equal(dupRes.status, 409);

    const completed2Id = await createBookingInStatus(
      consumer2Cookie,
      BookingStatus.COMPLETED
    );
    const create2Res = await fetch(
      `${baseUrl}/api/v1/bookings/${completed2Id}/reviews`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumer2Cookie },
        body: JSON.stringify({
          rating: 3,
          comment: 'Good overall, minor delay in lighting.',
        }),
      }
    );
    assert.equal(create2Res.status, 201);
    const review2Id = (
      (await create2Res.json()) as { data: { review: { id: string } } }
    ).data.review.id;

    // Update review2 from 3 -> 4 => averageRating becomes (5+4)/2 = 4.5
    const editRes = await fetch(`${baseUrl}/api/v1/reviews/${review2Id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: consumer2Cookie },
      body: JSON.stringify({ rating: 4 }),
    });
    assert.equal(editRes.status, 200);
    const editBody = (await editRes.json()) as {
      data: {
        vendorAggregate: { averageRating: number; reviewCount: number };
      };
    };
    assert.equal(editBody.data.vendorAggregate.averageRating, 4.5);
    assert.equal(editBody.data.vendorAggregate.reviewCount, 2);

    // Unrelated vendor cannot reply -> 403
    const badReplyRes = await fetch(
      `${baseUrl}/api/v1/reviews/${review2Id}/reply`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: otherVendorCookie,
        },
        body: JSON.stringify({ reply: 'Not my review!' }),
      }
    );
    assert.equal(badReplyRes.status, 403);

    // Owner vendor replies -> 200
    const replyRes = await fetch(
      `${baseUrl}/api/v1/reviews/${review2Id}/reply`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
        body: JSON.stringify({
          reply: 'Thank you for the feedback, glad we resolved it!',
        }),
      }
    );
    assert.equal(replyRes.status, 200);

    // Public vendor profile and public reviews endpoint expose aggregates and never consumer email
    const publicProfileRes = await fetch(
      `${baseUrl}/api/v1/vendors/${vendorSlug}`
    );
    assert.equal(publicProfileRes.status, 200);
    const profileData = (
      (await publicProfileRes.json()) as {
        data: { averageRating: number; reviewCount: number };
      }
    ).data;
    assert.equal(profileData.averageRating, 4.5);
    assert.equal(profileData.reviewCount, 2);

    const publicReviewsRes = await fetch(
      `${baseUrl}/api/v1/vendors/${vendorSlug}/reviews`
    );
    assert.equal(publicReviewsRes.status, 200);
    const publicReviews = (
      (await publicReviewsRes.json()) as {
        data: {
          summary: { averageRating: number; reviewCount: number };
          items: Array<{ consumer: Record<string, unknown> }>;
        };
      }
    ).data;
    assert.equal(publicReviews.summary.averageRating, 4.5);
    assert.equal(publicReviews.summary.reviewCount, 2);
    assert.equal(publicReviews.items.length, 2);
    assert.equal('email' in publicReviews.items[0]!.consumer, false);

    // Admin moderates review2 to HIDDEN -> averageRating reverts to 5, reviewCount 1
    const hideRes = await fetch(
      `${baseUrl}/api/v1/admin/reviews/${review2Id}/moderate`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          status: ReviewStatus.HIDDEN,
          reason: 'Temporarily hidden during policy check',
        }),
      }
    );
    assert.equal(hideRes.status, 200);
    const hideBody = (await hideRes.json()) as {
      data: {
        vendorAggregate: { averageRating: number; reviewCount: number };
      };
    };
    assert.equal(hideBody.data.vendorAggregate.averageRating, 5);
    assert.equal(hideBody.data.vendorAggregate.reviewCount, 1);

    const swaggerRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(swaggerRes.status, 200);
    const swagger = (await swaggerRes.json()) as {
      paths: Record<string, unknown>;
    };
    assert.ok(swagger.paths['/reviews/me']);
    assert.ok(swagger.paths['/vendors/{slug}/reviews']);
  });
});
