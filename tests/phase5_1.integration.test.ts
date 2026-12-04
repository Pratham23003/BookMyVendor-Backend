import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  Role,
  VendorOperationalStatus,
  VendorPenaltyType,
  VendorVerificationStatus,
} from '../src/generated/prisma/enums.js';

const runId = `p51_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdEnquiryIds: string[] = [];

let categoryId = '';
let eligibleVendorId = '';
let eligibleServiceId = '';
let otherVendorId = '';
let otherServiceId = '';
let restrictedVendorId = '';

let consumerCookie = '';
let consumerUserId = '';
let otherConsumerCookie = '';
let vendorOwnerCookie = '';
let vendorOwnerId = '';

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

describe('Phase 5.1 — Consumer Enquiries Integration Tests', () => {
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
        name: `Enquiry Test Category ${runId}`,
        slug: `${runId}-cat`,
        isActive: true,
      },
    });
    categoryId = category.id;
    createdCategoryIds.push(category.id);

    const consumerAuth = await signupAndLogin('consumer');
    consumerUserId = consumerAuth.userId;
    consumerCookie = consumerAuth.cookie;

    const otherConsumerAuth = await signupAndLogin('other_consumer');
    otherConsumerCookie = otherConsumerAuth.cookie;

    const vendorOwnerAuth = await signupAndLogin('vendor_owner', [Role.VENDOR]);
    vendorOwnerId = vendorOwnerAuth.userId;
    vendorOwnerCookie = vendorOwnerAuth.cookie;

    const eligibleVendor = await prisma.vendor.create({
      data: {
        ownerId: vendorOwnerId,
        businessName: `Enquiry Vendor ${runId}`,
        slug: `${runId}-eligible-vendor`,
        description: 'Eligible vendor for enquiry tests',
        contactEmail: `${runId}-v1@example.test`,
        phoneNumber: '+919999900101',
        addressLine: '10 Mall Road',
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
              categoryId,
              name: 'Wedding Photography',
              description: 'Full event photography',
              startingPriceMinor: 3500000,
              isActive: true,
            },
          ],
        },
      },
      include: { services: true },
    });
    eligibleVendorId = eligibleVendor.id;
    eligibleServiceId = eligibleVendor.services[0]!.id;

    // Second vendor for cross-vendor service mismatch check
    const otherVendorOwner = await signupAndLogin('other_vendor', [Role.VENDOR]);
    const otherVendor = await prisma.vendor.create({
      data: {
        ownerId: otherVendorOwner.userId,
        businessName: `Other Vendor ${runId}`,
        slug: `${runId}-other-vendor`,
        description: 'Another vendor',
        contactEmail: `${runId}-v2@example.test`,
        phoneNumber: '+919999900102',
        addressLine: '20 Link Road',
        city: 'Chandigarh',
        state: 'Chandigarh',
        postalCode: '160001',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId,
              name: 'Other Service',
              description: 'Belongs to other vendor',
              startingPriceMinor: 2000000,
              isActive: true,
            },
          ],
        },
      },
      include: { services: true },
    });
    otherVendorId = otherVendor.id;
    otherServiceId = otherVendor.services[0]!.id;

    // Restricted vendor with active BOOKING_RESTRICTION
    const restrictedOwner = await signupAndLogin('restricted_vendor', [
      Role.VENDOR,
    ]);
    const restrictedVendor = await prisma.vendor.create({
      data: {
        ownerId: restrictedOwner.userId,
        businessName: `Restricted Vendor ${runId}`,
        slug: `${runId}-restricted-vendor`,
        description: 'Booking restricted vendor',
        contactEmail: `${runId}-v3@example.test`,
        phoneNumber: '+919999900103',
        addressLine: '30 Test Ave',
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
              categoryId,
              name: 'Restricted Service',
              description: 'Cannot accept new enquiries',
              startingPriceMinor: 2500000,
              isActive: true,
            },
          ],
        },
        penalties: {
          create: [
            {
              penaltyType: VendorPenaltyType.BOOKING_RESTRICTION,
              reason: 'Restricted for testing',
              issuedById: consumerUserId,
            },
          ],
        },
      },
    });
    restrictedVendorId = restrictedVendor.id;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    }
    if (createdEnquiryIds.length > 0) {
      await prisma.conversation.deleteMany({
        where: { enquiryId: { in: createdEnquiryIds } },
      });
      await prisma.enquiry.deleteMany({
        where: { id: { in: createdEnquiryIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.conversation.deleteMany({
        where: { consumerId: { in: createdUserIds } },
      });
      await prisma.enquiry.deleteMany({
        where: { consumerId: { in: createdUserIds } },
      });
      await prisma.vendorPenalty.deleteMany({
        where: { issuedById: { in: createdUserIds } },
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
  });

  it('blocks unauthenticated, self-enquiry, restricted vendor, and invalid service relationship', async () => {
    const startAt = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
    const basePayload = {
      vendorId: eligibleVendorId,
      serviceId: eligibleServiceId,
      eventType: 'Wedding',
      eventStartAt: startAt,
      eventLocation: 'Grand Lawn',
      eventCity: 'Ludhiana',
      eventState: 'Punjab',
      requirements: 'Full day photography and candid highlights.',
      budgetMinor: 3500000,
    };

    // Unauthenticated -> 401
    const unauth = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(basePayload),
    });
    assert.equal(unauth.status, 401);

    // Self-enquiry -> 403
    const selfRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: vendorOwnerCookie,
      },
      body: JSON.stringify(basePayload),
    });
    assert.equal(selfRes.status, 403);

    // Restricted vendor -> 403
    const restrictedRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: consumerCookie,
      },
      body: JSON.stringify({
        ...basePayload,
        vendorId: restrictedVendorId,
        serviceId: undefined,
      }),
    });
    assert.equal(restrictedRes.status, 403);

    // Service belonging to another vendor -> 400
    const mismatchRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: consumerCookie,
      },
      body: JSON.stringify({
        ...basePayload,
        vendorId: eligibleVendorId,
        serviceId: otherServiceId,
      }),
    });
    assert.equal(mismatchRes.status, 400);
    assert.ok(otherVendorId.length > 0);
  });

  it('creates enquiry, prevents duplicates, enforces participant-only access, and handles decline/cancel/close', async () => {
    const start1 = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const payload1 = {
      vendorId: eligibleVendorId,
      serviceId: eligibleServiceId,
      eventType: 'Engagement',
      eventStartAt: start1,
      eventLocation: 'Palace Hall',
      eventCity: 'Ludhiana',
      eventState: 'Punjab',
      requirements: 'Need evening coverage for engagement ceremony.',
      budgetMinor: 3000000,
    };

    const createRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: consumerCookie,
      },
      body: JSON.stringify(payload1),
    });
    assert.equal(createRes.status, 201);
    const createBody = (await createRes.json()) as {
      data: { id: string; status: string; vendor: Record<string, unknown> };
    };
    const enquiry1Id = createBody.data.id;
    createdEnquiryIds.push(enquiry1Id);
    assert.equal(createBody.data.status, 'OPEN');
    assert.equal('ownerId' in createBody.data.vendor, false);

    // Duplicate active enquiry -> 409
    const dupRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: consumerCookie,
      },
      body: JSON.stringify(payload1),
    });
    assert.equal(dupRes.status, 409);

    // Cross-user access blocked -> 403
    const crossGet = await fetch(`${baseUrl}/api/v1/enquiries/${enquiry1Id}`, {
      headers: { Cookie: otherConsumerCookie },
    });
    assert.equal(crossGet.status, 403);

    const crossCancel = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiry1Id}/cancel`,
      { method: 'POST', headers: { Cookie: otherConsumerCookie } }
    );
    assert.equal(crossCancel.status, 403);

    // Consumer & vendor listings work
    const myEnquiries = await fetch(`${baseUrl}/api/v1/enquiries/me`, {
      headers: { Cookie: consumerCookie },
    });
    assert.equal(myEnquiries.status, 200);

    const vendorEnquiries = await fetch(
      `${baseUrl}/api/v1/vendors/me/enquiries`,
      { headers: { Cookie: vendorOwnerCookie } }
    );
    assert.equal(vendorEnquiries.status, 200);

    // Vendor declines enquiry1 -> 200 (DECLINED), further cancel -> 409
    const declineRes = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiry1Id}/decline`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: vendorOwnerCookie,
        },
        body: JSON.stringify({ reason: 'Already committed for that evening' }),
      }
    );
    assert.equal(declineRes.status, 200);
    const declineBody = (await declineRes.json()) as {
      data: { status: string; declineReason: string };
    };
    assert.equal(declineBody.data.status, 'DECLINED');
    assert.equal(
      declineBody.data.declineReason,
      'Already committed for that evening'
    );

    const cancelAfterDecline = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiry1Id}/cancel`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(cancelAfterDecline.status, 409);

    // Consumer creates enquiry2 & cancels it
    const start2 = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString();
    const create2 = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: consumerCookie,
      },
      body: JSON.stringify({ ...payload1, eventStartAt: start2 }),
    });
    assert.equal(create2.status, 201);
    const enquiry2Id = ((await create2.json()) as { data: { id: string } }).data
      .id;
    createdEnquiryIds.push(enquiry2Id);

    const cancel2 = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiry2Id}/cancel`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: consumerCookie,
        },
        body: JSON.stringify({ reason: 'Dates changed' }),
      }
    );
    assert.equal(cancel2.status, 200);
    assert.equal(
      ((await cancel2.json()) as { data: { status: string } }).data.status,
      'CANCELLED'
    );

    // Consumer creates enquiry3, vendor gets suspended, historical enquiry remains accessible & can be closed
    const start3 = new Date(Date.now() + 25 * 24 * 60 * 60 * 1000).toISOString();
    const create3 = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: consumerCookie,
      },
      body: JSON.stringify({ ...payload1, eventStartAt: start3 }),
    });
    assert.equal(create3.status, 201);
    const enquiry3Id = ((await create3.json()) as { data: { id: string } }).data
      .id;
    createdEnquiryIds.push(enquiry3Id);

    await prisma.vendor.update({
      where: { id: eligibleVendorId },
      data: { operationalStatus: VendorOperationalStatus.SUSPENDED, isPublished: false },
    });

    const historicalGet = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiry3Id}`,
      { headers: { Cookie: consumerCookie } }
    );
    assert.equal(historicalGet.status, 200);

    const closeRes = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiry3Id}/close`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(closeRes.status, 200);
    assert.equal(
      ((await closeRes.json()) as { data: { status: string } }).data.status,
      'CLOSED'
    );

    // Verify Swagger spec includes enquiry endpoints
    const swaggerRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(swaggerRes.status, 200);
    const swagger = (await swaggerRes.json()) as { paths: Record<string, unknown> };
    assert.ok('/enquiries' in swagger.paths);
    assert.ok('/enquiries/me' in swagger.paths);
    assert.ok('/enquiries/{enquiryId}' in swagger.paths);
    assert.ok('/vendors/me/enquiries' in swagger.paths);
  });
});
