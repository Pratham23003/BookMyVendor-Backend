import { prisma } from '../../config/database.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  EnquiryStatus,
  VendorPenaltyType,
} from '../../generated/prisma/enums.js';
import { buildActivePenaltyWhere } from '../discovery/discovery.repository.js';

const CONVERSATION_SEND_BLOCKING_PENALTIES: VendorPenaltyType[] = [
  VendorPenaltyType.PERMANENT_BAN,
  VendorPenaltyType.SUSPENSION,
  VendorPenaltyType.BOOKING_RESTRICTION,
];

const conversationDetailSelect = {
  id: true,
  enquiryId: true,
  consumerId: true,
  vendorId: true,
  lastMessageAt: true,
  lastMessagePreview: true,
  createdAt: true,
  updatedAt: true,
  enquiry: {
    select: {
      id: true,
      status: true,
      eventType: true,
      eventStartAt: true,
      eventCity: true,
      eventState: true,
    },
  },
  consumer: {
    select: {
      id: true,
      name: true,
      image: true,
    },
  },
  vendor: {
    select: {
      id: true,
      ownerId: true,
      businessName: true,
      slug: true,
      logoUrl: true,
      operationalStatus: true,
      owner: {
        select: {
          status: true,
        },
      },
      penalties: {
        where: {
          ...buildActivePenaltyWhere(),
          penaltyType: { in: CONVERSATION_SEND_BLOCKING_PENALTIES },
        },
        select: { id: true, penaltyType: true },
      },
    },
  },
  readStates: {
    select: {
      userId: true,
      lastReadAt: true,
      lastReadMessageId: true,
    },
  },
} satisfies Prisma.ConversationSelect;

const messageSelect = {
  id: true,
  conversationId: true,
  senderId: true,
  clientMessageId: true,
  body: true,
  createdAt: true,
  sender: {
    select: {
      id: true,
      name: true,
      image: true,
    },
  },
} satisfies Prisma.MessageSelect;

