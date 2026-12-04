import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  getConversationById,
  listConversationMessages,
  listConversations,
  markConversationAsRead,
  sendConversationMessage,
} from './messaging.controller.js';
import {
  conversationIdParamSchema,
  listConversationsQuerySchema,
  listMessagesQuerySchema,
  sendMessageBodySchema,
} from './messaging.validator.js';

const messageSendRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many messages sent. Please slow down.',
    errors: [],
  },
});

const messagingRouter = Router();

/**
 * @openapi
 * /conversations:
 *   get:
 *     tags:
 *       - Messaging
 *     summary: List authenticated user's conversations with unread counts and latest preview
 *     parameters:
 *       - in: query
 *         name: role
 *         schema:
 *           type: string
 *           enum: [all, consumer, vendor]
 *           default: all
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 50, default: 20 }
 *     responses:
 *       200:
 *         description: Conversations retrieved successfully
 */
messagingRouter.get(
  '/',
  requireAuth,
  validateRequest({ query: listConversationsQuerySchema }),
  listConversations
);

/**
 * @openapi
 * /conversations/{conversationId}:
 *   get:
 *     tags:
 *       - Messaging
 *     summary: Get a conversation by ID for an authorized participant
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Conversation retrieved successfully
 *       403:
 *         description: Access denied
 *       404:
 *         description: Conversation not found
 */
messagingRouter.get(
  '/:conversationId',
  requireAuth,
  validateRequest({ params: conversationIdParamSchema }),
  getConversationById
);

/**
 * @openapi
 * /conversations/{conversationId}/messages:
 *   get:
 *     tags:
 *       - Messaging
 *     summary: List paginated message history (supports afterId for reconnect recovery)
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
 *       - in: query
 *         name: order
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: asc
 *       - in: query
 *         name: afterId
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Messages retrieved successfully
 *       403:
 *         description: Access denied
 */
messagingRouter.get(
  '/:conversationId/messages',
  requireAuth,
  validateRequest({
    params: conversationIdParamSchema,
    query: listMessagesQuerySchema,
  }),
  listConversationMessages
);

/**
 * @openapi
 * /conversations/{conversationId}/messages:
 *   post:
 *     tags:
 *       - Messaging
 *     summary: Send a text message in a conversation (idempotent via clientMessageId)
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Message sent successfully
 *       200:
 *         description: Duplicate clientMessageId ignored (idempotent return)
 *       403:
 *         description: Access denied or vendor restricted
 *       409:
 *         description: Enquiry is closed/declined/cancelled
 */
messagingRouter.post(
  '/:conversationId/messages',
  requireAuth,
  messageSendRateLimiter,
  validateRequest({
    params: conversationIdParamSchema,
    body: sendMessageBodySchema,
  }),
  sendConversationMessage
);

/**
 * @openapi
 * /conversations/{conversationId}/read:
 *   post:
 *     tags:
 *       - Messaging
 *     summary: Mark a conversation as read for the authenticated participant
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Conversation marked as read
 *       403:
 *         description: Access denied
 */
messagingRouter.post(
  '/:conversationId/read',
  requireAuth,
  validateRequest({ params: conversationIdParamSchema }),
  markConversationAsRead
);

export { messagingRouter };
