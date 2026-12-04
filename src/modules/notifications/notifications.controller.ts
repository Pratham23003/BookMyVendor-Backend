import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { notificationsService } from './notifications.service.js';
import {
  adminBroadcastBodySchema,
  listNotificationsQuerySchema,
  markAllReadBodySchema,
  notificationIdParamSchema,
  updatePreferencesBodySchema,
} from './notifications.validator.js';

export async function listMyNotifications(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const query = listNotificationsQuerySchema.parse(req.query);
  const data = await notificationsService.listMyNotifications(
    req.auth.user.id,
    query
  );
  sendSuccess(res, { message: 'Notifications retrieved', data });
}

export async function getMyUnreadCount(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const data = await notificationsService.getUnreadCount(req.auth.user.id);
  sendSuccess(res, { message: 'Unread notification count retrieved', data });
}

export async function markNotificationRead(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { notificationId } = notificationIdParamSchema.parse(req.params);
  const data = await notificationsService.markAsRead(
    req.auth.user.id,
    notificationId
  );
  sendSuccess(res, { message: 'Notification marked as read', data });
}

export async function markAllNotificationsRead(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const body = markAllReadBodySchema.parse(req.body ?? {});
  const data = await notificationsService.markAllAsRead(req.auth.user.id, body);
  sendSuccess(res, { message: 'Notifications marked as read', data });
}

export async function getMyNotificationPreferences(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const data = await notificationsService.getMyPreferences(req.auth.user.id);
  sendSuccess(res, { message: 'Notification preferences retrieved', data });
}

export async function updateMyNotificationPreferences(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const body = updatePreferencesBodySchema.parse(req.body);
  const data = await notificationsService.updateMyPreferences(
    req.auth.user.id,
    body
  );
  sendSuccess(res, { message: 'Notification preferences updated', data });
}

export async function broadcastAdminNotification(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const body = adminBroadcastBodySchema.parse(req.body);
  const data = await notificationsService.broadcastAdminNotification(
    req.auth.user.id,
    body
  );
  sendSuccess(res, {
    statusCode: 201,
    message: 'Notification broadcast completed',
    data,
  });
}
