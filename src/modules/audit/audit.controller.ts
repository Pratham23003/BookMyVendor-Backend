import type { Request, Response } from 'express';
import { z } from 'zod';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { auditService } from './audit.service.js';

export const listAuditLogsQuerySchema = z.object({
  actorUserId: z.string().min(1).optional(),
  action: z.string().min(1).optional(),
  targetType: z.string().min(1).optional(),
  targetId: z.string().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export async function listAuditLogs(
  req: Request,
  res: Response
): Promise<void> {
  const query = listAuditLogsQuerySchema.parse(req.query);
  const result = await auditService.listAuditLogs(query);

  sendSuccess(res, {
    statusCode: 200,
    message: 'Audit logs retrieved successfully',
    data: result,
  });
}
