import { Router } from 'express';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  createReport,
  createVendorAppeal,
  getDisputeById,
  listAdminAppeals,
  listAdminDisputes,
  listAdminReports,
  listMyDisputes,
  listMyReports,
  listMyVendorAppeals,
  resolveAdminDispute,
  resolveAdminReport,
  reviewAdminAppeal,
  submitDisputeEvidence,
} from './disputes.controller.js';
import {
  appealIdParamSchema,
  createAppealBodySchema,
  createReportBodySchema,
  disputeIdParamSchema,
  listAppealsQuerySchema,
  listDisputesQuerySchema,
  listReportsQuerySchema,
  reportIdParamSchema,
  resolveDisputeBodySchema,
  resolveReportBodySchema,
  reviewAppealBodySchema,
  submitDisputeEvidenceBodySchema,
} from './disputes.validator.js';

const reportsRouter = Router();
const adminReportsRouter = Router();
const disputesRouter = Router();
const adminDisputesRouter = Router();
const vendorAppealsRouter = Router();
const adminAppealsRouter = Router();

/**
 * @openapi
 * /reports:
 *   post:
 *     tags:
 *       - Trust & Safety
 *     summary: Submit an abuse or policy report against a vendor, user, review, message, or booking
 *     responses:
 *       201:
 *         description: Report submitted
 */
reportsRouter.post(
  '/',
  requireAuth,
  validateRequest({ body: createReportBodySchema }),
  createReport
);

/**
 * @openapi
 * /reports/me:
 *   get:
 *     tags:
 *       - Trust & Safety
 *     summary: List reports submitted by authenticated user
 *     responses:
 *       200:
 *         description: Submitted reports retrieved
 */
reportsRouter.get(
  '/me',
  requireAuth,
  validateRequest({ query: listReportsQuerySchema }),
  listMyReports
);

/**
 * @openapi
 * /admin/reports:
 *   get:
 *     tags:
 *       - Trust & Safety
 *     summary: Admin list platform reports
 *     responses:
 *       200:
 *         description: Platform reports retrieved
 */
adminReportsRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ query: listReportsQuerySchema }),
  listAdminReports
);

/**
 * @openapi
 * /admin/reports/{reportId}/resolve:
 *   post:
 *     tags:
 *       - Trust & Safety
 *     summary: Admin updates report status and resolution notes
 *     responses:
 *       200:
 *         description: Report updated
 */
adminReportsRouter.post(
  '/:reportId/resolve',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({
    params: reportIdParamSchema,
    body: resolveReportBodySchema,
  }),
  resolveAdminReport
);

/**
 * @openapi
 * /disputes/me:
 *   get:
 *     tags:
 *       - Trust & Safety
 *     summary: List disputes where authenticated user is opener or respondent
 *     responses:
 *       200:
 *         description: Disputes retrieved
 */
disputesRouter.get(
  '/me',
  requireAuth,
  validateRequest({ query: listDisputesQuerySchema }),
  listMyDisputes
);

/**
 * @openapi
 * /disputes/{disputeId}:
 *   get:
 *     tags:
 *       - Trust & Safety
 *     summary: Get dispute details for participant or admin
 *     responses:
 *       200:
 *         description: Dispute retrieved
 */
disputesRouter.get(
  '/:disputeId',
  requireAuth,
  validateRequest({ params: disputeIdParamSchema }),
  getDisputeById
);

/**
 * @openapi
 * /disputes/{disputeId}/evidence:
 *   post:
 *     tags:
 *       - Trust & Safety
 *     summary: Submit supporting evidence note and attachments for an active dispute
 *     responses:
 *       201:
 *         description: Dispute evidence submitted
 */
disputesRouter.post(
  '/:disputeId/evidence',
  requireAuth,
  validateRequest({
    params: disputeIdParamSchema,
    body: submitDisputeEvidenceBodySchema,
  }),
  submitDisputeEvidence
);

/**
 * @openapi
 * /admin/disputes:
 *   get:
 *     tags:
 *       - Trust & Safety
 *     summary: Admin list all platform disputes
 *     responses:
 *       200:
 *         description: Platform disputes retrieved
 */
adminDisputesRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ query: listDisputesQuerySchema }),
  listAdminDisputes
);

/**
 * @openapi
 * /admin/disputes/{disputeId}/resolve:
 *   post:
 *     tags:
 *       - Trust & Safety
 *     summary: Admin resolves or updates a booking dispute
 *     responses:
 *       200:
 *         description: Dispute resolved
 */
adminDisputesRouter.post(
  '/:disputeId/resolve',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({
    params: disputeIdParamSchema,
    body: resolveDisputeBodySchema,
  }),
  resolveAdminDispute
);

/**
 * @openapi
 * /vendors/me/appeals:
 *   post:
 *     tags:
 *       - Trust & Safety
 *     summary: Vendor submits an appeal against a penalty or enforcement action
 *     responses:
 *       201:
 *         description: Appeal submitted
 */
vendorAppealsRouter.post(
  '/',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ body: createAppealBodySchema }),
  createVendorAppeal
);

/**
 * @openapi
 * /vendors/me/appeals:
 *   get:
 *     tags:
 *       - Trust & Safety
 *     summary: List appeals submitted by authenticated vendor
 *     responses:
 *       200:
 *         description: Vendor appeals retrieved
 */
vendorAppealsRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.VENDOR),
  validateRequest({ query: listAppealsQuerySchema }),
  listMyVendorAppeals
);

/**
 * @openapi
 * /admin/appeals:
 *   get:
 *     tags:
 *       - Trust & Safety
 *     summary: Admin list enforcement appeals
 *     responses:
 *       200:
 *         description: Platform appeals retrieved
 */
adminAppealsRouter.get(
  '/',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({ query: listAppealsQuerySchema }),
  listAdminAppeals
);

/**
 * @openapi
 * /admin/appeals/{appealId}/review:
 *   post:
 *     tags:
 *       - Trust & Safety
 *     summary: Admin approves or rejects a vendor enforcement appeal
 *     responses:
 *       200:
 *         description: Appeal reviewed
 */
adminAppealsRouter.post(
  '/:appealId/review',
  requireAuth,
  requireRoles(Role.ADMIN),
  validateRequest({
    params: appealIdParamSchema,
    body: reviewAppealBodySchema,
  }),
  reviewAdminAppeal
);

export {
  adminAppealsRouter,
  adminDisputesRouter,
  adminReportsRouter,
  disputesRouter,
  reportsRouter,
  vendorAppealsRouter,
};
