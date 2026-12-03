import { Router } from 'express';
import { getDatabaseHealth, getHealth } from './health.controller.js';

const healthRouter = Router();

/**
 * @openapi
 * /health:
 *   get:
 *     tags:
 *       - Health
 *     summary: Check API liveness
 *     description: Verifies that the BookMyVendor HTTP server is running. Does not require database connectivity.
 *     responses:
 *       200:
 *         description: API is running
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/SuccessResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       $ref: '#/components/schemas/HealthStatus'
 *             example:
 *               success: true
 *               message: BookMyVendor API is running
 *               data:
 *                 status: healthy
 */
healthRouter.get('/', getHealth);

/**
 * @openapi
 * /health/db:
 *   get:
 *     tags:
 *       - Health
 *     summary: Check PostgreSQL database readiness
 *     description: Executes a lightweight database query to verify live PostgreSQL connectivity via Prisma.
 *     responses:
 *       200:
 *         description: Database connection is healthy
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/SuccessResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       $ref: '#/components/schemas/DatabaseHealthStatus'
 *       503:
 *         description: Database is unavailable
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
healthRouter.get('/db', getDatabaseHealth);

export { healthRouter };
