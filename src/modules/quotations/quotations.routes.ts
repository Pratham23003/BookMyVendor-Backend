import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  acceptQuotation,
  getQuotationById,
  listMyQuotations,
  rejectQuotation,
  reviseQuotation,
  sendQuotation,
  updateDraftQuotation,
  withdrawQuotation,
} from './quotations.controller.js';
import {
  listQuotationsQuerySchema,
  quotationIdParamSchema,
  quotationReasonBodySchema,
  reviseQuotationSchema,
  updateQuotationSchema,
} from './quotations.validator.js';

const quotationsRouter = Router();

/**
 * @openapi
 * /quotations/me:
 *   get:
 *     tags:
 *       - Quotations
 *     summary: List authenticated user's quotations (as consumer or vendor)
 *     parameters:
 *       - in: query
 *         name: role
 *         schema:
 *           type: string
 *           enum: [all, consumer, vendor]
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [DRAFT, SENT, ACCEPTED, REJECTED, EXPIRED, WITHDRAWN, SUPERSEDED]
 *       - in: query
 *         name: enquiryId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 50, default: 12 }
 *     responses:
 *       200:
 *         description: Quotations retrieved successfully
 */
quotationsRouter.get(
  '/me',
  requireAuth,
  validateRequest({ query: listQuotationsQuerySchema }),
  listMyQuotations
);

/**
 * @openapi
 * /quotations/{quotationId}:
 *   get:
 *     tags:
 *       - Quotations
 *     summary: Get a quotation by ID for an authorized participant
 *     parameters:
 *       - in: path
 *         name: quotationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Quotation retrieved successfully
 *       403:
 *         description: Access denied
 *       404:
 *         description: Quotation not found
 */
quotationsRouter.get(
  '/:quotationId',
  requireAuth,
  validateRequest({ params: quotationIdParamSchema }),
  getQuotationById
);

/**
 * @openapi
 * /quotations/{quotationId}:
 *   patch:
 *     tags:
 *       - Quotations
 *     summary: Update a DRAFT quotation (backend recalculates all totals)
 *     parameters:
 *       - in: path
 *         name: quotationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Quotation draft updated successfully
 *       409:
 *         description: Only DRAFT quotations can be edited
 */
quotationsRouter.patch(
  '/:quotationId',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({
    params: quotationIdParamSchema,
    body: updateQuotationSchema,
  }),
  updateDraftQuotation
);

/**
 * @openapi
 * /quotations/{quotationId}/send:
 *   post:
 *     tags:
 *       - Quotations
 *     summary: Send a DRAFT quotation to the consumer (sets expiry, default 48h clamped to eventStartAt)
 *     parameters:
 *       - in: path
 *         name: quotationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Quotation sent successfully
 *       409:
 *         description: Invalid status or active quotation conflict
 */
quotationsRouter.post(
  '/:quotationId/send',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ params: quotationIdParamSchema }),
  sendQuotation
);

/**
 * @openapi
 * /quotations/{quotationId}/revise:
 *   post:
 *     tags:
 *       - Quotations
 *     summary: Create a new quotation revision (marks active SENT parent as SUPERSEDED)
 *     parameters:
 *       - in: path
 *         name: quotationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Quotation revision created successfully
 *       409:
 *         description: Quotation cannot be revised
 */
quotationsRouter.post(
  '/:quotationId/revise',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({
    params: quotationIdParamSchema,
    body: reviseQuotationSchema,
  }),
  reviseQuotation
);

/**
 * @openapi
 * /quotations/{quotationId}/accept:
 *   post:
 *     tags:
 *       - Quotations
 *     summary: Consumer accepts a SENT, non-expired quotation
 *     parameters:
 *       - in: path
 *         name: quotationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Quotation accepted successfully
 *       403:
 *         description: Only the enquiry consumer can accept
 *       409:
 *         description: Quotation expired, withdrawn, superseded, or already accepted
 */
quotationsRouter.post(
  '/:quotationId/accept',
  requireAuth,
  validateRequest({ params: quotationIdParamSchema }),
  acceptQuotation
);

/**
 * @openapi
 * /quotations/{quotationId}/reject:
 *   post:
 *     tags:
 *       - Quotations
 *     summary: Consumer rejects a SENT quotation
 *     parameters:
 *       - in: path
 *         name: quotationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Quotation rejected successfully
 */
quotationsRouter.post(
  '/:quotationId/reject',
  requireAuth,
  validateRequest({
    params: quotationIdParamSchema,
    body: quotationReasonBodySchema,
  }),
  rejectQuotation
);

/**
 * @openapi
 * /quotations/{quotationId}/withdraw:
 *   post:
 *     tags:
 *       - Quotations
 *     summary: Vendor withdraws a DRAFT or SENT quotation
 *     parameters:
 *       - in: path
 *         name: quotationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Quotation withdrawn successfully
 */
quotationsRouter.post(
  '/:quotationId/withdraw',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({
    params: quotationIdParamSchema,
    body: quotationReasonBodySchema,
  }),
  withdrawQuotation
);

export { quotationsRouter };
