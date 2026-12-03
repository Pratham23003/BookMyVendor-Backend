import { prisma } from '../../config/database.js';
import type { Prisma } from '../../generated/prisma/client.js';

export const categoriesRepository = {
  async findActive() {
    return prisma.category.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
      },
    });
  },

  async findById(id: string) {
    return prisma.category.findUnique({
      where: { id },
    });
  },

  async findConflicting(name?: string, slug?: string, excludeId?: string) {
    const conditions: Prisma.CategoryWhereInput[] = [];
    if (name) {
      conditions.push({ name: { equals: name, mode: 'insensitive' } });
    }
    if (slug) {
      conditions.push({ slug });
    }
    if (conditions.length === 0) return null;

    return prisma.category.findFirst({
      where: {
        OR: conditions,
        ...(excludeId ? { NOT: { id: excludeId } } : {}),
      },
    });
  },

  async create(data: Prisma.CategoryCreateInput) {
    return prisma.category.create({ data });
  },

  async updateById(id: string, data: Prisma.CategoryUpdateInput) {
    return prisma.category.update({
      where: { id },
      data,
    });
  },

  async upsertBySlug(data: { name: string; slug: string; description: string }) {
    return prisma.category.upsert({
      where: { slug: data.slug },
      update: {
        name: data.name,
        description: data.description,
      },
      create: {
        name: data.name,
        slug: data.slug,
        description: data.description,
        isActive: true,
      },
    });
  },
};
