import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { io as createSocketClient, type Socket } from 'socket.io-client';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import {
  Role,
  VendorOperationalStatus,
  VendorVerificationStatus,
} from '../src/generated/prisma/enums.js';
import { closeSocketServer, initSocketServer } from '../src/realtime/socket.js';

const runId = `p52_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

let server: http.Server;
let baseUrl = '';

const createdUserIds: string[] = [];
const createdCategoryIds: string[] = [];
const createdEnquiryIds: string[] = [];

let vendorId = '';
let serviceId = '';
let enquiryId = '';
let conversationId = '';

let consumerCookie = '';
let otherCookie = '';
let vendorCookie = '';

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

function connectSocket(headers: Record<string, string>): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createSocketClient(baseUrl, {
      extraHeaders: headers,
      transports: ['websocket', 'polling'],
      reconnection: false,
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => {
      socket.close();
      reject(err);
    });
  });
}

function emitWithAck(
  socket: Socket,
  event: string,
  payload: unknown
): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res: Record<string, unknown>) => resolve(res));
  });
}

describe('Phase 5.2 — Conversations & Messaging (REST + Socket.IO) Integration Tests', () => {
  before(async () => {
    server = http.createServer(app);
    initSocketServer(server);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind ephemeral port');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const category = await prisma.category.create({
      data: {
        name: `Messaging Category ${runId}`,
        slug: `${runId}-msg-cat`,
        isActive: true,
      },
    });
    createdCategoryIds.push(category.id);

    const consumerAuth = await signupAndLogin('consumer');
    consumerCookie = consumerAuth.cookie;

    const otherAuth = await signupAndLogin('other');
    otherCookie = otherAuth.cookie;

    const vendorAuth = await signupAndLogin('vendor', [Role.VENDOR]);
    vendorCookie = vendorAuth.cookie;

    const vendor = await prisma.vendor.create({
      data: {
        ownerId: vendorAuth.userId,
        businessName: `Messaging Vendor ${runId}`,
        slug: `${runId}-msg-vendor`,
        description: 'Vendor for messaging integration tests',
        contactEmail: `${runId}-v@example.test`,
        phoneNumber: '+919999900201',
        addressLine: '55 Sector 17',
        city: 'Chandigarh',
        state: 'Chandigarh',
        postalCode: '160017',
        verificationStatus: VendorVerificationStatus.VERIFIED,
        verifiedAt: new Date(),
        isPublished: true,
        operationalStatus: VendorOperationalStatus.ACTIVE,
        services: {
          create: [
            {
              categoryId: category.id,
              name: 'Decor Package',
              description: 'Full venue decor',
              startingPriceMinor: 4000000,
              isActive: true,
            },
          ],
        },
      },
      include: { services: true },
    });
    vendorId = vendor.id;
    serviceId = vendor.services[0]!.id;

    // Create enquiry via API (auto-creates Conversation)
    const enquiryRes = await fetch(`${baseUrl}/api/v1/enquiries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: consumerCookie,
      },
      body: JSON.stringify({
        vendorId,
        serviceId,
        eventType: 'Reception',
        eventStartAt: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString(),
        eventLocation: 'Chandigarh Club',
        eventCity: 'Chandigarh',
        eventState: 'Chandigarh',
        requirements: 'Floral stage decor and entrance lighting.',
        budgetMinor: 4000000,
      }),
    });
    assert.equal(enquiryRes.status, 201);
    enquiryId = ((await enquiryRes.json()) as { data: { id: string } }).data.id;
    createdEnquiryIds.push(enquiryId);

    const convRes = await fetch(
      `${baseUrl}/api/v1/enquiries/${enquiryId}/conversation`,
      { headers: { Cookie: consumerCookie } }
    );
    assert.equal(convRes.status, 200);
    conversationId = ((await convRes.json()) as { data: { id: string } }).data
      .id;
  });

  after(async () => {
    await closeSocketServer();
    if (server && server.listening) {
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

  it('enforces participant authorization, idempotent REST messaging, unread counts, and read tracking', async () => {
    // Non-participant blocked -> 403
    const otherGet = await fetch(
      `${baseUrl}/api/v1/conversations/${conversationId}/messages`,
      { headers: { Cookie: otherCookie } }
    );
    assert.equal(otherGet.status, 403);

    const otherPost = await fetch(
      `${baseUrl}/api/v1/conversations/${conversationId}/messages`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: otherCookie,
        },
        body: JSON.stringify({ body: 'Intruder message' }),
      }
    );
    assert.equal(otherPost.status, 403);

    // Consumer sends idempotent message via REST (concurrent retries with same clientMessageId)
    const clientMsgId = `rest_${runId}_1`;
    const [m1, m2] = await Promise.all([
      fetch(`${baseUrl}/api/v1/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: consumerCookie,
        },
        body: JSON.stringify({
          body: 'Hi! Can you share stage decor options?',
          clientMessageId: clientMsgId,
        }),
      }),
      fetch(`${baseUrl}/api/v1/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: consumerCookie,
        },
        body: JSON.stringify({
          body: 'Hi! Can you share stage decor options?',
          clientMessageId: clientMsgId,
        }),
      }),
    ]);
    assert.ok(m1.status === 200 || m1.status === 201);
    assert.ok(m2.status === 200 || m2.status === 201);

    // Only 1 message persisted in DB & enquiry transitioned to IN_DISCUSSION
    const listRes = await fetch(
      `${baseUrl}/api/v1/conversations/${conversationId}/messages`,
      { headers: { Cookie: vendorCookie } }
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      data: { items: Array<{ id: string; body: string }> };
    };
    assert.equal(listBody.data.items.length, 1);

    const enquiryAfter = await prisma.enquiry.findUniqueOrThrow({
      where: { id: enquiryId },
      select: { status: true },
    });
    assert.equal(enquiryAfter.status, 'IN_DISCUSSION');

    // Vendor sees unreadCount: 1, then marks read -> unreadCount: 0
    const convsBefore = await fetch(`${baseUrl}/api/v1/conversations`, {
      headers: { Cookie: vendorCookie },
    });
    const convsBeforeBody = (await convsBefore.json()) as {
      data: { items: Array<{ id: string; unreadCount: number }> };
    };
    assert.equal(
      convsBeforeBody.data.items.find((c) => c.id === conversationId)
        ?.unreadCount,
      1
    );

    const readRes = await fetch(
      `${baseUrl}/api/v1/conversations/${conversationId}/read`,
      { method: 'POST', headers: { Cookie: vendorCookie } }
    );
    assert.equal(readRes.status, 200);

    const convsAfter = await fetch(`${baseUrl}/api/v1/conversations`, {
      headers: { Cookie: vendorCookie },
    });
    const convsAfterBody = (await convsAfter.json()) as {
      data: { items: Array<{ id: string; unreadCount: number }> };
    };
    assert.equal(
      convsAfterBody.data.items.find((c) => c.id === conversationId)
        ?.unreadCount,
      0
    );
  });

  it('authenticates Socket.IO, blocks unauthorized joins, broadcasts persisted messages, supports recovery, and enforces restrictions', async () => {
    // 1. Unauthenticated socket rejected
    await assert.rejects(() => connectSocket({ Origin: 'http://localhost:5000' }));

    // 2. Untrusted Origin rejected
    await assert.rejects(() =>
      connectSocket({
        Origin: 'https://evil.example.com',
        Cookie: consumerCookie,
      })
    );

    // 3. Authenticated unauthorized user cannot join room
    const otherSocket = await connectSocket({
      Origin: 'http://localhost:5000',
      Cookie: otherCookie,
    });
    const joinDenied = await emitWithAck(otherSocket, 'conversation:join', {
      conversationId,
    });
    assert.equal(joinDenied.ok, false);
    otherSocket.close();

    // 4. Consumer & vendor join room and exchange real-time messages
    const consumerSocket = await connectSocket({
      Origin: 'http://localhost:5000',
      Cookie: consumerCookie,
    });
    const vendorSocket = await connectSocket({
      Origin: 'http://localhost:5000',
      Cookie: vendorCookie,
    });

    const j1 = await emitWithAck(consumerSocket, 'conversation:join', {
      conversationId,
    });
    const j2 = await emitWithAck(vendorSocket, 'conversation:join', {
      conversationId,
    });
    assert.equal(j1.ok, true);
    assert.equal(j2.ok, true);

    const receivedByConsumer = new Promise<{ id: string; body: string }>(
      (resolve) => {
        consumerSocket.once('message:new', (msg: { id: string; body: string }) =>
          resolve(msg)
        );
      }
    );

    const sockMsgAck = await emitWithAck(vendorSocket, 'message:send', {
      conversationId,
      body: 'Yes! Sharing our signature floral packages now.',
      clientMessageId: `sock_${runId}_1`,
    });
    assert.equal(sockMsgAck.ok, true);
    assert.equal(sockMsgAck.duplicate, false);

    const broadcastMsg = await receivedByConsumer;
    assert.equal(
      broadcastMsg.body,
      'Yes! Sharing our signature floral packages now.'
    );

    // Duplicate retry via socket does not create a second message
    const dupAck = await emitWithAck(vendorSocket, 'message:send', {
      conversationId,
      body: 'Yes! Sharing our signature floral packages now.',
      clientMessageId: `sock_${runId}_1`,
    });
    assert.equal(dupAck.ok, true);
    assert.equal(dupAck.duplicate, true);

    // Reconnect recovery using afterId
    const allMsgsRes = await fetch(
      `${baseUrl}/api/v1/conversations/${conversationId}/messages?order=asc`,
      { headers: { Cookie: consumerCookie } }
    );
    const allMsgs = (
      (await allMsgsRes.json()) as { data: { items: Array<{ id: string }> } }
    ).data.items;
    assert.equal(allMsgs.length, 2);

    const recoveryRes = await fetch(
      `${baseUrl}/api/v1/conversations/${conversationId}/messages?afterId=${allMsgs[0]!.id}`,
      { headers: { Cookie: consumerCookie } }
    );
    assert.equal(recoveryRes.status, 200);
    const recovered = (
      (await recoveryRes.json()) as { data: { items: Array<{ id: string }> } }
    ).data.items;
    assert.equal(recovered.length, 1);
    assert.equal(recovered[0]!.id, allMsgs[1]!.id);

    // 5. Suspend vendor -> sending blocked, reading historical messages still allowed
    await prisma.vendor.update({
      where: { id: vendorId },
      data: { operationalStatus: VendorOperationalStatus.SUSPENDED },
    });

    const restrictedSendRest = await fetch(
      `${baseUrl}/api/v1/conversations/${conversationId}/messages`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: vendorCookie,
        },
        body: JSON.stringify({ body: 'Blocked while suspended' }),
      }
    );
    assert.equal(restrictedSendRest.status, 403);

    const restrictedSendSocket = await emitWithAck(
      vendorSocket,
      'message:send',
      {
        conversationId,
        body: 'Blocked socket send',
      }
    );
    assert.equal(restrictedSendSocket.ok, false);

    const historicalRead = await fetch(
      `${baseUrl}/api/v1/conversations/${conversationId}/messages`,
      { headers: { Cookie: consumerCookie } }
    );
    assert.equal(historicalRead.status, 200);

    consumerSocket.close();
    vendorSocket.close();

    // 6. Swagger spec check
    const swaggerRes = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(swaggerRes.status, 200);
    const swagger = (await swaggerRes.json()) as { paths: Record<string, unknown> };
    assert.ok('/conversations' in swagger.paths);
    assert.ok('/conversations/{conversationId}/messages' in swagger.paths);
    assert.ok('/conversations/{conversationId}/read' in swagger.paths);
    assert.ok('/enquiries/{enquiryId}/conversation' in swagger.paths);
  });
});
