import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { bookingIdParamSchema } from '../bookings/bookings.validator.js';
import { disputesService } from './disputes.service.js';
import {
  appealIdParamSchema,
  createAppealBodySchema,
  createReportBodySchema,
  disputeIdParamSchema,
  listAppealsQuerySchema,
  listDisputesQuerySchema,
  listReportsQuerySchema,
  openDisputeBodySchema,
  reportIdParamSchema,
  resolveDisputeBodySchema,
  resolveReportBodySchema,
  reviewAppealBodySchema,
  submitDisputeEvidenceBodySchema,
} from './disputes.validator.js';

export async function createReport(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const body = createReportBodySchema.parse(req.body);
  const report = await disputesService.createReport(req.auth.user.id, body);
  sendSuccess(res, {
    statusCode: 201,
    message: 'Report submitted successfully',
    data: report,
  });
}

export async function listMyReports(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const query = listReportsQuerySchema.parse(req.query);
  const data = await disputesService.listMyReports(req.auth.user.id, query);
  sendSuccess(res, { message: 'Submitted reports retrieved', data });
}

export async function listAdminReports(
  req: Request,
  res: Response
): Promise<void> {
  const query = listReportsQuerySchema.parse(req.query);
  const data = await disputesService.listAdminReports(query);
  sendSuccess(res, { message: 'Platform reports retrieved', data });
}

export async function resolveAdminReport(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { reportId } = reportIdParamSchema.parse(req.params);
  const body = resolveReportBodySchema.parse(req.body);
  const report = await disputesService.resolveReport(
    req.auth.user.id,
    reportId,
    body
  );
  sendSuccess(res, { message: 'Report updated successfully', data: report });
}

export async function openBookingDispute(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { bookingId } = bookingIdParamSchema.parse(req.params);
  const body = openDisputeBodySchema.parse(req.body);
  const dispute = await disputesService.openBookingDispute(
    req.auth.user.id,
    bookingId,
    body
  );
  sendSuccess(res, {
    statusCode: 201,
    message: 'Dispute opened successfully',
    data: dispute,
  });
}

export async function listMyDisputes(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const query = listDisputesQuerySchema.parse(req.query);
  const data = await disputesService.listMyDisputes(req.auth.user.id, query);
  sendSuccess(res, { message: 'Disputes retrieved', data });
}

export async function getDisputeById(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { disputeId } = disputeIdParamSchema.parse(req.params);
  const dispute = await disputesService.getDisputeById(
    req.auth.user.id,
    req.auth.user.roles,
    disputeId
  );
  sendSuccess(res, { message: 'Dispute retrieved', data: dispute });
}

export async function submitDisputeEvidence(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { disputeId } = disputeIdParamSchema.parse(req.params);
  const body = submitDisputeEvidenceBodySchema.parse(req.body);
  const dispute = await disputesService.submitDisputeEvidence(
    req.auth.user.id,
    disputeId,
    body
  );
  sendSuccess(res, {
    statusCode: 201,
    message: 'Dispute evidence submitted',
    data: dispute,
  });
}

export async function listAdminDisputes(
  req: Request,
  res: Response
): Promise<void> {
  const query = listDisputesQuerySchema.parse(req.query);
  const data = await disputesService.listAdminDisputes(query);
  sendSuccess(res, { message: 'Platform disputes retrieved', data });
}

export async function resolveAdminDispute(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { disputeId } = disputeIdParamSchema.parse(req.params);
  const body = resolveDisputeBodySchema.parse(req.body);
  const dispute = await disputesService.resolveAdminDispute(
    req.auth.user.id,
    disputeId,
    body
  );
  sendSuccess(res, { message: 'Dispute resolution updated', data: dispute });
}

export async function createVendorAppeal(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const body = createAppealBodySchema.parse(req.body);
  const appeal = await disputesService.createVendorAppeal(
    req.auth.user.id,
    body
  );
  sendSuccess(res, {
    statusCode: 201,
    message: 'Appeal submitted successfully',
    data: appeal,
  });
}

export async function listMyVendorAppeals(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const query = listAppealsQuerySchema.parse(req.query);
  const data = await disputesService.listMyVendorAppeals(
    req.auth.user.id,
    query
  );
  sendSuccess(res, { message: 'Vendor appeals retrieved', data });
}

export async function listAdminAppeals(
  req: Request,
  res: Response
): Promise<void> {
  const query = listAppealsQuerySchema.parse(req.query);
  const data = await disputesService.listAdminAppeals(query);
  sendSuccess(res, { message: 'Platform appeals retrieved', data });
}

export async function reviewAdminAppeal(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { appealId } = appealIdParamSchema.parse(req.params);
  const body = reviewAppealBodySchema.parse(req.body);
  const appeal = await disputesService.reviewAdminAppeal(
    req.auth.user.id,
    appealId,
    body
  );
  sendSuccess(res, { message: 'Appeal reviewed successfully', data: appeal });
}
