import crypto from 'node:crypto';
import { prisma } from '../../config/database.js';
import { MEDIA_LIMITS } from '../../config/media.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  cloudinaryService,
  type UploadedImageAsset,
} from '../../integrations/cloudinary.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { validateImageBuffer } from '../../utils/image-validator.js';
import { vendorsService } from '../vendors/vendors.service.js';
import { portfolioRepository } from './portfolio.repository.js';
import type {
  CreatePortfolioInput,
  UpdatePortfolioInput,
} from './portfolio.validator.js';

async function cleanupCloudinaryAssets(publicIds: string[]): Promise<void> {
  if (publicIds.length === 0) return;
  await Promise.allSettled(
    publicIds.map((publicId) => cloudinaryService.deleteImage(publicId))
  );
}

export const portfolioService = {
  async createPortfolioItem(ownerId: string, input: CreatePortfolioInput) {
    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);

    return prisma.$transaction(
      async (tx) => {
        // Serialize concurrent portfolio creations for the same vendor
        await tx.$queryRaw`SELECT id FROM "vendor" WHERE id = ${vendor.id} FOR UPDATE`;

        const currentCount = await tx.portfolio.count({
          where: { vendorId: vendor.id },
        });

        if (currentCount >= MEDIA_LIMITS.MAX_PORTFOLIO_ITEMS_PER_VENDOR) {
          throw ApiError.badRequest(
            `Maximum limit of ${MEDIA_LIMITS.MAX_PORTFOLIO_ITEMS_PER_VENDOR} portfolio items reached`
          );
        }

        return tx.portfolio.create({
          data: {
            vendorId: vendor.id,
            title: input.title,
            description: input.description,
            eventType: input.eventType ?? null,
            eventDate: input.eventDate ?? null,
            location: input.location ?? null,
          },
          include: {
            media: {
              orderBy: { displayOrder: 'asc' },
            },
          },
        });
      },
      { maxWait: 10000, timeout: 15000 }
    );
  },

  async listMyPortfolios(ownerId: string) {
    const vendor = await vendorsService.getMyVendorProfile(ownerId);
    return portfolioRepository.findAllByVendorId(vendor.id);
  },

  async getMyPortfolioById(ownerId: string, portfolioId: string) {
    const vendor = await vendorsService.getMyVendorProfile(ownerId);
    const portfolio = await portfolioRepository.findByIdForVendor(
      portfolioId,
      vendor.id
    );
    if (!portfolio) {
      throw ApiError.notFound('Portfolio item not found');
    }
    return portfolio;
  },

  async updateMyPortfolio(
    ownerId: string,
    portfolioId: string,
    input: UpdatePortfolioInput
  ) {
    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);
    const existing = await portfolioRepository.findByIdForVendor(
      portfolioId,
      vendor.id
    );
    if (!existing) {
      throw ApiError.notFound('Portfolio item not found');
    }

    const updateData: Prisma.PortfolioUpdateInput = {};
    if (input.title !== undefined) updateData.title = input.title;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.eventType !== undefined) updateData.eventType = input.eventType;
    if (input.eventDate !== undefined) updateData.eventDate = input.eventDate;
    if (input.location !== undefined) updateData.location = input.location;

    return portfolioRepository.updateById(existing.id, updateData);
  },

  async deleteMyPortfolio(ownerId: string, portfolioId: string) {
    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);
    const existing = await portfolioRepository.findByIdForVendor(
      portfolioId,
      vendor.id
    );
    if (!existing) {
      throw ApiError.notFound('Portfolio item not found');
    }

    const publicIds = existing.media.map((item) => item.publicId);
    await portfolioRepository.deleteById(existing.id);
    await cleanupCloudinaryAssets(publicIds);

    return { id: existing.id };
  },

  async addPortfolioMedia(
    ownerId: string,
    portfolioId: string,
    files: Express.Multer.File[],
    altText?: string
  ) {
    // 1. Validate binary content & dimensions of every file before uploading anything
    for (const file of files) {
      validateImageBuffer(file.buffer);
    }

    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);
    const portfolio = await portfolioRepository.findByIdForVendor(
      portfolioId,
      vendor.id
    );
    if (!portfolio) {
      throw ApiError.notFound('Portfolio item not found');
    }

    if (
      portfolio.media.length + files.length >
      MEDIA_LIMITS.MAX_IMAGES_PER_PORTFOLIO_ITEM
    ) {
      throw ApiError.badRequest(
        `A portfolio item can have at most ${MEDIA_LIMITS.MAX_IMAGES_PER_PORTFOLIO_ITEM} images`
      );
    }

    // 2. Upload to Cloudinary; clean up partial uploads if any file fails
    const uploadedAssets: UploadedImageAsset[] = [];
    const folder = `bookmyvendor/vendors/${vendor.id}/portfolio/${portfolio.id}`;

    try {
      for (const file of files) {
        const asset = await cloudinaryService.uploadImage(file.buffer, {
          folder,
          publicId: `media-${crypto.randomUUID()}`,
        });
        uploadedAssets.push(asset);
      }
    } catch (uploadError) {
      await cleanupCloudinaryAssets(uploadedAssets.map((a) => a.publicId));
      throw uploadError;
    }

    // 3. Persist atomically with row lock on parent portfolio; compensate on DB failure
    try {
      return await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "portfolio" WHERE id = ${portfolio.id} AND "vendorId" = ${vendor.id} FOR UPDATE`;

        const existingMedia = await tx.portfolioMedia.findMany({
          where: { portfolioId: portfolio.id },
          select: { displayOrder: true },
          orderBy: { displayOrder: 'desc' },
        });

        if (
          existingMedia.length + uploadedAssets.length >
          MEDIA_LIMITS.MAX_IMAGES_PER_PORTFOLIO_ITEM
        ) {
          throw ApiError.badRequest(
            `A portfolio item can have at most ${MEDIA_LIMITS.MAX_IMAGES_PER_PORTFOLIO_ITEM} images`
          );
        }

        const nextOrder =
          existingMedia.length > 0 ? (existingMedia[0]?.displayOrder ?? 0) + 1 : 0;

        const created = [];
        for (let i = 0; i < uploadedAssets.length; i += 1) {
          const asset = uploadedAssets[i]!;
          const row = await tx.portfolioMedia.create({
            data: {
              portfolioId: portfolio.id,
              publicId: asset.publicId,
              secureUrl: asset.secureUrl,
              width: asset.width,
              height: asset.height,
              format: asset.format,
              sizeBytes: asset.sizeBytes,
              altText: altText ?? null,
              displayOrder: nextOrder + i,
            },
          });
          created.push(row);
        }

        return created;
      });
    } catch (dbError) {
      await cleanupCloudinaryAssets(uploadedAssets.map((a) => a.publicId));
      throw dbError;
    }
  },

  async deletePortfolioMedia(
    ownerId: string,
    portfolioId: string,
    mediaId: string
  ) {
    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);
    const media = await portfolioRepository.findMediaByIdForVendor(
      mediaId,
      portfolioId,
      vendor.id
    );
    if (!media) {
      throw ApiError.notFound('Portfolio media not found');
    }

    await portfolioRepository.deleteMediaById(media.id);
    await cloudinaryService.deleteImage(media.publicId);

    return { id: media.id };
  },
};
