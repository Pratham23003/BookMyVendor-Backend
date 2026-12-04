import type { Request, Response } from 'express';
import { emitToConversationRoom } from '../../realtime/socket.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { enquiryIdParamSchema } from '../enquiries/enquiries.validator.js';
import { messagingService } from './messaging.service.js';
import {
  conversationIdParamSchema,
  listConversationsQuerySchema,
  listMessagesQuerySchema,
  sendMessageBodySchema,
} from './messaging.validator.js';

export async function listConversations(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const query = listConversationsQuerySchema.parse(req.query);
  const result = await messagingService.listConversations(
    req.auth.user.id,
    query
  );
  sendSuccess(res, {
    message: 'Conversations retrieved successfully',
    data: result,
  });
}

export async function getConversationById(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { conversationId } = conversationIdParamSchema.parse(req.params);
  const conversation = await messagingService.getConversationById(
    req.auth.user.id,
    conversationId
  );
  sendSuccess(res, {
    message: 'Conversation retrieved successfully',
    data: conversation,
  });
}

export async function getConversationByEnquiry(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { enquiryId } = enquiryIdParamSchema.parse(req.params);
  const conversation = await messagingService.getConversationByEnquiryId(
    req.auth.user.id,
    enquiryId
  );
  sendSuccess(res, {
    message: 'Conversation retrieved successfully',
    data: conversation,
  });
}

export async function listConversationMessages(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { conversationId } = conversationIdParamSchema.parse(req.params);
  const query = listMessagesQuerySchema.parse(req.query);
  const result = await messagingService.listMessages(
    req.auth.user.id,
    conversationId,
    query
  );
  sendSuccess(res, {
    message: 'Messages retrieved successfully',
    data: result,
  });
}

export async function sendConversationMessage(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { conversationId } = conversationIdParamSchema.parse(req.params);
  const input = sendMessageBodySchema.parse(req.body);

  const result = await messagingService.sendMessage(
    req.auth.user.id,
    conversationId,
    input
  );

  if (!result.duplicate) {
    emitToConversationRoom(conversationId, 'message:new', result.message);
  }

  sendSuccess(res, {
    statusCode: result.duplicate ? 200 : 201,
    message: result.duplicate
      ? 'Duplicate message ignored (idempotent return)'
      : 'Message sent successfully',
    data: result.message,
  });
}

export async function markConversationAsRead(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { conversationId } = conversationIdParamSchema.parse(req.params);
  const readState = await messagingService.markConversationRead(
    req.auth.user.id,
    conversationId
  );

  emitToConversationRoom(conversationId, 'conversation:read', {
    conversationId: readState.conversationId,
    userId: readState.userId,
    lastReadAt: readState.lastReadAt,
    lastReadMessageId: readState.lastReadMessageId,
  });

  sendSuccess(res, {
    message: 'Conversation marked as read',
    data: readState,
  });
}
