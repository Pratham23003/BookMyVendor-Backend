import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { vendorsService } from './vendors.service.js';
import type {
  OnboardVendorInput,
  UpdateVendorProfileInput,
} from './vendors.validator.js';

export async function onboardVendor(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const vendor = await vendorsService.onboardVendor(
    req.auth.user.id,
    req.body as OnboardVendorInput
  );

  sendSuccess(res, {
    statusCode: 201,
    message: 'Vendor onboarding completed successfully',
    data: { vendor },
  });
}

export async function getMyVendorProfile(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const vendor = await vendorsService.getMyVendorProfile(req.auth.user.id);

  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor profile retrieved successfully',
    data: { vendor },
  });
}

export async function updateMyVendorProfile(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const vendor = await vendorsService.updateMyVendorProfile(
    req.auth.user.id,
    req.body as UpdateVendorProfileInput
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor profile updated successfully',
    data: { vendor },
  });
}

export async function uploadVendorLogo(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  if (!req.file) {
    throw ApiError.badRequest('Logo image file is required');
  }

  const vendor = await vendorsService.replaceVendorBrandAsset(
    req.auth.user.id,
    'logo',
    req.file.buffer
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor logo updated successfully',
    data: { vendor },
  });
}

export async function deleteVendorLogo(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const vendor = await vendorsService.removeVendorBrandAsset(
    req.auth.user.id,
    'logo'
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor logo removed successfully',
    data: { vendor },
  });
}

export async function uploadVendorCover(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  if (!req.file) {
    throw ApiError.badRequest('Cover image file is required');
  }

  const vendor = await vendorsService.replaceVendorBrandAsset(
    req.auth.user.id,
    'cover',
    req.file.buffer
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor cover image updated successfully',
    data: { vendor },
  });
}

export async function deleteVendorCover(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const vendor = await vendorsService.removeVendorBrandAsset(
    req.auth.user.id,
    'cover'
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor cover image removed successfully',
    data: { vendor },
  });
}

export async function publishMyVendorProfile(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const vendor = await vendorsService.publishMyVendorProfile(req.auth.user.id);

  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor profile published successfully',
    data: { vendor },
  });
}

export async function unpublishMyVendorProfile(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const vendor = await vendorsService.unpublishMyVendorProfile(
    req.auth.user.id
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor profile unpublished successfully',
    data: { vendor },
  });
}
