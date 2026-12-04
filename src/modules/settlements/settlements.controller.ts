import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { settlementsService } from './settlements.service.js';
import {
  createSettlementBodySchema,
  failSettlementBodySchema,
  listEarningsQuerySchema,
  listSettlementsQuerySchema,
  settlementIdParamSchema,
  updatePlatformSettingsBodySchema,
} from './settlements.validator.js';

export async function getPlatformSettings(
  _req: Request,
  res: Response
): Promise<void> {
  const settings = await settlementsService.getPlatformSettings();
  sendSuccess(res, {
    message: 'Platform settings retrieved',
    data: settings,
  });
}

export async function updatePlatformSettings(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const body = updatePlatformSettingsBodySchema.parse(req.body);
  const settings = await settlementsService.updatePlatformSettings(
    req.auth.user.id,
    body
  );
  sendSuccess(res, {
    message: 'Platform settings updated',
    data: settings,
  });
}

export async function listVendorEarnings(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const query = listEarningsQuerySchema.parse(req.query);
  const data = await settlementsService.listVendorEarnings(
    req.auth.user.id,
    query
  );
  sendSuccess(res, {
    message: 'Vendor earnings retrieved',
    data,
  });
}

export async function listVendorSettlements(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const query = listSettlementsQuerySchema.parse(req.query);
  const data = await settlementsService.listVendorSettlements(
    req.auth.user.id,
    query
  );
  sendSuccess(res, {
    message: 'Vendor settlements retrieved',
    data,
  });
}

export async function getVendorSettlementById(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { settlementId } = settlementIdParamSchema.parse(req.params);
  const settlement = await settlementsService.getVendorSettlementById(
    req.auth.user.id,
    settlementId
  );
  sendSuccess(res, {
    message: 'Vendor settlement retrieved',
    data: settlement,
  });
}

export async function listAdminEarnings(
  req: Request,
  res: Response
): Promise<void> {
  const query = listEarningsQuerySchema.parse(req.query);
  const data = await settlementsService.listAdminEarnings(query);
  sendSuccess(res, {
    message: 'Platform earnings retrieved',
    data,
  });
}

export async function createAdminSettlement(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const body = createSettlementBodySchema.parse(req.body);
  const headerKey = req.header('idempotency-key') ?? undefined;
  const result = await settlementsService.createAndInitiateSettlement(
    req.auth.user.id,
    {
      ...body,
      idempotencyKey: body.idempotencyKey ?? headerKey,
    }
  );
  sendSuccess(res, {
    statusCode: result.idempotentReplay ? 200 : 201,
    message: result.idempotentReplay
      ? 'Settlement retrieved (idempotent replay)'
      : 'Settlement initiated',
    data: result.settlement,
  });
}

export async function listAdminSettlements(
  req: Request,
  res: Response
): Promise<void> {
  const query = listSettlementsQuerySchema.parse(req.query);
  const data = await settlementsService.listAdminSettlements(query);
  sendSuccess(res, {
    message: 'Platform settlements retrieved',
    data,
  });
}

export async function getAdminSettlementById(
  req: Request,
  res: Response
): Promise<void> {
  const { settlementId } = settlementIdParamSchema.parse(req.params);
  const settlement = await settlementsService.getAdminSettlementById(
    settlementId
  );
  sendSuccess(res, {
    message: 'Settlement retrieved',
    data: settlement,
  });
}

export async function completeAdminSettlement(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { settlementId } = settlementIdParamSchema.parse(req.params);
  const result = await settlementsService.completeSettlement(
    req.auth.user.id,
    settlementId
  );
  sendSuccess(res, {
    message: result.idempotentReplay
      ? 'Settlement already completed'
      : 'Settlement completed',
    data: result.settlement,
  });
}

export async function failAdminSettlement(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const { settlementId } = settlementIdParamSchema.parse(req.params);
  const body = failSettlementBodySchema.parse(req.body ?? {});
  const result = await settlementsService.failSettlement(
    req.auth.user.id,
    settlementId,
    body.reason
  );
  sendSuccess(res, {
    message: result.idempotentReplay
      ? 'Settlement already marked failed'
      : 'Settlement marked failed and earnings released',
    data: result.settlement,
  });
}