export const messagingRepository = {
  async findConversationById(conversationId: string) {
    return prisma.conversation.findUnique({
      where: { id: conversationId },
      select: conversationDetailSelect,
    });
  },

  async findConversationByEnquiryId(enquiryId: string) {
    return prisma.conversation.findUnique({
      where: { enquiryId },
      select: conversationDetailSelect,
    });
  },

  async listConversationsForUser(
    userId: string,
    options: { role: 'all' | 'consumer' | 'vendor'; skip: number; take: number }
  ) {
    let where: Prisma.ConversationWhereInput;
    if (options.role === 'consumer') {
      where = { consumerId: userId };
    } else if (options.role === 'vendor') {
      where = { vendor: { ownerId: userId } };
    } else {
      where = {
        OR: [{ consumerId: userId }, { vendor: { ownerId: userId } }],
      };
    }

    const [totalItems, items] = await prisma.$transaction([
      prisma.conversation.count({ where }),
      prisma.conversation.findMany({
        where,
        orderBy: [
          { lastMessageAt: { sort: 'desc', nulls: 'last' } },
          { createdAt: 'desc' },
          { id: 'desc' },
        ],
        skip: options.skip,
        take: options.take,
        select: conversationDetailSelect,
      }),
    ]);

    return { totalItems, items };
  },

  async countUnreadMessages(
    conversationId: string,
    userId: string,
    lastReadAt?: Date | null,
    lastReadMessageId?: string | null
  ) {
    if (!lastReadAt) {
      return prisma.message.count({
        where: {
          conversationId,
          senderId: { not: userId },
        },
      });
    }

    return prisma.message.count({
      where: {
        conversationId,
        senderId: { not: userId },
        OR: [
          { createdAt: { gt: lastReadAt } },
          ...(lastReadMessageId
            ? [
                {
                  createdAt: lastReadAt,
                  id: { gt: lastReadMessageId },
                },
              ]
            : []),
        ],
      },
    });
  },

  async findMessageByIdInConversation(conversationId: string, messageId: string) {
    return prisma.message.findFirst({
      where: { id: messageId, conversationId },
      select: { id: true, createdAt: true },
    });
  },

  async listMessages(
    conversationId: string,
    options: {
      skip: number;
      take: number;
      order: 'asc' | 'desc';
      afterAnchor?: { id: string; createdAt: Date };
    }
  ) {
    const where: Prisma.MessageWhereInput = {
      conversationId,
      ...(options.afterAnchor
        ? {
            OR: [
              { createdAt: { gt: options.afterAnchor.createdAt } },
              {
                createdAt: options.afterAnchor.createdAt,
                id: { gt: options.afterAnchor.id },
              },
            ],
          }
        : {}),
    };

    const [totalItems, items] = await prisma.$transaction([
      prisma.message.count({ where }),
      prisma.message.findMany({
        where,
        orderBy: [
          { createdAt: options.order },
          { id: options.order },
        ],
        skip: options.afterAnchor ? 0 : options.skip,
        take: options.take,
        select: messageSelect,
      }),
    ]);

    return { totalItems, items };
  },

  async createMessageTx(params: {
    conversationId: string;
    enquiryId: string;
    currentEnquiryStatus: EnquiryStatus;
    senderId: string;
    body: string;
    clientMessageId?: string;
  }) {
    if (params.clientMessageId) {
      const existing = await prisma.message.findUnique({
        where: {
          conversationId_senderId_clientMessageId: {
            conversationId: params.conversationId,
            senderId: params.senderId,
            clientMessageId: params.clientMessageId,
          },
        },
        select: messageSelect,
      });
      if (existing) {
        return { message: existing, duplicate: true };
      }
    }

    try {
      return await prisma.$transaction(async (tx) => {
        const message = await tx.message.create({
          data: {
            conversationId: params.conversationId,
            senderId: params.senderId,
            body: params.body,
            clientMessageId: params.clientMessageId ?? null,
          },
          select: messageSelect,
        });

        await tx.conversation.update({
          where: { id: params.conversationId },
          data: {
            lastMessageAt: message.createdAt,
            lastMessagePreview: params.body.slice(0, 160),
          },
        });

        if (params.currentEnquiryStatus === EnquiryStatus.OPEN) {
          await tx.enquiry.updateMany({
            where: {
              id: params.enquiryId,
              status: EnquiryStatus.OPEN,
            },
            data: {
              status: EnquiryStatus.IN_DISCUSSION,
            },
          });
        }

        await tx.conversationReadState.upsert({
          where: {
            conversationId_userId: {
              conversationId: params.conversationId,
              userId: params.senderId,
            },
          },
          update: {
            lastReadAt: message.createdAt,
            lastReadMessageId: message.id,
          },
          create: {
            conversationId: params.conversationId,
            userId: params.senderId,
            lastReadAt: message.createdAt,
            lastReadMessageId: message.id,
          },
        });

        return { message, duplicate: false };
      });
    } catch (error) {
      if (
        params.clientMessageId &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await prisma.message.findUniqueOrThrow({
          where: {
            conversationId_senderId_clientMessageId: {
              conversationId: params.conversationId,
              senderId: params.senderId,
              clientMessageId: params.clientMessageId,
            },
          },
          select: messageSelect,
        });
        return { message: existing, duplicate: true };
      }
      throw error;
    }
  },

  async markRead(conversationId: string, userId: string) {
    const latest = await prisma.message.findFirst({
      where: { conversationId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, createdAt: true },
    });

    const lastReadAt = latest?.createdAt ?? new Date();
    const lastReadMessageId = latest?.id ?? null;

    return prisma.conversationReadState.upsert({
      where: {
        conversationId_userId: {
          conversationId,
          userId,
        },
      },
      update: {
        lastReadAt,
        lastReadMessageId,
      },
      create: {
        conversationId,
        userId,
        lastReadAt,
        lastReadMessageId,
      },
      select: {
        conversationId: true,
        userId: true,
        lastReadAt: true,
        lastReadMessageId: true,
      },
    });
  },
};
