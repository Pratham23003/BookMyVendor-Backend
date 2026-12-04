import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import { getConversationByEnquiry } from '../messaging/messaging.controller.js';
import { createQuotationForEnquiry } from '../quotations/quotations.controller.js';
import { createQuotationSchema } from '../quotations/quotations.validator.js';
import {
  cancelEnquiry,
  closeEnquiry,
  createEnquiry,
  declineEnquiry,
  getEnquiryById,
  listMyConsumerEnquiries,
  listMyVendorEnquiries,
} from './enquiries.controller.js';
import {
  createEnquirySchema,
  enquiryIdParamSchema,
  enquiryReasonBodySchema,
  listEnquiriesQuerySchema,
} from './enquiries.validator.js';

const enquiryCreateRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many enquiries submitted. Please try again later.',
    errors: [],
  },
});

const enquiriesRouter = Router();
const vendorEnquiriesRouter = Router();

/**
 * @openapi
 * /enquiries:
 *   post:
 *     tags:
 *       - Enquiries
 *     summary: Submit a new enquiry to an eligible vendor
 *     responses:
 *       201:
 *         description: Enquiry submitted successfully
 *       400:
 *         description: Validation failed or invalid service
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Self-enquiry forbidden or vendor ineligible
 *       404:
 *         description: Vendor not found
 *       409:
 *         description: Duplicate active enquiry or active enquiry limit reached
 */
enquiriesRouter.post(
  '/',
  requireAuth,
  enquiryCreateRateLimiter,
  validateRequest({ body: createEnquirySchema }),
  createEnquiry
);

/**
 * @openapi
 * /enquiries/me:
 *   get:
 *     tags:
 *       - Enquiries
 *     summary: List authenticated consumer's enquiries
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [OPEN, IN_DISCUSSION, DECLINED, CLOSED, CANCELLED]
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 50, default: 12 }
 *     responses:
 *       200:
 *         description: Enquiries retrieved successfully
 */
enquiriesRouter.get(
  '/me',
  requireAuth,
  validateRequest({ query: listEnquiriesQuerySchema }),
  listMyConsumerEnquiries
);

/**
 * @openapi
 * /enquiries/{enquiryId}:
 *   get:
 *     tags:
 *       - Enquiries
 *     summary: Get a single enquiry for an authorized consumer or vendor participant
 *     parameters:
 *       - in: path
 *         name: enquiryId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Enquiry retrieved successfully
 *       403:
 *         description: Access denied
 *       404:
 *         description: Enquiry not found
 */
enquiriesRouter.get(
  '/:enquiryId',
  requireAuth,
  validateRequest({ params: enquiryIdParamSchema }),
  getEnquiryById
);

/**
 * @openapi
 * /enquiries/{enquiryId}/conversation:
 *   get:
 *     tags:
 *       - Messaging
 *     summary: Get the conversation associated with an enquiry
 *     parameters:
 *       - in: path
 *         name: enquiryId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Conversation retrieved successfully
 *       403:
 *         description: Access denied
 *       404:
 *         description: Conversation not found
 */
enquiriesRouter.get(
  '/:enquiryId/conversation',
  requireAuth,
  validateRequest({ params: enquiryIdParamSchema }),
  getConversationByEnquiry
);

/**
 * @openapi
 * /enquiries/{enquiryId}/quotations:
 *   post:
 *     tags:
 *       - Quotations
 *     summary: Vendor creates a customized quotation draft for an enquiry
 *     parameters:
 *       - in: path
 *         name: enquiryId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Quotation draft created successfully
 *       400:
 *         description: Validation failed
 *       403:
 *         description: VENDOR role and target ownership required
 *       409:
 *         description: Enquiry closed or already has accepted quotation
 */
enquiriesRouter.post(
  '/:enquiryId/quotations',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({
    params: enquiryIdParamSchema,
    body: createQuotationSchema,
  }),
  createQuotationForEnquiry
);

/**
 * @openapi
 * /enquiries/{enquiryId}/decline:
 *   post:
 *     tags:
 *       - Enquiries
 *     summary: Vendor declines an active enquiry
 *     parameters:
 *       - in: path
 *         name: enquiryId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Enquiry declined successfully
 *       403:
 *         description: VENDOR role and target ownership required
 *       409:
 *         description: Invalid enquiry status transition
 */
enquiriesRouter.post(
  '/:enquiryId/decline',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({
    params: enquiryIdParamSchema,
    body: enquiryReasonBodySchema,
  }),
  declineEnquiry
);

/**
 * @openapi
 * /enquiries/{enquiryId}/cancel:
 *   post:
 *     tags:
 *       - Enquiries
 *     summary: Consumer cancels their active enquiry
 *     parameters:
 *       - in: path
 *         name: enquiryId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Enquiry cancelled successfully
 *       403:
 *         description: Only the enquiry consumer can cancel
 *       409:
 *         description: Invalid enquiry status transition
 */
enquiriesRouter.post(
  '/:enquiryId/cancel',
  requireAuth,
  validateRequest({
    params: enquiryIdParamSchema,
    body: enquiryReasonBodySchema,
  }),
  cancelEnquiry
);

/**
 * @openapi
 * /enquiries/{enquiryId}/close:
 *   post:
 *     tags:
 *       - Enquiries
 *     summary: Close an active enquiry (consumer or target vendor)
 *     parameters:
 *       - in: path
 *         name: enquiryId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Enquiry closed successfully
 *       403:
 *         description: Access denied
 *       409:
 *         description: Invalid enquiry status transition
 */
enquiriesRouter.post(
  '/:enquiryId/close',
  requireAuth,
  validateRequest({ params: enquiryIdParamSchema }),
  closeEnquiry
);

/**
 * @openapi
 * /vendors/me/enquiries:
 *   get:
 *     tags:
 *       - Enquiries
 *     summary: List authenticated vendor's received enquiries
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [OPEN, IN_DISCUSSION, DECLINED, CLOSED, CANCELLED]
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 50, default: 12 }
 *     responses:
 *       200:
 *         description: Vendor enquiries retrieved successfully
 */
vendorEnquiriesRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ query: listEnquiriesQuerySchema }),
  listMyVendorEnquiries
);

export { enquiriesRouter, vendorEnquiriesRouter };
