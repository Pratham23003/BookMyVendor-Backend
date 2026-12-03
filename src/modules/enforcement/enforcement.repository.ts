import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';

export const enforcementRepository = {
  async findActivePenalties(
    vendorId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    const now = new Date();
    return db.vendorPenalty.findMany({
      where: {
        vendorId,
        revokedAt: null,
        startsAt: { lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  async findAllPenalties(vendorId: string) {
    return prisma.vendorPenalty.findMany({
      where: { vendorId },
      orderBy: { createdAt: 'desc' },
      include: {
        issuedBy: { select: { id: true, name: true, email: true } },
        revokedBy: { select: { id: true, name: true, email: true } },
      },
    });
  },

  async findPenaltyByIdForVendor(
    penaltyId: string,
    vendorId: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    return db.vendorPenalty.findFirst({
      where: { id: penaltyId, vendorId },
    });
  },
};
