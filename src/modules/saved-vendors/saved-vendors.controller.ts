import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { savedVendorsService } from './saved-vendors.service.js';
import {
  listSavedVendorsQuerySchema,
  savedVendorParamSchema,
} from './saved-vendors.validator.js';

export async function saveVendor(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { vendorId } = savedVendorParamSchema.parse(req.params);
  const result = await savedVendorsService.saveVendor(req.auth.user.id, vendorId);
  sendSuccess(res, {
    statusCode: 201,
    message: 'Vendor saved successfully',
    data: result,
  });
}

export async function listSavedVendors(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const query = listSavedVendorsQuerySchema.parse(req.query);
  const result = await savedVendorsService.listSavedVendors(
    req.auth.user.id,
    query
  );
  sendSuccess(res, {
    message: 'Saved vendors retrieved successfully',
    data: result,
  });
}

export async function removeSavedVendor(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { vendorId } = savedVendorParamSchema.parse(req.params);
  const result = await savedVendorsService.removeSavedVendor(
    req.auth.user.id,
    vendorId
  );
  sendSuccess(res, {
    message: 'Vendor removed from saved list',
    data: result,
  });
}
