import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { trustedOrigins } from '../config/env.js';
import { logger } from '../config/logger.js';
import { authenticateNodeHeaders } from '../middlewares/auth.middleware.js';
import { messagingService } from '../modules/messaging/messaging.service.js';
import {
  socketRoomPayloadSchema,
  socketSendMessagePayloadSchema,
} from '../modules/messaging/messaging.validator.js';
import type { AuthenticatedContext } from '../types/express.js';
import { ApiError } from '../utils/ApiError.js';

let ioInstance: SocketIOServer | null = null;

function conversationRoom(conversationId: string): string {
  return `conversation:${conversationId}`;
}

function userRoom(userId: string): string {
  return `user:${userId}`;
}

export function emitToConversationRoom(
  conversationId: string,
  event: string,
  payload: unknown
): void {
  if (!ioInstance) {
    return;
  }
  ioInstance.to(conversationRoom(conversationId)).emit(event, payload);
}

export function emitToUserRoom(
  userId: string,
  event: string,
  payload: unknown
): void {
  if (!ioInstance) {
    return;
  }
  ioInstance.to(userRoom(userId)).emit(event, payload);
}

export async function closeSocketServer(): Promise<void> {
  if (!ioInstance) {
    return;
  }
  const current = ioInstance;
  ioInstance = null;
  await new Promise<void>((resolve) => {
    current.close(() => resolve());
  });
}

function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) {
    return true;
  }
  return trustedOrigins.includes(origin);
}

type AckFn = (response: Record<string, unknown>) => void;

function sendAck(ack: unknown, payload: Record<string, unknown>): void {
  if (typeof ack === 'function') {
    (ack as AckFn)(payload);
  }
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin(origin, callback) {
        if (isOriginAllowed(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Untrusted WebSocket origin'));
      },
      credentials: true,
    },
    maxHttpBufferSize: 64 * 1024, // 64 KB cap
  });

  io.use(async (socket, next) => {
    try {
      const origin = socket.handshake.headers.origin;
      if (!isOriginAllowed(origin)) {
        next(new Error('Untrusted origin'));
        return;
      }

      const authContext = await authenticateNodeHeaders(
        socket.handshake.headers
      );
      (socket.data as { auth?: AuthenticatedContext }).auth = authContext;
      next();
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : 'Socket authentication failed';
      next(new Error(message));
    }
  });

  io.on('connection', (socket: Socket) => {
    const authContext = (socket.data as { auth?: AuthenticatedContext }).auth;
    if (!authContext) {
      socket.disconnect(true);
      return;
    }

    void socket.join(userRoom(authContext.user.id));

    const messageTimestamps: number[] = [];

    function checkRateLimit(): boolean {
      const now = Date.now();
      while (
        messageTimestamps.length > 0 &&
        now - messageTimestamps[0]! > 10_000
      ) {
        messageTimestamps.shift();
      }
      if (messageTimestamps.length >= 20) {
        return false;
      }
      messageTimestamps.push(now);
      return true;
    }

    async function assertActiveSession(): Promise<AuthenticatedContext> {
      if (authContext!.session.expiresAt.getTime() <= Date.now()) {
        socket.disconnect(true);
        throw ApiError.unauthorized('Session expired');
      }
      try {
        return await authenticateNodeHeaders(socket.handshake.headers);
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.statusCode === 401 || error.statusCode === 403)
        ) {
          socket.disconnect(true);
        }
        throw error;
      }
    }

    socket.on('conversation:join', async (rawPayload, ack) => {
      try {
        const freshAuth = await assertActiveSession();
        const { conversationId } = socketRoomPayloadSchema.parse(rawPayload);
        await messagingService.assertParticipantAccess(
          freshAuth.user.id,
          conversationId
        );
        await socket.join(conversationRoom(conversationId));
        sendAck(ack, { ok: true, conversationId });
      } catch (error) {
        sendAck(ack, {
          ok: false,
          error:
            error instanceof Error ? error.message : 'Unable to join room',
        });
      }
    });

    socket.on('conversation:leave', async (rawPayload, ack) => {
      try {
        const { conversationId } = socketRoomPayloadSchema.parse(rawPayload);
        await socket.leave(conversationRoom(conversationId));
        sendAck(ack, { ok: true, conversationId });
      } catch (error) {
        sendAck(ack, {
          ok: false,
          error:
            error instanceof Error ? error.message : 'Unable to leave room',
        });
      }
    });

    socket.on('message:send', async (rawPayload, ack) => {
      try {
        if (!checkRateLimit()) {
          sendAck(ack, {
            ok: false,
            error: 'Rate limit exceeded. Slow down message sending.',
          });
          return;
        }

        const freshAuth = await assertActiveSession();
        const payload = socketSendMessagePayloadSchema.parse(rawPayload);

        // Persist message to PostgreSQL BEFORE broadcasting
        const result = await messagingService.sendMessage(
          freshAuth.user.id,
          payload.conversationId,
          {
            body: payload.body,
            ...(payload.clientMessageId
              ? { clientMessageId: payload.clientMessageId }
              : {}),
          }
        );

        if (!result.duplicate) {
          io.to(conversationRoom(payload.conversationId)).emit(
            'message:new',
            result.message
          );
        }

        sendAck(ack, {
          ok: true,
          duplicate: result.duplicate,
          data: result.message,
        });
      } catch (error) {
        sendAck(ack, {
          ok: false,
          error:
            error instanceof Error ? error.message : 'Failed to send message',
        });
      }
    });

    socket.on('conversation:read', async (rawPayload, ack) => {
      try {
        const freshAuth = await assertActiveSession();
        const { conversationId } = socketRoomPayloadSchema.parse(rawPayload);
        const readState = await messagingService.markConversationRead(
          freshAuth.user.id,
          conversationId
        );

        io.to(conversationRoom(conversationId)).emit('conversation:read', {
          conversationId: readState.conversationId,
          userId: readState.userId,
          lastReadAt: readState.lastReadAt,
          lastReadMessageId: readState.lastReadMessageId,
        });

        sendAck(ack, { ok: true, data: readState });
      } catch (error) {
        sendAck(ack, {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : 'Failed to mark conversation read',
        });
      }
    });

    socket.on('typing:start', (rawPayload) => {
      const parsed = socketRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const room = conversationRoom(parsed.data.conversationId);
      if (!socket.rooms.has(room)) return;

      socket.to(room).emit('typing:start', {
        conversationId: parsed.data.conversationId,
        userId: authContext.user.id,
        name: authContext.user.name,
      });
    });

    socket.on('typing:stop', (rawPayload) => {
      const parsed = socketRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const room = conversationRoom(parsed.data.conversationId);
      if (!socket.rooms.has(room)) return;

      socket.to(room).emit('typing:stop', {
        conversationId: parsed.data.conversationId,
        userId: authContext.user.id,
      });
    });

    socket.on('error', (err) => {
      logger.warn('Socket connection error', {
        userId: authContext.user.id,
        error: err.message,
      });
    });
  });

  ioInstance = io;
  return io;
}
