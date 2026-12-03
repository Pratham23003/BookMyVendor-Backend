import { prisma } from '../../config/database.js';
import { Prisma } from '../../generated/prisma/client.js';
import { auditRepository, type AuditLogFilter } from './audit.repository.js';

export interface RecordAuditInput {
  actorUserId: string;
  action: string;
  targetType: string;
  targetId: string;
  previousState?: Record<string, unknown> | null;
  newState?: Record<string, unknown> | null;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
}

export const auditService = {
  async record(
    db: Prisma.TransactionClient | typeof prisma,
    input: RecordAuditInput
  ) {
    return auditRepository.create(db, {
      actor: { connect: { id: input.actorUserId } },
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      previousState: input.previousState
        ? (input.previousState as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      newState: input.newState
        ? (input.newState as Prisma.InputJsonValue)
        : Prisma.JsonNull,
      reason: input.reason ?? null,
      metadata: input.metadata
        ? (input.metadata as Prisma.InputJsonValue)
        : Prisma.JsonNull,
    });
  },

  async listAuditLogs(filter: AuditLogFilter) {
    const { items, total } = await auditRepository.findPaginated(filter);
    return {
      logs: items,
      pagination: {
        page: filter.page,
        limit: filter.limit,
        total,
        totalPages: Math.ceil(total / filter.limit),
      },
    };
  },
};
