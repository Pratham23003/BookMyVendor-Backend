import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import type {
  IssuePenaltyBodyInput,
  ReasonBodyInput,
  SuspendVendorBodyInput,
} from './enforcement.schema.js';
import { enforcementService } from './enforcement.service.js';

export async function revokeVendorVerification(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { reason } = req.body as ReasonBodyInput;
  const result = await enforcementService.revokeVerification(
    req.auth.user.id,
    String(req.params.vendorId),
    reason
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor verification revoked successfully',
    data: result,
  });
}

export async function adminUnpublishVendor(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { reason } = req.body as ReasonBodyInput;
  const result = await enforcementService.adminUnpublish(
    req.auth.user.id,
    String(req.params.vendorId),
    reason
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor unpublished by administrator',
    data: result,
  });
}

export async function suspendVendor(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const result = await enforcementService.suspendVendor(
    req.auth.user.id,
    String(req.params.vendorId),
    req.body as SuspendVendorBodyInput
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor suspended successfully',
    data: result,
  });
}

export async function reinstateVendor(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { reason } = req.body as ReasonBodyInput;
  const result = await enforcementService.reinstateVendor(
    req.auth.user.id,
    String(req.params.vendorId),
    reason
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor reinstated successfully',
    data: result,
  });
}

export async function banVendor(req: Request, res: Response): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { reason } = req.body as ReasonBodyInput;
  const result = await enforcementService.banVendor(
    req.auth.user.id,
    String(req.params.vendorId),
    reason
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor permanently banned',
    data: result,
  });
}

export async function issueVendorPenalty(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const result = await enforcementService.issuePenalty(
    req.auth.user.id,
    String(req.params.vendorId),
    req.body as IssuePenaltyBodyInput
  );
  sendSuccess(res, {
    statusCode: 201,
    message: 'Vendor penalty issued successfully',
    data: result,
  });
}

export async function listVendorPenalties(
  req: Request,
  res: Response
): Promise<void> {
  const result = await enforcementService.listPenalties(
    String(req.params.vendorId)
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor penalties retrieved successfully',
    data: result,
  });
}

export async function revokeVendorPenalty(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { reason } = req.body as ReasonBodyInput;
  const result = await enforcementService.revokePenalty(
    req.auth.user.id,
    String(req.params.vendorId),
    String(req.params.penaltyId),
    reason
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor penalty revoked successfully',
    data: result,
  });
}
