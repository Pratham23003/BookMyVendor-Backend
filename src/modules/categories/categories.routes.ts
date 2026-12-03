import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  createCategory,
  listActiveCategories,
  updateCategory,
} from './categories.controller.js';
import {
  categoryIdParamSchema,
  createCategorySchema,
  updateCategorySchema,
} from './categories.validator.js';

const categoriesRouter = Router();
const adminCategoriesRouter = Router();

/**
 * @openapi
 * /categories:
 *   get:
 *     tags:
 *       - Categories
 *     summary: List active service categories
 *     responses:
 *       200:
 *         description: Active categories retrieved successfully
 */
categoriesRouter.get('/', listActiveCategories);

/**
 * @openapi
 * /admin/categories:
 *   post:
 *     tags:
 *       - Categories
 *     summary: Create a service category (ADMIN only)
 *     responses:
 *       201:
 *         description: Category created successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Insufficient permissions
 *       409:
 *         description: Duplicate category name or slug
 */
adminCategoriesRouter.post(
  '/',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ body: createCategorySchema }),
  createCategory
);

/**
 * @openapi
 * /admin/categories/{categoryId}:
 *   patch:
 *     tags:
 *       - Categories
 *     summary: Update or deactivate a service category (ADMIN only)
 *     parameters:
 *       - in: path
 *         name: categoryId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Category updated successfully
 *       404:
 *         description: Category not found
 */
adminCategoriesRouter.patch(
  '/:categoryId',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({
    params: categoryIdParamSchema,
    body: updateCategorySchema,
  }),
  updateCategory
);

export { adminCategoriesRouter, categoriesRouter };
