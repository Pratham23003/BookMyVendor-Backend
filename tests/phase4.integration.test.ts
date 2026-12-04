import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  AccountStatus,
  Role,
  VendorOperationalStatus,
  VendorPenaltyType,
  VendorVerificationStatus,
} from '../src/generated/prisma/enums.js';

const runId = `p4_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];

let catPhotoId = '';
let catVideoId = '';
let catPhotoSlug = '';
let catVideoSlug = '';

let eligibleVendorAId = '';
let eligibleVendorASlug = '';
let eligibleVendorAPortfolioId = '';

let eligibleVendorBId = '';
let eligibleVendorBSlug = '';

let ineligibleUnverifiedSlug = '';
let ineligibleSuspendedSlug = '';

let consumerUserId = '';
let consumerSessionToken = '';

async function createTestUser(label: string, status: AccountStatus = AccountStatus.ACTIVE) {
  const id = crypto.randomUUID();
  await prisma.user.create({
    data: {
      id,
      name: `Test ${label}`,
      email: `${runId}_${label}@example.test`,
      emailVerified: true,
      status,
      roles: {
        create: [{ role: Role.CONSUMER }],
      },
    },
  });
  createdUserIds.push(id);
  return id;
}

describe('Phase 4 — Public Vendor Discovery & Saved Vendors Integration Tests', () => {
  before(async () => {
    // Seed isolated test categories
    catPhotoSlug = `${runId}-photo`;
    catVideoSlug = `${runId}-video`;

    const catPhoto = await prisma.category.create({
      data: {
        name: `Test Photography ${runId}`,
        slug: catPhotoSlug,
        description: 'Test category',
        isActive: true,
      },
    });
    catPhotoId = catPhoto.id;
    createdCategoryIds.push(catPhoto.id);

    const catVideo = await prisma.category.create({
      data: {
        name: `Test Videography ${runId}`,
        slug: catVideoSlug,
        description: 'Test category',
        isActive: true,
      },
    });
    catVideoId = catVideo.id;
    createdCategoryIds.push(catVideo.id);

    // Consumer with Better Auth DB session for Saved Vendors tests
    consumerUserId = await createTestUser('consumer');
    consumerSessionToken = `${runId}_sess_${crypto.randomBytes(12).toString('hex')}`;
    await prisma.session.create({
      data: {
        id: crypto.randomUUID(),
        userId: consumerUserId,
        token: consumerSessionToken,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    // Vendor A: Eligible, rich profile + portfolio + 2 services across 2 categories
    const ownerA = await createTestUser('vendorA');
    eligibleVendorASlug = `${runId}-alpha-frames`;
    const vendorA = await prisma.vendor.create({
      data: {
        ownerId: ownerA,
        businessName: `Alpha Frames ${runId}`,
        slug: eligibleVendorASlug,
        description: 'Professional wedding photography and cinematic films in Ludhiana. '.repeat(2),
        contactEmail: 'private-alpha@example.test',
        phoneNumber: '+919999900001',
        addressLine: '123 Private Street',
        city: 'Ludhiana',
        state: 'Punjab',
        postalCode: '141001',
        logoUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
        logoPublicId: 'private_logo_pub_id',
        coverImageUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
        coverImagePublicId: 'private_cover_pub_id',
        phoneVerified: true,
        phoneVerifiedAt: new Date(),
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: catPhotoId,
              name: 'Candid Wedding Photography',
              description: 'Full day candid wedding coverage',
              startingPriceMinor: 5000000, // ₹50,000
              isActive: true,
            },
            {
              categoryId: catVideoId,
              name: 'Highlight Reel Video',
              description: 'Short event highlight film',
              startingPriceMinor: 1000000, // ₹10,000
              isActive: true,
            },
          ],
        },
      },
    });
    eligibleVendorAId = vendorA.id;

    const portfolioA = await prisma.portfolio.create({
      data: {
        vendorId: vendorA.id,
        title: 'Ludhiana Royal Wedding',
        description: '2-day wedding shoot',
        media: {
          create: [
            {
              publicId: `${runId}_media_1`,
              secureUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
              width: 1200,
              height: 800,
              format: 'jpg',
              sizeBytes: 120000,
              displayOrder: 0,
            },
          ],
        },
      },
    });
    eligibleVendorAPortfolioId = portfolioA.id;

    // Vendor B: Eligible, minimal profile, cheaper photography service
    const ownerB = await createTestUser('vendorB');
    eligibleVendorBSlug = `${runId}-beta-snaps`;
    const vendorB = await prisma.vendor.create({
      data: {
        ownerId: ownerB,
        businessName: `Beta Snaps ${runId}`,
        slug: eligibleVendorBSlug,
        description: 'Affordable event photography in Chandigarh',
        contactEmail: 'private-beta@example.test',
        phoneNumber: '+919999900002',
        addressLine: '456 Private Lane',
        city: 'Chandigarh',
        state: 'Chandigarh',
        postalCode: '160001',
        phoneVerified: true,
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(Date.now() - 10000),
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: catPhotoId,
              name: 'Budget Event Photography',
              description: 'Birthday and small event shoots',
              startingPriceMinor: 1500000, // ₹15,000
              isActive: true,
            },
          ],
        },
      },
    });
    eligibleVendorBId = vendorB.id;

    // Ineligible Vendor 1: UNVERIFIED
    const ownerUnverified = await createTestUser('unverified');
    ineligibleUnverifiedSlug = `${runId}-unverified-studio`;
    await prisma.vendor.create({
      data: {
        ownerId: ownerUnverified,
        businessName: `Unverified Studio ${runId}`,
        slug: ineligibleUnverifiedSlug,
        description: 'Should never appear publicly',
        contactEmail: 'unverified@example.test',
        phoneNumber: '+919999900003',
        addressLine: '789 Secret Rd',
        city: 'Ludhiana',
        state: 'Punjab',
        postalCode: '141002',
        verificationStatus: VendorVerificationStatus.UNVERIFIED,
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: catPhotoId,
              name: 'Hidden Service',
              description: 'Should not appear',
              startingPriceMinor: 1000000,
              isActive: true,
            },
          ],
        },
      },
    });

    // Ineligible Vendor 2: Active SUSPENSION penalty
    const ownerSuspended = await createTestUser('suspended');
    const adminUser = await createTestUser('admin');
    ineligibleSuspendedSlug = `${runId}-suspended-studio`;
    await prisma.vendor.create({
      data: {
        ownerId: ownerSuspended,
        businessName: `Suspended Studio ${runId}`,
        slug: ineligibleSuspendedSlug,
        description: 'Suspended via active penalty',
        contactEmail: 'suspended@example.test',
        phoneNumber: '+919999900004',
        addressLine: '101 Blocked Ave',
        city: 'Ludhiana',
        state: 'Punjab',
        postalCode: '141003',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: catPhotoId,
              name: 'Blocked Service',
              description: 'Should not appear',
              startingPriceMinor: 1000000,
              isActive: true,
            },
          ],
        },
        penalties: {
          create: [
            {
              penaltyType: VendorPenaltyType.SUSPENSION,
              reason: 'Policy violation test',
              issuedById: adminUser,
            },
          ],
        },
      },
    });

    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind ephemeral port');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    }
    if (createdUserIds.length > 0) {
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

  it('excludes ineligible vendors and never exposes private fields in public listing', async () => {
    const res = await fetch(`${baseUrl}/api/v1/vendors?q=${runId}`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      success: boolean;
      data: {
        items: Array<Record<string, unknown>>;
        pagination: { totalItems: number };
      };
    };

    assert.equal(body.success, true);
    const slugs = body.data.items.map((v) => v.slug);
    assert.ok(slugs.includes(eligibleVendorASlug));
    assert.ok(slugs.includes(eligibleVendorBSlug));
    assert.ok(!slugs.includes(ineligibleUnverifiedSlug));
    assert.ok(!slugs.includes(ineligibleSuspendedSlug));

    for (const item of body.data.items) {
      assert.equal('contactEmail' in item, false);
      assert.equal('phoneNumber' in item, false);
      assert.equal('addressLine' in item, false);
      assert.equal('postalCode' in item, false);
      assert.equal('ownerId' in item, false);
      assert.equal('logoPublicId' in item, false);
      assert.equal('coverImagePublicId' in item, false);
    }
  });

  it('applies category and price filters to the same matching service', async () => {
    // Vendor A has Photo at 50,00,000 and Video at 10,00,000.
    // Filtering categories=catPhotoSlug & maxPrice=20,00,000 must match Vendor B (15,00,000) ONLY, not Vendor A.
    const res = await fetch(
      `${baseUrl}/api/v1/vendors?categories=${catPhotoSlug}&minPrice=500000&maxPrice=2000000`
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      data: { items: Array<{ slug: string }> };
    };
    const slugs = body.data.items.map((v) => v.slug);
    assert.ok(slugs.includes(eligibleVendorBSlug));
    assert.ok(!slugs.includes(eligibleVendorASlug));
  });

  it('applies ranking penalty to recommended order and supports deterministic sorting/pagination', async () => {
    // Without penalty, Vendor A (complete profile + portfolio) outranks Vendor B in recommended
    const resBefore = await fetch(
      `${baseUrl}/api/v1/vendors?q=${runId}&sort=recommended`
    );
    const beforeBody = (await resBefore.json()) as {
      data: { items: Array<{ slug: string }> };
    };
    assert.equal(beforeBody.data.items[0]?.slug, eligibleVendorASlug);

    // Issue a large active RANKING_PENALTY on Vendor A
    const penalty = await prisma.vendorPenalty.create({
      data: {
        vendorId: eligibleVendorAId,
        penaltyType: VendorPenaltyType.RANKING_PENALTY,
        rankingPenalty: 80,
        reason: 'Test ranking demotion',
        issuedById: consumerUserId,
      },
    });

    const resAfter = await fetch(
      `${baseUrl}/api/v1/vendors?q=${runId}&sort=recommended`
    );
    const afterBody = (await resAfter.json()) as {
      data: { items: Array<{ slug: string }> };
    };
    assert.equal(afterBody.data.items[0]?.slug, eligibleVendorBSlug);

    // Clean up penalty so subsequent tests see clean state
    await prisma.vendorPenalty.delete({ where: { id: penalty.id } });

    // Pagination slice check
    const page1 = await fetch(
      `${baseUrl}/api/v1/vendors?q=${runId}&sort=name_asc&page=1&limit=1`
    );
    const p1Body = (await page1.json()) as {
      data: {
        items: Array<{ slug: string }>;
        pagination: { totalItems: number; totalPages: number; hasNextPage: boolean };
      };
    };
    assert.equal(p1Body.data.items.length, 1);
    assert.equal(p1Body.data.items[0]?.slug, eligibleVendorASlug);
    assert.equal(p1Body.data.pagination.totalItems, 2);
    assert.equal(p1Body.data.pagination.totalPages, 2);
    assert.equal(p1Body.data.pagination.hasNextPage, true);
  });

  it('serves public profile, services, portfolio, suggestions, and locations while hiding ineligible slugs', async () => {
    const profileRes = await fetch(`${baseUrl}/api/v1/vendors/${eligibleVendorASlug}`);
    assert.equal(profileRes.status, 200);

    const servicesRes = await fetch(
      `${baseUrl}/api/v1/vendors/${eligibleVendorASlug}/services`
    );
    assert.equal(servicesRes.status, 200);

    const portfolioListRes = await fetch(
      `${baseUrl}/api/v1/vendors/${eligibleVendorASlug}/portfolio`
    );
    assert.equal(portfolioListRes.status, 200);

    const portfolioItemRes = await fetch(
      `${baseUrl}/api/v1/vendors/${eligibleVendorASlug}/portfolio/${eligibleVendorAPortfolioId}`
    );
    assert.equal(portfolioItemRes.status, 200);

    const hiddenRes = await fetch(
      `${baseUrl}/api/v1/vendors/${ineligibleSuspendedSlug}`
    );
    assert.equal(hiddenRes.status, 404);

    const suggestionsRes = await fetch(
      `${baseUrl}/api/v1/vendors/suggestions?q=${runId}`
    );
    assert.equal(suggestionsRes.status, 200);

    const locationsRes = await fetch(`${baseUrl}/api/v1/vendors/locations`);
    assert.equal(locationsRes.status, 200);
  });

  it('supports concurrency-safe saved vendors and hides private info when vendor becomes unavailable', async () => {
    // Unauthenticated rejected
    const unauthRes = await fetch(`${baseUrl}/api/v1/users/me/saved-vendors`);
    assert.equal(unauthRes.status, 401);

    // Sign up & sign in via Better Auth to obtain a valid signed session cookie
    const email = `${runId}_saved_consumer@example.test`;
    const password = 'TestPassword!12345';
    const signupRes = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5000',
      },
      body: JSON.stringify({ name: 'Saved Consumer', email, password }),
    });
    assert.ok(signupRes.status === 200 || signupRes.status === 201);
    const signupData = (await signupRes.json()) as { user: { id: string } };
    createdUserIds.push(signupData.user.id);

    await prisma.user.update({
      where: { id: signupData.user.id },
      data: { emailVerified: true },
    });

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
    assert.ok(rawCookie, 'Expected Better Auth session cookie');
    const cookieHeader = rawCookie.split(';')[0] ?? '';

    // Saving an ineligible vendor returns 404
    const ineligibleVendor = await prisma.vendor.findUnique({
      where: { slug: ineligibleUnverifiedSlug },
      select: { id: true },
    });
    assert.ok(ineligibleVendor);
    const badSaveRes = await fetch(
      `${baseUrl}/api/v1/users/me/saved-vendors/${ineligibleVendor.id}`,
      { method: 'POST', headers: { Cookie: cookieHeader } }
    );
    assert.equal(badSaveRes.status, 404);

    // Concurrent duplicate saves succeed safely
    const [save1, save2] = await Promise.all([
      fetch(`${baseUrl}/api/v1/users/me/saved-vendors/${eligibleVendorBId}`, {
        method: 'POST',
        headers: { Cookie: cookieHeader },
      }),
      fetch(`${baseUrl}/api/v1/users/me/saved-vendors/${eligibleVendorBId}`, {
        method: 'POST',
        headers: { Cookie: cookieHeader },
      }),
    ]);
    assert.equal(save1.status, 201);
    assert.equal(save2.status, 201);

    // List saved vendors -> available
    const list1 = await fetch(`${baseUrl}/api/v1/users/me/saved-vendors`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(list1.status, 200);
    const list1Body = (await list1.json()) as {
      data: {
        items: Array<{
          vendorId: string;
          isAvailable: boolean;
          vendor: Record<string, unknown> | null;
        }>;
      };
    };
    assert.equal(list1Body.data.items.length, 1);
    assert.equal(list1Body.data.items[0]?.isAvailable, true);
    assert.ok(list1Body.data.items[0]?.vendor);

    // Unpublish Vendor B -> saved record preserved, isAvailable: false, vendor: null
    await prisma.vendor.update({
      where: { id: eligibleVendorBId },
      data: { isPublished: false },
    });

    const list2 = await fetch(`${baseUrl}/api/v1/users/me/saved-vendors`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(list2.status, 200);
    const list2Body = (await list2.json()) as {
      data: {
        items: Array<{
          vendorId: string;
          isAvailable: boolean;
          vendor: Record<string, unknown> | null;
        }>;
      };
    };
    assert.equal(list2Body.data.items.length, 1);
    assert.equal(list2Body.data.items[0]?.isAvailable, false);
    assert.equal(list2Body.data.items[0]?.vendor, null);

    // Restore Vendor B
    await prisma.vendor.update({
      where: { id: eligibleVendorBId },
      data: { isPublished: true },
    });

    // Delete saved vendor -> 200, second delete -> 404
    const del1 = await fetch(
      `${baseUrl}/api/v1/users/me/saved-vendors/${eligibleVendorBId}`,
      { method: 'DELETE', headers: { Cookie: cookieHeader } }
    );
    assert.equal(del1.status, 200);

    const del2 = await fetch(
      `${baseUrl}/api/v1/users/me/saved-vendors/${eligibleVendorBId}`,
      { method: 'DELETE', headers: { Cookie: cookieHeader } }
    );
    assert.equal(del2.status, 404);

    // Swagger OpenAPI JSON includes Phase 4 endpoints
    const swaggerRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(swaggerRes.status, 200);
    const swagger = (await swaggerRes.json()) as { paths: Record<string, unknown> };
    assert.ok('/vendors' in swagger.paths);
    assert.ok('/vendors/suggestions' in swagger.paths);
    assert.ok('/vendors/locations' in swagger.paths);
    assert.ok('/vendors/{slug}' in swagger.paths);
    assert.ok('/users/me/saved-vendors' in swagger.paths);
  });
});
