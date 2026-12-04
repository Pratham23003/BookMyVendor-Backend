import { z } from 'zod';

export const MESSAGING_LIMITS = {
  maxMessageLength: 2000,
  maxClientMessageIdLength: 100,
  defaultPageLimit: 20,
  maxPageLimit: 100,
} as const;

export const conversationIdParamSchema = z.object({
  conversationId: z.string().uuid('Invalid conversationId format'),
});

export const listConversationsQuerySchema = z.object({
  role: z.enum(['all', 'consumer', 'vendor']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(50)
    .default(MESSAGING_LIMITS.defaultPageLimit),
});

export const listMessagesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MESSAGING_LIMITS.maxPageLimit)
    .default(MESSAGING_LIMITS.defaultPageLimit),
  order: z.enum(['asc', 'desc']).default('asc'),
  afterId: z.string().uuid('Invalid afterId format').optional(),
});

export const sendMessageBodySchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Message body cannot be empty')
    .max(
      MESSAGING_LIMITS.maxMessageLength,
      `Message body cannot exceed ${MESSAGING_LIMITS.maxMessageLength} characters`
    ),
  clientMessageId: z
    .string()
    .trim()
    .min(1)
    .max(MESSAGING_LIMITS.maxClientMessageIdLength)
    .optional(),
});

export const socketRoomPayloadSchema = z.object({
  conversationId: z.string().uuid('Invalid conversationId format'),
});

export const socketSendMessagePayloadSchema = z.object({
  conversationId: z.string().uuid('Invalid conversationId format'),
  body: z
    .string()
    .trim()
    .min(1, 'Message body cannot be empty')
    .max(MESSAGING_LIMITS.maxMessageLength),
  clientMessageId: z
    .string()
    .trim()
    .min(1)
    .max(MESSAGING_LIMITS.maxClientMessageIdLength)
    .optional(),
});

export type ListConversationsQuery = z.infer<
  typeof listConversationsQuerySchema
>;
export type ListMessagesQuery = z.infer<typeof listMessagesQuerySchema>;
export type SendMessageInput = z.infer<typeof sendMessageBodySchema>;
