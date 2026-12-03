import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';

export interface AuditLogFilter {
  actorUserId?: string;
  action?: string;
  targetType?: string;
  targetId?: string;
  page: number;
  limit: number;
}

export const auditRepository = {
  async create(
    tx: Prisma.TransactionClient | typeof prisma,
    data: Prisma.AuditLogCreateInput
  ) {
    return tx.auditLog.create({ data });
  },

  async findPaginated(filter: AuditLogFilter) {
    const where: Prisma.AuditLogWhereInput = {
      ...(filter.actorUserId ? { actorUserId: filter.actorUserId } : {}),
      ...(filter.action ? { action: filter.action } : {}),
      ...(filter.targetType ? { targetType: filter.targetType } : {}),
      ...(filter.targetId ? { targetId: filter.targetId } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.limit,
        take: filter.limit,
        include: {
          actor: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return { items, total };
  },
};
