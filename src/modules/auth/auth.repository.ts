import { prisma } from '../../config/database.js';
import type { Role } from '../../generated/prisma/enums.js';

export const authRepository = {
  async findUserWithRolesById(userId: string) {
    return prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        image: true,
        status: true,
        createdAt: true,
        roles: {
          select: {
            role: true,
            assignedAt: true,
          },
        },
      },
    });
  },

  async assignRole(userId: string, role: Role) {
    return prisma.userRole.upsert({
      where: {
        userId_role: {
          userId,
          role,
        },
      },
      update: {},
      create: {
        userId,
        role,
      },
    });
  },
};
