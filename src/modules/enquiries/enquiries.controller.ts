import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { enquiriesService } from './enquiries.service.js';
import {
  createEnquirySchema,
  enquiryIdParamSchema,
  enquiryReasonBodySchema,
  listEnquiriesQuerySchema,
} from './enquiries.validator.js';

export async function createEnquiry(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const input = createEnquirySchema.parse(req.body);
  const enquiry = await enquiriesService.createEnquiry(req.auth.user.id, input);
  sendSuccess(res, {
    statusCode: 201,
    message: 'Enquiry submitted successfully',
    data: enquiry,
  });
}

export async function listMyConsumerEnquiries(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const query = listEnquiriesQuerySchema.parse(req.query);
  const result = await enquiriesService.listConsumerEnquiries(
    req.auth.user.id,
    query
  );
  sendSuccess(res, {
    message: 'Consumer enquiries retrieved successfully',
    data: result,
  });
}

export async function listMyVendorEnquiries(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const query = listEnquiriesQuerySchema.parse(req.query);
  const result = await enquiriesService.listVendorEnquiries(
    req.auth.user.id,
    query
  );
  sendSuccess(res, {
    message: 'Vendor enquiries retrieved successfully',
    data: result,
  });
}

export async function getEnquiryById(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { enquiryId } = enquiryIdParamSchema.parse(req.params);
  const enquiry = await enquiriesService.getEnquiryById(
    req.auth.user.id,
    enquiryId
  );
  sendSuccess(res, {
    message: 'Enquiry retrieved successfully',
    data: enquiry,
  });
}

export async function declineEnquiry(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { enquiryId } = enquiryIdParamSchema.parse(req.params);
  const body = enquiryReasonBodySchema.parse(req.body ?? {});
  const enquiry = await enquiriesService.declineEnquiry(
    req.auth.user.id,
    enquiryId,
    body
  );
  sendSuccess(res, {
    message: 'Enquiry declined successfully',
    data: enquiry,
  });
}

export async function cancelEnquiry(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { enquiryId } = enquiryIdParamSchema.parse(req.params);
  const body = enquiryReasonBodySchema.parse(req.body ?? {});
  const enquiry = await enquiriesService.cancelEnquiry(
    req.auth.user.id,
    enquiryId,
    body
  );
  sendSuccess(res, {
    message: 'Enquiry cancelled successfully',
    data: enquiry,
  });
}

export async function closeEnquiry(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { enquiryId } = enquiryIdParamSchema.parse(req.params);
  const enquiry = await enquiriesService.closeEnquiry(
    req.auth.user.id,
    enquiryId
  );
  sendSuccess(res, {
    message: 'Enquiry closed successfully',
    data: enquiry,
  });
}
