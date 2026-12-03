import { ApiError } from '../../utils/ApiError.js';
import { slugify } from '../../utils/slug.js';
import { categoriesRepository } from './categories.repository.js';
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from './categories.validator.js';

export const INITIAL_CATEGORIES = [
  {
    name: 'Photography',
    slug: 'photography',
    description: 'Wedding, pre-wedding, portrait, and event photography services',
  },
  {
    name: 'Videography',
    slug: 'videography',
    description: 'Cinematic event filming, highlights, and drone coverage',
  },
  {
    name: 'Catering',
    slug: 'catering',
    description: 'Full-service event catering, buffets, and custom menus',
  },
  {
    name: 'Decoration',
    slug: 'decoration',
    description: 'Stage, venue, lighting, and theme event decoration',
  },
  {
    name: 'Makeup and Beauty',
    slug: 'makeup-and-beauty',
    description: 'Bridal makeup, hair styling, and party grooming services',
  },
  {
    name: 'DJ and Music',
    slug: 'dj-and-music',
    description: 'DJs, live bands, sound systems, and entertainment',
  },
  {
    name: 'Floristry',
    slug: 'floristry',
    description: 'Floral arrangements, garlands, bouquets, and venue florals',
  },
  {
    name: 'Event Planning',
    slug: 'event-planning',
    description: 'End-to-end event coordination and vendor management',
  },
] as const;

export const categoriesService = {
  async listActiveCategories() {
    return categoriesRepository.findActive();
  },

  async createCategory(input: CreateCategoryInput) {
    const slug = input.slug ?? slugify(input.name);
    const conflict = await categoriesRepository.findConflicting(input.name, slug);
    if (conflict) {
      throw ApiError.conflict('Category with this name or slug already exists');
    }

    return categoriesRepository.create({
      name: input.name,
      slug,
      description: input.description ?? null,
      isActive: input.isActive ?? true,
    });
  },

  async updateCategory(categoryId: string, input: UpdateCategoryInput) {
    const existing = await categoriesRepository.findById(categoryId);
    if (!existing) {
      throw ApiError.notFound('Category not found');
    }

    if (input.name || input.slug) {
      const conflict = await categoriesRepository.findConflicting(
        input.name,
        input.slug,
        categoryId
      );
      if (conflict) {
        throw ApiError.conflict('Category with this name or slug already exists');
      }
    }

    return categoriesRepository.updateById(categoryId, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.slug !== undefined ? { slug: input.slug } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    });
  },

  async seedInitialCategories() {
    const seeded = [];
    for (const category of INITIAL_CATEGORIES) {
      const record = await categoriesRepository.upsertBySlug(category);
      seeded.push(record);
    }
    return seeded;
  },
};
