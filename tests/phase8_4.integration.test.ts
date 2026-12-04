import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { io as ioClient, type Socket } from 'socket.io-client';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  NotificationCategory,
  Role,
  VendorOperationalStatus,
  VendorVerificationStatus,
} from '../src/generated/prisma/enums.js';
import { closeSocketServer, initSocketServer } from '../src/realtime/socket.js';

const runId = `p84_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdEnquiryIds: string[] = [];

let vendorId = '';
let serviceId = '';
let consumerUserId = '';
let vendorUserId = '';
let adminUserId = '';
let consumerCookie = '';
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

describe('Phase 8.4 — Notifications Integration Tests (REST + Socket.IO)', () => {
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
    const vendorOwner = await signupAndLogin('vendor', [Role.VENDOR]);
    const admin = await signupAndLogin('admin', [Role.ADMIN]);

    consumerUserId = consumer.userId;
    vendorUserId = vendorOwner.userId;
    adminUserId = admin.userId;
    consumerCookie = consumer.cookie;
    vendorCookie = vendorOwner.cookie;
    adminCookie = admin.cookie;

    const category = await prisma.category.create({
      data: {
        name: `Music ${runId}`,
        slug: `music-${runId}`,
        isActive: true,
      },
    });
    createdCategoryIds.push(category.id);

    const vendor = await prisma.vendor.create({
      data: {
        ownerId: vendorOwner.userId,
        businessName: `Symphony ${runId}`,
        slug: `symphony-${runId}`,
        description: 'Live string quartet & wedding band.',
        contactEmail: `symphony_${runId}@example.test`,
        phoneNumber: '+919999901101',
        addressLine: '202 Harmony Lane',
        city: 'Delhi',
        state: 'Delhi',
        postalCode: '110001',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: category.id,
              name: 'Live Band',
              description: '3-hour live evening set',
              startingPriceMinor: 120_000,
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
      await closeSocketServer();

      if (createdEnquiryIds.length > 0) {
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
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }
  });

  it('delivers real-time notifications on domain events, manages inbox/read state & preferences, and supports admin broadcast', async () => {
    const socket: Socket = ioClient(baseUrl, {
      extraHeaders: {
        Cookie: vendorCookie,
        Origin: 'http://localhost:5000',
      },
      transports: ['websocket'],
    });

    try {
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', () => resolve());
        socket.once('connect_error', (err) => reject(err));
      });

      const notificationPromise = new Promise<{
        notification: { id: string; type: string; category: string };
        unreadCount: number;
      }>((resolve) => {
        socket.once('notification:new', (payload) => resolve(payload));
      });

      // Trigger domain event: consumer creates enquiry -> vendor receives real-time ENQUIRY_CREATED notification
      const enqRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
        body: JSON.stringify({
          vendorId,
          serviceId,
          eventType: 'Sangeet Night',
          eventStartAt: new Date(
            Date.now() + 12 * 24 * 60 * 60 * 1000
          ).toISOString(),
          eventLocation: 'Lotus Courtyard',
          eventCity: 'Delhi',
          eventState: 'Delhi',
          budgetMinor: 150_000,
          requirements: 'Live acoustic band for evening sangeet.',
        }),
      });
      assert.equal(enqRes.status, 201);
      createdEnquiryIds.push(
        ((await enqRes.json()) as { data: { id: string } }).data.id
      );

      const pushed = await notificationPromise;
      assert.equal(pushed.notification.type, 'ENQUIRY_CREATED');
      assert.equal(pushed.notification.category, NotificationCategory.ENQUIRY);
      assert.equal(pushed.unreadCount, 1);

      // List vendor notifications & check unread count
      const listRes = await fetch(`${baseUrl}/api/v1/notifications`, {
        headers: { Cookie: vendorCookie },
      });
      assert.equal(listRes.status, 200);
      const listData = (
        (await listRes.json()) as {
          data: {
            items: Array<{ id: string; isRead: boolean }>;
            unreadCount: number;
          };
        }
      ).data;
      assert.equal(listData.items.length, 1);
      assert.equal(listData.unreadCount, 1);

      // IDOR check: consumer cannot mark vendor's notification read -> 403
      const idorRes = await fetch(
        `${baseUrl}/api/v1/notifications/${pushed.notification.id}/read`,
        { method: 'POST', headers: { Cookie: consumerCookie } }
      );
      assert.equal(idorRes.status, 403);

      // Vendor marks notification read -> unreadCount drops to 0
      const readRes = await fetch(
        `${baseUrl}/api/v1/notifications/${pushed.notification.id}/read`,
        { method: 'POST', headers: { Cookie: vendorCookie } }
      );
      assert.equal(readRes.status, 200);
      const badgeRes = await fetch(
        `${baseUrl}/api/v1/notifications/unread-count`,
        { headers: { Cookie: vendorCookie } }
      );
      const badgeData = (
        (await badgeRes.json()) as { data: { unreadCount: number } }
      ).data;
      assert.equal(badgeData.unreadCount, 0);

      // Consumer disables SYSTEM in-app notifications; admin broadcasts to both consumer & vendor -> only vendor receives in-app!
      const prefRes = await fetch(
        `${baseUrl}/api/v1/notifications/preferences`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Cookie: consumerCookie },
          body: JSON.stringify({
            preferences: [
              {
                category: NotificationCategory.SYSTEM,
                inAppEnabled: false,
                emailEnabled: false,
              },
            ],
          }),
        }
      );
      assert.equal(prefRes.status, 200);

      const broadcastRes = await fetch(
        `${baseUrl}/api/v1/admin/notifications/broadcast`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({
            userIds: [consumerUserId, vendorUserId],
            category: NotificationCategory.SYSTEM,
            title: 'Platform Policy Update',
            body: 'Updated settlement calendar is now live.',
          }),
        }
      );
      assert.equal(broadcastRes.status, 201);
      const broadcastData = (
        (await broadcastRes.json()) as {
          data: { targetCount: number; deliveredCount: number };
        }
      ).data;
      assert.equal(broadcastData.targetCount, 2);
      assert.equal(broadcastData.deliveredCount, 1);

      // Mark all read clears vendor's unread badge
      const readAllRes = await fetch(
        `${baseUrl}/api/v1/notifications/read-all`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: vendorCookie },
          body: JSON.stringify({}),
        }
      );
      assert.equal(readAllRes.status, 200);
      const readAllData = (
        (await readAllRes.json()) as { data: { unreadCount: number } }
      ).data;
      assert.equal(readAllData.unreadCount, 0);

      const swaggerRes = await fetch(`${baseUrl}/api-docs.json`);
      assert.equal(swaggerRes.status, 200);
      const swagger = (await swaggerRes.json()) as {
        paths: Record<string, unknown>;
      };
      assert.ok(swagger.paths['/notifications']);
      assert.ok(swagger.paths['/notifications/preferences']);
    } finally {
      socket.disconnect();
    }
  });
});
