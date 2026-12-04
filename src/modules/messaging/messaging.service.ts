import {
  AccountStatus,
  EnquiryStatus,
  VendorOperationalStatus,
} from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import { messagingRepository } from './messaging.repository.js';
import type {
  ListConversationsQuery,
  ListMessagesQuery,
  SendMessageInput,
} from './messaging.validator.js';

const NON_MESSAGING_ENQUIRY_STATUSES: EnquiryStatus[] = [
  EnquiryStatus.DECLINED,
  EnquiryStatus.CLOSED,
  EnquiryStatus.CANCELLED,
];

function assertParticipant(
  conversation: {
    consumerId: string;
    vendor: { ownerId: string };
  },
  userId: string
): 'consumer' | 'vendor' {
  if (conversation.consumerId === userId) {
    return 'consumer';
  }
  if (conversation.vendor.ownerId === userId) {
    return 'vendor';
  }
  throw ApiError.forbidden('You do not have access to this conversation');
}

function sanitizeConversation(
  conversation: NonNullable<
    Awaited<ReturnType<typeof messagingRepository.findConversationById>>
  >,
  unreadCount: number
) {
  const {
    ownerId: _ownerId,
    owner: _owner,
    penalties: _penalties,
    operationalStatus: _opStatus,
    ...publicVendor
  } = conversation.vendor;

  return {
    id: conversation.id,
    enquiryId: conversation.enquiryId,
    consumerId: conversation.consumerId,
    vendorId: conversation.vendorId,
    lastMessageAt: conversation.lastMessageAt,
    lastMessagePreview: conversation.lastMessagePreview,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    unreadCount,
    enquiry: conversation.enquiry,
    consumer: conversation.consumer,
    vendor: publicVendor,
  };
}

export const messagingService = {
  async listConversations(userId: string, query: ListConversationsQuery) {
    const skip = (query.page - 1) * query.limit;
    const { totalItems, items } =
      await messagingRepository.listConversationsForUser(userId, {
        role: query.role,
        skip,
        take: query.limit,
      });

    const formatted = await Promise.all(
      items.map(async (conv) => {
        const myReadState = conv.readStates.find((r) => r.userId === userId);
        const unreadCount = await messagingRepository.countUnreadMessages(
          conv.id,
          userId,
          myReadState?.lastReadAt,
          myReadState?.lastReadMessageId
        );
        return sanitizeConversation(conv, unreadCount);
      })
    );

    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / query.limit);
    return {
      items: formatted,
      pagination: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1 && totalPages > 0,
      },
    };
  },

  async assertParticipantAccess(userId: string, conversationId: string) {
    const conversation = await messagingRepository.findConversationById(
      conversationId
    );
    if (!conversation) {
      throw ApiError.notFound('Conversation not found');
    }
    const role = assertParticipant(conversation, userId);
    return { conversation, role };
  },

  async getConversationById(userId: string, conversationId: string) {
    const { conversation } = await this.assertParticipantAccess(
      userId,
      conversationId
    );
    const myReadState = conversation.readStates.find(
      (r) => r.userId === userId
    );
    const unreadCount = await messagingRepository.countUnreadMessages(
      conversation.id,
      userId,
      myReadState?.lastReadAt,
      myReadState?.lastReadMessageId
    );
    return sanitizeConversation(conversation, unreadCount);
  },

  async getConversationByEnquiryId(userId: string, enquiryId: string) {
    const conversation = await messagingRepository.findConversationByEnquiryId(
      enquiryId
    );
    if (!conversation) {
      throw ApiError.notFound('Conversation not found for this enquiry');
    }
    assertParticipant(conversation, userId);
    const myReadState = conversation.readStates.find(
      (r) => r.userId === userId
    );
    const unreadCount = await messagingRepository.countUnreadMessages(
      conversation.id,
      userId,
      myReadState?.lastReadAt,
      myReadState?.lastReadMessageId
    );
    return sanitizeConversation(conversation, unreadCount);
  },

  async listMessages(
    userId: string,
    conversationId: string,
    query: ListMessagesQuery
  ) {
    await this.assertParticipantAccess(userId, conversationId);

    let afterAnchor: { id: string; createdAt: Date } | undefined;
    if (query.afterId) {
      const anchor = await messagingRepository.findMessageByIdInConversation(
        conversationId,
        query.afterId
      );
      if (!anchor) {
        throw ApiError.badRequest(
          'afterId does not belong to this conversation'
        );
      }
      afterAnchor = anchor;
    }

    const skip = (query.page - 1) * query.limit;
    const { totalItems, items } = await messagingRepository.listMessages(
      conversationId,
      {
        skip,
        take: query.limit,
        order: query.afterId ? 'asc' : query.order,
        ...(afterAnchor ? { afterAnchor } : {}),
      }
    );

    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / query.limit);
    return {
      items,
      pagination: {
        page: query.afterId ? 1 : query.page,
        limit: query.limit,
        totalItems,
        totalPages,
        hasNextPage: !query.afterId && query.page < totalPages,
        hasPrevPage: !query.afterId && query.page > 1 && totalPages > 0,
      },
    };
  },

  async sendMessage(
    userId: string,
    conversationId: string,
    input: SendMessageInput
  ) {
    const { conversation } = await this.assertParticipantAccess(
      userId,
      conversationId
    );

    if (NON_MESSAGING_ENQUIRY_STATUSES.includes(conversation.enquiry.status)) {
      throw ApiError.conflict(
        `Cannot send messages when enquiry status is ${conversation.enquiry.status}`
      );
    }

    // Enforce vendor restrictions while preserving read access to historical messages
    if (
      conversation.vendor.operationalStatus !==
        VendorOperationalStatus.ACTIVE ||
      conversation.vendor.owner.status !== AccountStatus.ACTIVE ||
      conversation.vendor.penalties.length > 0
    ) {
      throw ApiError.forbidden(
        'Messaging is currently restricted for this vendor conversation'
      );
    }

    const result = await messagingRepository.createMessageTx({
      conversationId: conversation.id,
      enquiryId: conversation.enquiry.id,
      currentEnquiryStatus: conversation.enquiry.status,
      senderId: userId,
      body: input.body,
      ...(input.clientMessageId
        ? { clientMessageId: input.clientMessageId }
        : {}),
    });

    return result;
  },

  async markConversationRead(userId: string, conversationId: string) {
    await this.assertParticipantAccess(userId, conversationId);
    return messagingRepository.markRead(conversationId, userId);
  },
};
