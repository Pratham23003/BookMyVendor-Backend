import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  listAuditLogs,
  listAuditLogsQuerySchema,
} from './audit.controller.js';

const adminAuditRouter = Router();

adminAuditRouter.use(requireAuth, requireRoles(Role.ADMIN));

/**
 * @openapi
 * /admin/audit-logs:
 *   get:
 *     tags:
 *       - Audit
 *     summary: List append-only administrative audit logs (ADMIN only)
 *     parameters:
 *       - in: query
 *         name: action
 *         schema:
 *           type: string
 *       - in: query
 *         name: targetType
 *         schema:
 *           type: string
 *       - in: query
 *         name: targetId
 *         schema:
 *           type: string
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Audit logs retrieved successfully
 */
adminAuditRouter.get(
  '/',
  validateRequest({ query: listAuditLogsQuerySchema }),
  listAuditLogs
);

export { adminAuditRouter };
