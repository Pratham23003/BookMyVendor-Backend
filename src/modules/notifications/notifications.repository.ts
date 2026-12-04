import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { NotificationCategory } from '../../generated/prisma/enums.js';
import type { ListNotificationsQuery } from './notifications.validator.js';

type DbClient = Prisma.TransactionClient | typeof prisma;

export const notificationsRepository = {
  async findById(notificationId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    return client.notification.findUnique({
      where: { id: notificationId },
    });
  },

  async findPreference(
    userId: string,
    category: NotificationCategory,
    tx?: DbClient
  ) {
    const client = tx ?? prisma;
    return client.notificationPreference.findUnique({
      where: {
        userId_category: {
          userId,
          category,
        },
      },
    });
  },

  async listPreferences(userId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    return client.notificationPreference.findMany({
      where: { userId },
      orderBy: { category: 'asc' },
    });
  },

  async countUnread(userId: string, tx?: DbClient) {
    const client = tx ?? prisma;
    return client.notification.count({
      where: { userId, isRead: false },
    });
  },

  async listForUser(
    userId: string,
    query: ListNotificationsQuery,
    tx?: DbClient
  ) {
    const client = tx ?? prisma;
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(query.category ? { category: query.category } : {}),
      ...(query.unreadOnly ? { isRead: false } : {}),
    };
    const skip = (query.page - 1) * query.limit;

    const [items, total, unreadCount] = await Promise.all([
      client.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      client.notification.count({ where }),
      client.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    return { items, total, unreadCount };
  },
};
