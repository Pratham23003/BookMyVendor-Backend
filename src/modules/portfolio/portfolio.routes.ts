import { Router } from 'express';
import { MEDIA_LIMITS } from '../../config/media.js';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import {
  uploadMultipleImages,
  uploadRateLimiter,
} from '../../middlewares/upload.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  addPortfolioMedia,
  createPortfolioItem,
  deleteMyPortfolio,
  deletePortfolioMedia,
  getMyPortfolioById,
  listMyPortfolios,
  updateMyPortfolio,
} from './portfolio.controller.js';
import {
  createPortfolioSchema,
  portfolioIdParamSchema,
  portfolioMediaParamsSchema,
  updatePortfolioSchema,
  uploadPortfolioMediaBodySchema,
} from './portfolio.validator.js';

const portfolioRouter = Router();

portfolioRouter.use(requireAuth, requireRoles(Role.VENDOR));

/**
 * @openapi
 * /vendors/me/portfolio:
 *   post:
 *     tags:
 *       - Portfolio
 *     summary: Create a portfolio item for the authenticated vendor
 *     responses:
 *       201:
 *         description: Portfolio item created successfully
 *       400:
 *         description: Validation failed or portfolio item limit reached
 */
portfolioRouter.post(
  '/',
  validateRequest({ body: createPortfolioSchema }),
  createPortfolioItem
);

/**
 * @openapi
 * /vendors/me/portfolio:
 *   get:
 *     tags:
 *       - Portfolio
 *     summary: List portfolio items owned by the authenticated vendor
 *     responses:
 *       200:
 *         description: Portfolio items retrieved successfully
 */
portfolioRouter.get('/', listMyPortfolios);

/**
 * @openapi
 * /vendors/me/portfolio/{portfolioId}:
 *   get:
 *     tags:
 *       - Portfolio
 *     summary: Get a single portfolio item owned by the authenticated vendor
 *     parameters:
 *       - in: path
 *         name: portfolioId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Portfolio item retrieved successfully
 *       404:
 *         description: Portfolio item not found
 */
portfolioRouter.get(
  '/:portfolioId',
  validateRequest({ params: portfolioIdParamSchema }),
  getMyPortfolioById
);

/**
 * @openapi
 * /vendors/me/portfolio/{portfolioId}:
 *   patch:
 *     tags:
 *       - Portfolio
 *     summary: Update a portfolio item owned by the authenticated vendor
 *     parameters:
 *       - in: path
 *         name: portfolioId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Portfolio item updated successfully
 *       404:
 *         description: Portfolio item not found
 */
portfolioRouter.patch(
  '/:portfolioId',
  validateRequest({
    params: portfolioIdParamSchema,
    body: updatePortfolioSchema,
  }),
  updateMyPortfolio
);

/**
 * @openapi
 * /vendors/me/portfolio/{portfolioId}:
 *   delete:
 *     tags:
 *       - Portfolio
 *     summary: Delete a portfolio item and its Cloudinary media
 *     parameters:
 *       - in: path
 *         name: portfolioId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Portfolio item deleted successfully
 *       404:
 *         description: Portfolio item not found
 */
portfolioRouter.delete(
  '/:portfolioId',
  validateRequest({ params: portfolioIdParamSchema }),
  deleteMyPortfolio
);

/**
 * @openapi
 * /vendors/me/portfolio/{portfolioId}/media:
 *   post:
 *     tags:
 *       - Portfolio
 *     summary: Upload one or more images to a portfolio item
 *     parameters:
 *       - in: path
 *         name: portfolioId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [files]
 *             properties:
 *               files:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: binary
 *               altText:
 *                 type: string
 *     responses:
 *       201:
 *         description: Portfolio media uploaded successfully
 *       400:
 *         description: Invalid file, size exceeded, or media limit reached
 *       429:
 *         description: Upload rate limit exceeded
 */
portfolioRouter.post(
  '/:portfolioId/media',
  uploadRateLimiter,
  validateRequest({ params: portfolioIdParamSchema }),
  uploadMultipleImages('files', MEDIA_LIMITS.MAX_IMAGES_PER_PORTFOLIO_ITEM),
  validateRequest({ body: uploadPortfolioMediaBodySchema }),
  addPortfolioMedia
);

/**
 * @openapi
 * /vendors/me/portfolio/{portfolioId}/media/{mediaId}:
 *   delete:
 *     tags:
 *       - Portfolio
 *     summary: Delete a single image from a portfolio item
 *     parameters:
 *       - in: path
 *         name: portfolioId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *       - in: path
 *         name: mediaId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *     responses:
 *       200:
 *         description: Portfolio media deleted successfully
 *       404:
 *         description: Portfolio media not found
 */
portfolioRouter.delete(
  '/:portfolioId/media/:mediaId',
  validateRequest({ params: portfolioMediaParamsSchema }),
  deletePortfolioMedia
);

export { portfolioRouter };
