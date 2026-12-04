import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { enquiryIdParamSchema } from '../enquiries/enquiries.validator.js';
import { quotationsService } from './quotations.service.js';
import {
  createQuotationSchema,
  listQuotationsQuerySchema,
  quotationIdParamSchema,
  quotationReasonBodySchema,
  reviseQuotationSchema,
  updateQuotationSchema,
} from './quotations.validator.js';

export async function createQuotationForEnquiry(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { enquiryId } = enquiryIdParamSchema.parse(req.params);
  const input = createQuotationSchema.parse(req.body);
  const quotation = await quotationsService.createQuotation(
    req.auth.user.id,
    enquiryId,
    input
  );
  sendSuccess(res, {
    statusCode: 201,
    message: 'Quotation draft created successfully',
    data: quotation,
  });
}

export async function listMyQuotations(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const query = listQuotationsQuerySchema.parse(req.query);
  const result = await quotationsService.listMyQuotations(
    req.auth.user.id,
    query
  );
  sendSuccess(res, {
    message: 'Quotations retrieved successfully',
    data: result,
  });
}

export async function getQuotationById(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { quotationId } = quotationIdParamSchema.parse(req.params);
  const quotation = await quotationsService.getQuotationById(
    req.auth.user.id,
    quotationId
  );
  sendSuccess(res, {
    message: 'Quotation retrieved successfully',
    data: quotation,
  });
}

export async function updateDraftQuotation(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { quotationId } = quotationIdParamSchema.parse(req.params);
  const input = updateQuotationSchema.parse(req.body);
  const quotation = await quotationsService.updateDraftQuotation(
    req.auth.user.id,
    quotationId,
    input
  );
  sendSuccess(res, {
    message: 'Quotation draft updated successfully',
    data: quotation,
  });
}

export async function sendQuotation(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { quotationId } = quotationIdParamSchema.parse(req.params);
  const quotation = await quotationsService.sendQuotation(
    req.auth.user.id,
    quotationId
  );
  sendSuccess(res, {
    message: 'Quotation sent successfully',
    data: quotation,
  });
}

export async function reviseQuotation(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { quotationId } = quotationIdParamSchema.parse(req.params);
  const input = reviseQuotationSchema.parse(req.body);
  const quotation = await quotationsService.reviseQuotation(
    req.auth.user.id,
    quotationId,
    input
  );
  sendSuccess(res, {
    statusCode: 201,
    message: 'Quotation revision created successfully',
    data: quotation,
  });
}

export async function acceptQuotation(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { quotationId } = quotationIdParamSchema.parse(req.params);
  const quotation = await quotationsService.acceptQuotation(
    req.auth.user.id,
    quotationId
  );
  sendSuccess(res, {
    message: 'Quotation accepted successfully',
    data: quotation,
  });
}

export async function rejectQuotation(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { quotationId } = quotationIdParamSchema.parse(req.params);
  const body = quotationReasonBodySchema.parse(req.body ?? {});
  const quotation = await quotationsService.rejectQuotation(
    req.auth.user.id,
    quotationId,
    body
  );
  sendSuccess(res, {
    message: 'Quotation rejected successfully',
    data: quotation,
  });
}

export async function withdrawQuotation(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { quotationId } = quotationIdParamSchema.parse(req.params);
  const body = quotationReasonBodySchema.parse(req.body ?? {});
  const quotation = await quotationsService.withdrawQuotation(
    req.auth.user.id,
    quotationId,
    body
  );
  sendSuccess(res, {
    message: 'Quotation withdrawn successfully',
    data: quotation,
  });
}
