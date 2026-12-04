import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  broadcastAdminNotification,
  getMyNotificationPreferences,
  getMyUnreadCount,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateMyNotificationPreferences,
} from './notifications.controller.js';
import {
  adminBroadcastBodySchema,
  listNotificationsQuerySchema,
  markAllReadBodySchema,
  notificationIdParamSchema,
  updatePreferencesBodySchema,
} from './notifications.validator.js';

const notificationsRouter = Router();
const adminNotificationsRouter = Router();

/**
 * @openapi
 * /notifications:
 *   get:
 *     tags:
 *       - Notifications
 *     summary: List authenticated user's in-app notifications with unread count
 *     responses:
 *       200:
 *         description: Notifications retrieved
 */
notificationsRouter.get(
  '/',
  requireAuth,
  validateRequest({ query: listNotificationsQuerySchema }),
  listMyNotifications
);

/**
 * @openapi
 * /notifications/unread-count:
 *   get:
 *     tags:
 *       - Notifications
 *     summary: Get unread notification badge count for authenticated user
 *     responses:
 *       200:
 *         description: Unread count retrieved
 */
notificationsRouter.get('/unread-count', requireAuth, getMyUnreadCount);

/**
 * @openapi
 * /notifications/read-all:
 *   post:
 *     tags:
 *       - Notifications
 *     summary: Mark all or category-filtered unread notifications as read
 *     responses:
 *       200:
 *         description: Notifications marked as read
 */
notificationsRouter.post(
  '/read-all',
  requireAuth,
  validateRequest({ body: markAllReadBodySchema }),
  markAllNotificationsRead
);

/**
 * @openapi
 * /notifications/preferences:
 *   get:
 *     tags:
 *       - Notifications
 *     summary: Get effective per-category in-app and email notification preferences
 *     responses:
 *       200:
 *         description: Preferences retrieved
 */
notificationsRouter.get('/preferences', requireAuth, getMyNotificationPreferences);

/**
 * @openapi
 * /notifications/preferences:
 *   put:
 *     tags:
 *       - Notifications
 *     summary: Update per-category in-app and email notification preferences
 *     responses:
 *       200:
 *         description: Preferences updated
 */
notificationsRouter.put(
  '/preferences',
  requireAuth,
  validateRequest({ body: updatePreferencesBodySchema }),
  updateMyNotificationPreferences
);

/**
 * @openapi
 * /notifications/{notificationId}/read:
 *   post:
 *     tags:
 *       - Notifications
 *     summary: Mark a specific notification as read
 *     responses:
 *       200:
 *         description: Notification marked as read
 */
notificationsRouter.post(
  '/:notificationId/read',
  requireAuth,
  validateRequest({ params: notificationIdParamSchema }),
  markNotificationRead
);

/**
 * @openapi
 * /admin/notifications/broadcast:
 *   post:
 *     tags:
 *       - Notifications
 *     summary: Admin broadcasts a system notification to a role or explicit list of users
 *     responses:
 *       201:
 *         description: Notification broadcast sent
 */
adminNotificationsRouter.post(
  '/broadcast',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ body: adminBroadcastBodySchema }),
  broadcastAdminNotification
);

export { adminNotificationsRouter, notificationsRouter };
