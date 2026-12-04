import { Router } from 'express';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  getPublicVendorPortfolioById,
  getPublicVendorPortfolios,
  getPublicVendorProfile,
  getPublicVendorServices,
  getVendorLocations,
  getVendorSuggestions,
  listPublicVendors,
} from './discovery.controller.js';
import {
  discoverVendorsQuerySchema,
  suggestionsQuerySchema,
  vendorPortfolioParamsSchema,
  vendorSlugParamSchema,
} from './discovery.validator.js';

const discoveryRouter = Router();

/**
 * @openapi
 * /vendors:
 *   get:
 *     tags:
 *       - Discovery
 *     summary: Discover eligible published vendors
 *     description: Lists verified, active, published vendors with at least one active service in an active category. Supports keyword search, multi-category, city/state, price range, sorting, and pagination.
 *     parameters:
 *       - in: query
 *         name: q
 *         schema: { type: string }
 *       - in: query
 *         name: categories
 *         schema: { type: string }
 *         description: Comma-separated category slugs or IDs
 *       - in: query
 *         name: city
 *         schema: { type: string }
 *       - in: query
 *         name: state
 *         schema: { type: string }
 *       - in: query
 *         name: minPrice
 *         schema: { type: integer, minimum: 0 }
 *       - in: query
 *         name: maxPrice
 *         schema: { type: integer, minimum: 0 }
 *       - in: query
 *         name: minRating
 *         schema: { type: number, minimum: 1, maximum: 5 }
 *       - in: query
 *         name: sort
 *         schema:
 *           type: string
 *           enum: [recommended, top_rated, most_reviewed, price_asc, price_desc, name_asc, name_desc, newest]
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 50, default: 12 }
 *     responses:
 *       200:
 *         description: Eligible vendors retrieved successfully
 *       400:
 *         description: Invalid query parameters
 */
discoveryRouter.get(
  '/',
  validateRequest({ query: discoverVendorsQuerySchema }),
  listPublicVendors
);

/**
 * @openapi
 * /vendors/suggestions:
 *   get:
 *     tags:
 *       - Discovery
 *     summary: Get search autocomplete suggestions
 *     parameters:
 *       - in: query
 *         name: q
 *         required: true
 *         schema: { type: string }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 20, default: 8 }
 *     responses:
 *       200:
 *         description: Search suggestions retrieved successfully
 *       400:
 *         description: Missing or invalid query parameter
 */
discoveryRouter.get(
  '/suggestions',
  validateRequest({ query: suggestionsQuerySchema }),
  getVendorSuggestions
);

/**
 * @openapi
 * /vendors/locations:
 *   get:
 *     tags:
 *       - Discovery
 *     summary: List available cities and states for eligible vendors
 *     responses:
 *       200:
 *         description: Vendor locations retrieved successfully
 */
discoveryRouter.get('/locations', getVendorLocations);

/**
 * @openapi
 * /vendors/{slug}:
 *   get:
 *     tags:
 *       - Discovery
 *     summary: Get public vendor profile by slug
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Public vendor profile retrieved successfully
 *       404:
 *         description: Vendor not found or not publicly eligible
 */
discoveryRouter.get(
  '/:slug',
  validateRequest({ params: vendorSlugParamSchema }),
  getPublicVendorProfile
);

/**
 * @openapi
 * /vendors/{slug}/services:
 *   get:
 *     tags:
 *       - Discovery
 *     summary: Get active public services for a vendor
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Vendor services retrieved successfully
 *       404:
 *         description: Vendor not found or not publicly eligible
 */
discoveryRouter.get(
  '/:slug/services',
  validateRequest({ params: vendorSlugParamSchema }),
  getPublicVendorServices
);

/**
 * @openapi
 * /vendors/{slug}/portfolio:
 *   get:
 *     tags:
 *       - Discovery
 *     summary: Get public portfolio items for a vendor
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Vendor portfolio retrieved successfully
 *       404:
 *         description: Vendor not found or not publicly eligible
 */
discoveryRouter.get(
  '/:slug/portfolio',
  validateRequest({ params: vendorSlugParamSchema }),
  getPublicVendorPortfolios
);

/**
 * @openapi
 * /vendors/{slug}/portfolio/{portfolioId}:
 *   get:
 *     tags:
 *       - Discovery
 *     summary: Get a single public portfolio item for a vendor
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema: { type: string }
 *       - in: path
 *         name: portfolioId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Portfolio item retrieved successfully
 *       404:
 *         description: Portfolio item or vendor not found
 */
discoveryRouter.get(
  '/:slug/portfolio/:portfolioId',
  validateRequest({ params: vendorPortfolioParamsSchema }),
  getPublicVendorPortfolioById
);

export { discoveryRouter };
