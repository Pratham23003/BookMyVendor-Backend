import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { getMe, verifyAdminAccess } from './auth.controller.js';

const authRouter = Router();

/**
 * @openapi
 * /auth/me:
 *   get:
 *     tags:
 *       - Auth
 *     summary: Get current authenticated user profile and roles
 *     description: Requires a valid Better Auth session cookie and an ACTIVE account status.
 *     responses:
 *       200:
 *         description: Authenticated user retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: Account is suspended or banned
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
authRouter.get('/me', requireAuth, getMe);

/**
 * @openapi
 * /auth/admin/verify:
 *   get:
 *     tags:
 *       - Auth
 *     summary: Verify ADMIN role access
 *     description: Protected endpoint requiring an ACTIVE account with the ADMIN role.
 *     responses:
 *       200:
 *         description: Admin access verified
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SuccessResponse'
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Insufficient permissions or inactive account
 */
authRouter.get(
  '/admin/verify',
  requireAuth,
  requireRoles(Role.ADMIN),
  verifyAdminAccess
);

export { authRouter };
