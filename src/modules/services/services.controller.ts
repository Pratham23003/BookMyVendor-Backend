import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { servicesService } from './services.service.js';
import type {
  CreateServiceInput,
  UpdateServiceInput,
} from './services.validator.js';

export async function createService(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const service = await servicesService.createService(
    req.auth.user.id,
    req.body as CreateServiceInput
  );

  sendSuccess(res, {
    statusCode: 201,
    message: 'Service created successfully',
    data: { service },
  });
}

export async function listMyServices(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const includeInactive = req.query.includeInactive === 'true';
  const services = await servicesService.listMyServices(
    req.auth.user.id,
    includeInactive
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor services retrieved successfully',
    data: { services },
  });
}

export async function getMyServiceById(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const serviceId = String(req.params.serviceId);
  const service = await servicesService.getMyServiceById(
    req.auth.user.id,
    serviceId
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Service retrieved successfully',
    data: { service },
  });
}

export async function updateMyService(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const serviceId = String(req.params.serviceId);
  const service = await servicesService.updateMyService(
    req.auth.user.id,
    serviceId,
    req.body as UpdateServiceInput
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Service updated successfully',
    data: { service },
  });
}

export async function deactivateMyService(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const serviceId = String(req.params.serviceId);
  const service = await servicesService.deactivateMyService(
    req.auth.user.id,
    serviceId
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Service deactivated successfully',
    data: { service },
  });
}
