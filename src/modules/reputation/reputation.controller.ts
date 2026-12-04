import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { vendorSlugParamSchema } from '../discovery/discovery.validator.js';
import { reputationService } from './reputation.service.js';
import {
  reputationHistoryQuerySchema,
  vendorIdParamSchema,
} from './reputation.validator.js';

export async function getMyVendorReputation(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const query = reputationHistoryQuerySchema.parse(req.query);
  const data = await reputationService.getMyVendorReputation(
    req.auth.user.id,
    query
  );
  sendSuccess(res, {
    message: 'Vendor reputation retrieved',
    data,
  });
}

export async function getPublicVendorReputation(
  req: Request,
  res: Response
): Promise<void> {
  const { slug } = vendorSlugParamSchema.parse(req.params);
  const data = await reputationService.getPublicVendorReputation(slug);
  sendSuccess(res, {
    message: 'Public vendor reputation retrieved',
    data,
  });
}

export async function adminRecomputeVendorReputation(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { vendorId } = vendorIdParamSchema.parse(req.params);
  const data = await reputationService.adminRecomputeVendorReputation(
    req.auth.user.id,
    vendorId
  );
  sendSuccess(res, {
    message: 'Vendor reputation recomputed',
    data,
  });
}

export async function adminRecomputeAllReputations(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const data = await reputationService.adminRecomputeAllReputations(
    req.auth.user.id
  );
  sendSuccess(res, {
    message: 'All vendor reputations recomputed',
    data,
  });
}
