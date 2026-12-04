import { z } from 'zod';
import { NotificationCategory, Role } from '../../generated/prisma/enums.js';

export const notificationIdParamSchema = z.object({
  notificationId: z.string().uuid('Invalid notificationId format'),
});

export const listNotificationsQuerySchema = z.object({
  category: z.nativeEnum(NotificationCategory).optional(),
  unreadOnly: z
    .preprocess((val) => {
      if (val === 'true' || val === true) return true;
      if (val === 'false' || val === false) return false;
      return undefined;
    }, z.boolean().optional())
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const markAllReadBodySchema = z
  .object({
    category: z.nativeEnum(NotificationCategory).optional(),
  })
  .optional()
  .default({});

export const updatePreferencesBodySchema = z.object({
  preferences: z
    .array(
      z.object({
        category: z.nativeEnum(NotificationCategory),
        inAppEnabled: z.boolean(),
        emailEnabled: z.boolean(),
      })
    )
    .min(1)
    .max(20),
});

export const adminBroadcastBodySchema = z
  .object({
    targetRole: z.nativeEnum(Role).optional(),
    userIds: z.array(z.string().min(1)).min(1).max(200).optional(),
    category: z.nativeEnum(NotificationCategory).default(NotificationCategory.SYSTEM),
    type: z.string().trim().min(2).max(80).default('SYSTEM_ANNOUNCEMENT'),
    title: z.string().trim().min(2).max(160),
    body: z.string().trim().min(5).max(2000),
    actionUrl: z.string().trim().max(500).optional(),
  })
  .refine((data) => Boolean(data.targetRole || data.userIds), {
    message: 'Either targetRole or userIds must be provided',
  });

export type ListNotificationsQuery = z.infer<
  typeof listNotificationsQuerySchema
>;
export type MarkAllReadInput = z.infer<typeof markAllReadBodySchema>;
export type UpdatePreferencesInput = z.infer<
  typeof updatePreferencesBodySchema
>;
export type AdminBroadcastInput = z.infer<typeof adminBroadcastBodySchema>;
