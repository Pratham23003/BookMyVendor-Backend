import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  createService,
  deactivateMyService,
  getMyServiceById,
  listMyServices,
  updateMyService,
} from './services.controller.js';
import {
  createServiceSchema,
  listVendorServicesQuerySchema,
  serviceIdParamSchema,
  updateServiceSchema,
} from './services.validator.js';

const servicesRouter = Router();

servicesRouter.use(requireAuth, requireRoles(Role.VENDOR));

/**
 * @openapi
 * /vendors/me/services:
 *   post:
 *     tags:
 *       - Services
 *     summary: Create a service for the authenticated vendor
 *     responses:
 *       201:
 *         description: Service created successfully
 *       400:
 *         description: Validation failed or invalid/inactive category
 *       403:
 *         description: VENDOR role required or vendor suspended/inactive
 */
servicesRouter.post(
  '/',
  validateRequest({ body: createServiceSchema }),
  createService
);

/**
 * @openapi
 * /vendors/me/services:
 *   get:
 *     tags:
 *       - Services
 *     summary: List services owned by the authenticated vendor
 *     parameters:
 *       - in: query
 *         name: includeInactive
 *         schema:
 *           type: boolean
 *     responses:
 *       200:
 *         description: Vendor services retrieved successfully
 */
servicesRouter.get(
  '/',
  validateRequest({ query: listVendorServicesQuerySchema }),
  listMyServices
);

/**
 * @openapi
 * /vendors/me/services/{serviceId}:
 *   get:
 *     tags:
 *       - Services
 *     summary: Get a single service owned by the authenticated vendor
 *     parameters:
 *       - in: path
 *         name: serviceId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Service retrieved successfully
 *       404:
 *         description: Service not found
 */
servicesRouter.get(
  '/:serviceId',
  validateRequest({ params: serviceIdParamSchema }),
  getMyServiceById
);

/**
 * @openapi
 * /vendors/me/services/{serviceId}:
 *   patch:
 *     tags:
 *       - Services
 *     summary: Update a service owned by the authenticated vendor
 *     parameters:
 *       - in: path
 *         name: serviceId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Service updated successfully
 *       404:
 *         description: Service not found
 */
servicesRouter.patch(
  '/:serviceId',
  validateRequest({
    params: serviceIdParamSchema,
    body: updateServiceSchema,
  }),
  updateMyService
);

/**
 * @openapi
 * /vendors/me/services/{serviceId}:
 *   delete:
 *     tags:
 *       - Services
 *     summary: Deactivate a service owned by the authenticated vendor
 *     parameters:
 *       - in: path
 *         name: serviceId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Service deactivated successfully
 *       404:
 *         description: Service not found
 */
servicesRouter.delete(
  '/:serviceId',
  validateRequest({ params: serviceIdParamSchema }),
  deactivateMyService
);

export { servicesRouter };
