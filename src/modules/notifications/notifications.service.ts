import { prisma } from '../../config/database.js';
import { logger } from '../../config/logger.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  AccountStatus,
  NotificationCategory,
} from '../../generated/prisma/enums.js';
import { emitToUserRoom } from '../../realtime/socket.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendTransactionalEmail } from '../../utils/email.js';
import { auditService } from '../audit/audit.service.js';
import { notificationsRepository } from './notifications.repository.js';
import {
  getDefaultCategoryPreference,
  mergeNotificationPreferences,
  type NotificationCategoryName,
} from './notifications.utils.js';
import type {
  AdminBroadcastInput,
  ListNotificationsQuery,
  MarkAllReadInput,
  UpdatePreferencesInput,
} from './notifications.validator.js';

export interface NotifyUserInput {
  userId: string;
  category: NotificationCategory;
  type: string;
  title: string;
  body: string;
  actionUrl?: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

export const notificationsService = {
  async notifyUser(input: NotifyUserInput) {
    const [pref, user] = await Promise.all([
      notificationsRepository.findPreference(input.userId, input.category),
      prisma.user.findUnique({
        where: { id: input.userId },
        select: { id: true, email: true, status: true },
      }),
    ]);

    if (!user || user.status !== AccountStatus.ACTIVE) {
      return null;
    }

    const effective =
      pref ??
      getDefaultCategoryPreference(input.category as NotificationCategoryName);

    let notification = null;
    if (effective.inAppEnabled) {
      notification = await prisma.notification.create({
        data: {
          userId: input.userId,
          category: input.category,
          type: input.type,
          title: input.title,
          body: input.body,
          actionUrl: input.actionUrl ?? null,
          entityType: input.entityType ?? null,
          entityId: input.entityId ?? null,
          ...(input.metadata
            ? { metadata: input.metadata as Prisma.InputJsonValue }
            : {}),
        },
      });

      const unreadCount = await notificationsRepository.countUnread(
        input.userId
      );
      emitToUserRoom(input.userId, 'notification:new', {
        notification,
        unreadCount,
      });
    }

    if (effective.emailEnabled) {
      try {
        await sendTransactionalEmail({
          to: user.email,
          subject: input.title,
          text: input.body,
          actionUrl: input.actionUrl ?? '/notifications',
          purpose: 'notification',
        });
      } catch (err) {
        logger.warn('Non-fatal failure dispatching notification email', {
          userId: input.userId,
          type: input.type,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return notification;
  },

  async notifyUserSafely(input: NotifyUserInput): Promise<void> {
    try {
      await this.notifyUser(input);
    } catch (err) {
      logger.warn('Non-fatal failure creating notification', {
        userId: input.userId,
        type: input.type,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  async listMyNotifications(userId: string, query: ListNotificationsQuery) {
    const result = await notificationsRepository.listForUser(userId, query);
    return {
      items: result.items,
      unreadCount: result.unreadCount,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.max(1, Math.ceil(result.total / query.limit)),
      },
    };
  },

  async getUnreadCount(userId: string) {
    const unreadCount = await notificationsRepository.countUnread(userId);
    return { unreadCount };
  },

  async markAsRead(userId: string, notificationId: string) {
    const existing = await notificationsRepository.findById(notificationId);
    if (!existing) {
      throw ApiError.notFound('Notification not found');
    }
    if (existing.userId !== userId) {
      throw ApiError.forbidden('You do not have access to this notification');
    }

    if (existing.isRead) {
      const unreadCount = await notificationsRepository.countUnread(userId);
      return { notification: existing, unreadCount };
    }

    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });
    const unreadCount = await notificationsRepository.countUnread(userId);
    emitToUserRoom(userId, 'notification:unread_count', { unreadCount });

    return { notification: updated, unreadCount };
  },

  async markAllAsRead(userId: string, input: MarkAllReadInput) {
    const now = new Date();
    const res = await prisma.notification.updateMany({
      where: {
        userId,
        isRead: false,
        ...(input.category ? { category: input.category } : {}),
      },
      data: {
        isRead: true,
        readAt: now,
      },
    });

    const unreadCount = await notificationsRepository.countUnread(userId);
    emitToUserRoom(userId, 'notification:unread_count', { unreadCount });

    return {
      updatedCount: res.count,
      unreadCount,
    };
  },

  async getMyPreferences(userId: string) {
    const stored = await notificationsRepository.listPreferences(userId);
    return mergeNotificationPreferences(
      stored.map((s) => ({
        category: s.category as NotificationCategoryName,
        inAppEnabled: s.inAppEnabled,
        emailEnabled: s.emailEnabled,
      }))
    );
  },

  async updateMyPreferences(userId: string, input: UpdatePreferencesInput) {
    await prisma.$transaction(
      input.preferences.map((item) =>
        prisma.notificationPreference.upsert({
          where: {
            userId_category: {
              userId,
              category: item.category,
            },
          },
          create: {
            userId,
            category: item.category,
            inAppEnabled: item.inAppEnabled,
            emailEnabled: item.emailEnabled,
          },
          update: {
            inAppEnabled: item.inAppEnabled,
            emailEnabled: item.emailEnabled,
          },
        })
      )
    );

    return this.getMyPreferences(userId);
  },

  async broadcastAdminNotification(
    adminUserId: string,
    input: AdminBroadcastInput
  ) {
    let targetUserIds: string[] = [];

    if (input.userIds && input.userIds.length > 0) {
      targetUserIds = Array.from(new Set(input.userIds));
    } else if (input.targetRole) {
      const roleHolders = await prisma.userRole.findMany({
        where: {
          role: input.targetRole,
          user: { status: AccountStatus.ACTIVE },
        },
        select: { userId: true },
        take: 500,
      });
      targetUserIds = Array.from(new Set(roleHolders.map((r) => r.userId)));
    }

    let deliveredCount = 0;
    for (const userId of targetUserIds) {
      const created = await this.notifyUser({
        userId,
        category: input.category,
        type: input.type,
        title: input.title,
        body: input.body,
        actionUrl: input.actionUrl,
      });
      if (created) {
        deliveredCount += 1;
      }
    }

    await auditService.record(prisma, {
      actorUserId: adminUserId,
      action: 'NOTIFICATION_BROADCAST',
      targetType: 'Notification',
      targetId: input.targetRole ?? 'CUSTOM_USERS',
      newState: {
        category: input.category,
        type: input.type,
        targetCount: targetUserIds.length,
        deliveredCount,
      },
    });

    return {
      targetCount: targetUserIds.length,
      deliveredCount,
    };
  },
};
