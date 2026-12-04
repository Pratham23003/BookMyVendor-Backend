import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  Role,
  VendorOperationalStatus,
  VendorVerificationStatus,
} from '../src/generated/prisma/enums.js';

const runId = `p85_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
let consumerCookie = '';
let vendorCookie = '';
let adminCookie = '';
let vendorId = '';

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
  const cookie = loginRes.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');
  return { userId, cookie };
}

describe('Phase 8.5 — Dashboard APIs Integration Tests', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });

    const consumer = await signupAndLogin('consumer');
    consumerCookie = consumer.cookie;

    const vendorUser = await signupAndLogin('vendor', [Role.VENDOR]);
    vendorCookie = vendorUser.cookie;

    const vendor = await prisma.vendor.create({
      data: {
        ownerId: vendorUser.userId,
        businessName: `Dash Studio ${runId}`,
        slug: `dash-studio-${runId}`,
        description: 'Dashboard integration test studio.',
        contactEmail: `${runId}_studio@example.test`,
        phoneNumber: '+91 9876543210',
        addressLine: '101 Mall Road',
        city: 'Ludhiana',
        state: 'Punjab',
        postalCode: '141001',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        isPublished: true,
        phoneVerified: true,
      },
    });
    vendorId = vendor.id;

    const admin = await signupAndLogin('admin', [Role.ADMIN]);
    adminCookie = admin.cookie;
  });

  after(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    if (server?.listening) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('enforces authentication and role-based access on dashboard endpoints', async () => {
    assert.equal((await fetch(`${baseUrl}/api/v1/dashboards/consumer`)).status, 401);
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/dashboards/vendor`, { headers: { Cookie: consumerCookie } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/dashboards/admin`, { headers: { Cookie: consumerCookie } })).status,
      403
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/v1/dashboards/admin`, { headers: { Cookie: vendorCookie } })).status,
      403
    );
  });

  it('returns accurate consumer, vendor, and admin dashboard aggregations', async () => {
    const cRes = await fetch(`${baseUrl}/api/v1/dashboards/consumer`, {
      headers: { Cookie: consumerCookie },
    });
    assert.equal(cRes.status, 200);
    const cBody = (await cRes.json()) as {
      data: {
        counts: { activeEnquiries: number; savedVendorsCount: number };
        paymentObligations: { totalAwaitingAdvanceMinor: number };
        recent: { upcomingBookings: unknown[] };
      };
    };
    assert.equal(typeof cBody.data.counts.activeEnquiries, 'number');
    assert.equal(typeof cBody.data.paymentObligations.totalAwaitingAdvanceMinor, 'number');
    assert.ok(Array.isArray(cBody.data.recent.upcomingBookings));

    const vRes = await fetch(`${baseUrl}/api/v1/dashboards/vendor`, {
      headers: { Cookie: vendorCookie },
    });
    assert.equal(vRes.status, 200);
    const vBody = (await vRes.json()) as {
      data: {
        profile: { id: string; completenessPercent: number };
        earningsSummary: { netAmountMinor: number };
        restrictions: { totalRankingPenalty: number };
      };
    };
    assert.equal(vBody.data.profile.id, vendorId);
    assert.ok(vBody.data.profile.completenessPercent >= 25);
    assert.equal(typeof vBody.data.earningsSummary.netAmountMinor, 'number');
    assert.equal(vBody.data.restrictions.totalRankingPenalty, 0);

    const aRes = await fetch(`${baseUrl}/api/v1/dashboards/admin`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(aRes.status, 200);
    const aBody = (await aRes.json()) as {
      data: {
        users: { total: number };
        vendors: { total: number; published: number };
        verificationStorageUsage: { globalLimitBytes: number };
      };
    };
    assert.ok(aBody.data.users.total >= 3);
    assert.ok(aBody.data.vendors.total >= 1);
    assert.ok(aBody.data.verificationStorageUsage.globalLimitBytes > 0);
  });
});
