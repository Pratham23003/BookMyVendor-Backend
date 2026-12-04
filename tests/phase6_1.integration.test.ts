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

const runId = `p61_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdEnquiryIds: string[] = [];

let vendorId = '';
let serviceId = '';
let enquiryId = '';

let consumerCookie = '';
let vendorCookie = '';
let otherVendorCookie = '';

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

describe('Phase 6.1 — Customized Quotations Integration Tests', () => {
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
        name: `Quotation Category ${runId}`,
        slug: `${runId}-quote-cat`,
        isActive: true,
      },
    });
    createdCategoryIds.push(category.id);

    const consumerAuth = await signupAndLogin('consumer');
    consumerCookie = consumerAuth.cookie;

    const vendorAuth = await signupAndLogin('vendor', [Role.VENDOR]);
    vendorCookie = vendorAuth.cookie;

    const otherVendorAuth = await signupAndLogin('other_vendor', [Role.VENDOR]);
    otherVendorCookie = otherVendorAuth.cookie;

    const vendor = await prisma.vendor.create({
      data: {
        ownerId: vendorAuth.userId,
        businessName: `Quotation Studio ${runId}`,
        slug: `${runId}-quote-studio`,
        description: 'Vendor for quotation integration tests',
        contactEmail: `${runId}-v@example.test`,
        phoneNumber: '+919999900301',
        addressLine: '100 Model Town',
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
              name: 'Wedding Cinema',
              description: 'Full wedding cinematography',
              startingPriceMinor: 5000000,
              isActive: true,
            },
          ],
        },
      },
      include: { services: true },
    });
    vendorId = vendor.id;
    serviceId = vendor.services[0]!.id;

    const enquiryRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: consumerCookie,
      },
      body: JSON.stringify({
        vendorId,
        serviceId,
        eventType: 'Wedding',
        eventStartAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        eventLocation: 'Imperial Lawn',
        eventCity: 'Ludhiana',
        eventState: 'Punjab',
        requirements: '2-day wedding cinematography and drone highlights.',
        budgetMinor: 6000000,
      }),
    });
    assert.equal(enquiryRes.status, 201);
    enquiryId = ((await enquiryRes.json()) as { data: { id: string } }).data.id;
    createdEnquiryIds.push(enquiryId);
  });

  after(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    }
    if (createdEnquiryIds.length > 0) {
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

  it('enforces backend totals, authorization, immutable sent terms, revisions, and expiry', async () => {
    const payload = {
      title: 'Wedding Cinematography Package',
      serviceRequirements: '2-day coverage with 4K highlight reel and drone.',
      items: [
        { title: 'Main Cinematography', quantity: 2, unitPriceMinor: 2000000 },
        { title: 'Drone Coverage', quantity: 1, unitPriceMinor: 1000000 },
      ],
      discountMinor: 200000,
      requiredAdvanceMinor: 1200000,
      cancellationPolicy: CancellationPolicyType.MODERATE,
      validityHours: 48,
      // Attempt to spoof totalAmountMinor -> ignored/not trusted by backend
      totalAmountMinor: 100,
    };

    // Consumer & unrelated vendor blocked -> 403
    const consumerCreate = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiryId}/quotations`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: consumerCookie,
        },
        body: JSON.stringify(payload),
      }
    );
    assert.equal(consumerCreate.status, 403);

    const otherVendorCreate = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiryId}/quotations`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: otherVendorCookie,
        },
        body: JSON.stringify(payload),
      }
    );
    assert.equal(otherVendorCreate.status, 403);

    // Target vendor creates DRAFT -> 201 with backend-computed totals
    const createRes = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiryId}/quotations`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: vendorCookie,
        },
        body: JSON.stringify(payload),
      }
    );
    assert.equal(createRes.status, 201);
    const q1 = (
      (await createRes.json()) as {
        data: {
          id: string;
          status: string;
          subtotalMinor: number;
          totalAmountMinor: number;
          remainingBalanceMinor: number;
          revisionNumber: number;
        };
      }
    ).data;
    assert.equal(q1.status, 'DRAFT');
    assert.equal(q1.revisionNumber, 1);
    assert.equal(q1.subtotalMinor, 5000000);
    assert.equal(q1.totalAmountMinor, 4800000);
    assert.equal(q1.remainingBalanceMinor, 3600000);

    // Update DRAFT discount -> totals recalculated
    const patchDraft = await fetch(`${baseUrl}/api/v1/quotations/${q1.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: vendorCookie,
      },
      body: JSON.stringify({ discountMinor: 300000 }),
    });
    assert.equal(patchDraft.status, 200);
    const patched = (
      (await patchDraft.json()) as { data: { totalAmountMinor: number } }
    ).data;
    assert.equal(patched.totalAmountMinor, 4700000);

    // Send DRAFT -> SENT
    const sendRes = await fetch(`${baseUrl}/api/v1/quotations/${q1.id}/send`, {
      method: 'POST',
      headers: { Cookie: vendorCookie },
    });
    assert.equal(sendRes.status, 200);
    const sentQ1 = (
      (await sendRes.json()) as {
        data: { status: string; expiresAt: string };
      }
    ).data;
    assert.equal(sentQ1.status, 'SENT');
    assert.ok(sentQ1.expiresAt);

    // Editing a SENT quotation must be rejected -> 409
    const editSent = await fetch(`${baseUrl}/api/v1/quotations/${q1.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: vendorCookie,
      },
      body: JSON.stringify({ title: 'Silent Edit Attempt' }),
    });
    assert.equal(editSent.status, 409);

    // Revise SENT quotation -> v1 becomes SUPERSEDED, v2 becomes SENT
    const reviseRes = await fetch(
      `${baseUrl}/api/v1/quotations/${q1.id}/revise`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: vendorCookie,
        },
        body: JSON.stringify({
          discountMinor: 500000,
          sendImmediately: true,
        }),
      }
    );
    assert.equal(reviseRes.status, 201);
    const q2 = (
      (await reviseRes.json()) as {
        data: {
          id: string;
          status: string;
          revisionNumber: number;
          parentQuotationId: string;
          totalAmountMinor: number;
        };
      }
    ).data;
    assert.equal(q2.status, 'SENT');
    assert.equal(q2.revisionNumber, 2);
    assert.equal(q2.parentQuotationId, q1.id);
    assert.equal(q2.totalAmountMinor, 4500000);

    // Superseded v1 cannot be accepted -> 409, and v1 historical total stays 4700000
    const acceptV1 = await fetch(`${baseUrl}/api/v1/quotations/${q1.id}/accept`, {
      method: 'POST',
      headers: { Cookie: consumerCookie },
    });
    assert.equal(acceptV1.status, 409);
    const v1Snapshot = (
      (await (
        await fetch(`${baseUrl}/api/v1/quotations/${q1.id}`, {
          headers: { Cookie: consumerCookie },
        })
      ).json()) as { data: { status: string; totalAmountMinor: number } }
    ).data;
    assert.equal(v1Snapshot.status, 'SUPERSEDED');
    assert.equal(v1Snapshot.totalAmountMinor, 4700000);

    // Expiry enforcement: force expiresAt into past and verify accept -> 409 EXPIRED
    await prisma.quotation.update({
      where: { id: q2.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const acceptExpired = await fetch(
      `${baseUrl}/api/v1/quotations/${q2.id}/accept`,
      { method: 'POST', headers: { Cookie: consumerCookie } }
    );
    assert.equal(acceptExpired.status, 409);

    const q2AfterExpiry = (
      (await (
        await fetch(`${baseUrl}/api/v1/quotations/${q2.id}`, {
          headers: { Cookie: consumerCookie },
        })
      ).json()) as { data: { status: string } }
    ).data;
    assert.equal(q2AfterExpiry.status, 'EXPIRED');
  });

  it('handles concurrent accept vs withdraw safely and supports reject + Swagger docs', async () => {
    // Revise expired v2 into v3 (sent immediately) and test concurrent accept vs withdraw
    const existingListRes = await fetch(
      `${baseUrl}/api/v1/quotations/me?enquiryId=${enquiryId}`,
      { headers: { Cookie: vendorCookie } }
    );
    assert.equal(existingListRes.status, 200);
    const existingList = (
      (await existingListRes.json()) as {
        data: { items: Array<{ id: string; revisionNumber: number }> };
      }
    ).data.items;
    const latest = existingList.sort(
      (a, b) => b.revisionNumber - a.revisionNumber
    )[0]!;

    const v3Res = await fetch(
      `${baseUrl}/api/v1/quotations/${latest.id}/revise`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: vendorCookie,
        },
        body: JSON.stringify({ sendImmediately: true }),
      }
    );
    assert.equal(v3Res.status, 201);
    const v3Id = ((await v3Res.json()) as { data: { id: string } }).data.id;

    // Consumer rejects v3 -> REJECTED
    const rejectRes = await fetch(
      `${baseUrl}/api/v1/quotations/${v3Id}/reject`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: consumerCookie,
        },
        body: JSON.stringify({ reason: 'Please include raw footage' }),
      }
    );
    assert.equal(rejectRes.status, 200);

    // Revise v3 into v4 (SENT) and race concurrent accept vs withdraw
    const v4Res = await fetch(`${baseUrl}/api/v1/quotations/${v3Id}/revise`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: vendorCookie,
      },
      body: JSON.stringify({
        serviceRequirements: 'Includes raw footage + 4K highlight reel.',
        sendImmediately: true,
      }),
    });
    assert.equal(v4Res.status, 201);
    const v4Id = ((await v4Res.json()) as { data: { id: string } }).data.id;

    const [acceptRes, withdrawRes] = await Promise.all([
      fetch(`${baseUrl}/api/v1/quotations/${v4Id}/accept`, {
        method: 'POST',
        headers: { Cookie: consumerCookie },
      }),
      fetch(`${baseUrl}/api/v1/quotations/${v4Id}/withdraw`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: vendorCookie,
        },
        body: JSON.stringify({ reason: 'Testing race condition' }),
      }),
    ]);

    const statuses = [acceptRes.status, withdrawRes.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);

    // Swagger spec check
    const swaggerRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(swaggerRes.status, 200);
    const swagger = (await swaggerRes.json()) as { paths: Record<string, unknown> };
    assert.ok('/enquiries/{enquiryId}/quotations' in swagger.paths);
    assert.ok('/quotations/me' in swagger.paths);
    assert.ok('/quotations/{quotationId}' in swagger.paths);
    assert.ok('/quotations/{quotationId}/accept' in swagger.paths);
  });
});
