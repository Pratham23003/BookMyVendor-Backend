import crypto from 'node:crypto';
import { prisma } from '../../config/database.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  Role,
  VendorOperationalStatus,
  VendorVerificationStatus,
} from '../../generated/prisma/enums.js';
import { cloudinaryService } from '../../integrations/cloudinary.service.js';
import { ApiError } from '../../utils/ApiError.js';
import { validateImageBuffer } from '../../utils/image-validator.js';
import { generateUniqueSlug } from '../../utils/slug.js';
import { auditService } from '../audit/audit.service.js';
import { enforcementService } from '../enforcement/enforcement.service.js';
import { vendorsRepository } from './vendors.repository.js';
import type {
  OnboardVendorInput,
  UpdateVendorProfileInput,
} from './vendors.validator.js';

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

export const vendorsService = {
  async onboardVendor(ownerId: string, input: OnboardVendorInput) {
    const existing = await vendorsRepository.findByOwnerId(ownerId);
    if (existing) {
      throw ApiError.conflict('User already owns a vendor business');
    }

    const slug = await generateUniqueSlug(input.businessName, (candidate) =>
      vendorsRepository.slugExists(candidate)
    );

    try {
      return await prisma.$transaction(async (tx) => {
        const existingInTx = await tx.vendor.findUnique({
          where: { ownerId },
          select: { id: true },
        });
        if (existingInTx) {
          throw ApiError.conflict('User already owns a vendor business');
        }

        const hasGstin = Boolean(input.gstin);

        const vendor = await tx.vendor.create({
          data: {
            ownerId,
            businessName: input.businessName,
            slug,
            description: input.description,
            contactEmail: input.contactEmail,
            phoneNumber: input.phoneNumber,
            addressLine: input.addressLine,
            city: input.city,
            state: input.state,
            postalCode: input.postalCode,
            country: input.country,
            gstin: input.gstin ?? null,
            websiteUrl: input.websiteUrl ?? null,
            socialLinks: input.socialLinks ?? Prisma.JsonNull,
            verificationStatus: hasGstin
              ? VendorVerificationStatus.VERIFIED
              : VendorVerificationStatus.UNVERIFIED,
            verifiedAt: hasGstin ? new Date() : null,
            isPublished: false,
            operationalStatus: VendorOperationalStatus.ACTIVE,
          },
        });

        await tx.userRole.upsert({
          where: {
            userId_role: {
              userId: ownerId,
              role: Role.VENDOR,
            },
          },
          update: {},
          create: {
            userId: ownerId,
            role: Role.VENDOR,
          },
        });

        return vendor;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw ApiError.conflict('User already owns a vendor business');
      }
      throw error;
    }
  },

  async getMyVendorProfile(ownerId: string) {
    const vendor = await vendorsRepository.findByOwnerId(ownerId);
    if (!vendor) {
      throw ApiError.notFound('Vendor profile not found');
    }
    return vendor;
  },

  async assertActiveVendorByOwnerId(ownerId: string) {
    const vendor = await this.getMyVendorProfile(ownerId);
    await enforcementService.assertVendorOperationAllowed(vendor);
    return vendor;
  },

  async updateMyVendorProfile(
    ownerId: string,
    input: UpdateVendorProfileInput
  ) {
    const currentVendor = await this.assertActiveVendorByOwnerId(ownerId);

    const updateData: Prisma.VendorUpdateInput = {};
    if (input.businessName !== undefined) {
      updateData.businessName = input.businessName;
    }
    if (input.description !== undefined) {
      updateData.description = input.description;
    }
    if (input.contactEmail !== undefined) {
      updateData.contactEmail = input.contactEmail;
    }
    if (input.phoneNumber !== undefined) {
      updateData.phoneNumber = input.phoneNumber;
      if (input.phoneNumber !== currentVendor.phoneNumber) {
        updateData.phoneVerified = false;
        updateData.phoneVerifiedAt = null;
      }
    }
    if (input.addressLine !== undefined) {
      updateData.addressLine = input.addressLine;
    }
    if (input.city !== undefined) {
      updateData.city = input.city;
    }
    if (input.state !== undefined) {
      updateData.state = input.state;
    }
    if (input.postalCode !== undefined) {
      updateData.postalCode = input.postalCode;
    }
    if (input.country !== undefined) {
      updateData.country = input.country;
    }
    if (input.gstin !== undefined) {
      updateData.gstin = input.gstin;
      updateData.verificationStatus = VendorVerificationStatus.VERIFIED;
      updateData.verifiedAt = currentVendor.verifiedAt ?? new Date();
    }
    if (input.websiteUrl !== undefined) {
      updateData.websiteUrl = input.websiteUrl;
    }
    if (input.socialLinks !== undefined) {
      updateData.socialLinks =
        input.socialLinks === null ? Prisma.JsonNull : input.socialLinks;
    }

    return vendorsRepository.updateByOwnerId(ownerId, updateData);
  },

  async replaceVendorBrandAsset(
    ownerId: string,
    kind: 'logo' | 'cover',
    buffer: Buffer
  ) {
    validateImageBuffer(buffer);
    const vendor = await this.assertActiveVendorByOwnerId(ownerId);
    const previousPublicId =
      kind === 'logo' ? vendor.logoPublicId : vendor.coverImagePublicId;

    const uploaded = await cloudinaryService.uploadImage(buffer, {
      folder: `bookmyvendor/vendors/${vendor.id}/brand`,
      publicId: `${kind}-${crypto.randomUUID()}`,
    });

    const updateData: Prisma.VendorUpdateInput =
      kind === 'logo'
        ? { logoUrl: uploaded.secureUrl, logoPublicId: uploaded.publicId }
        : {
            coverImageUrl: uploaded.secureUrl,
            coverImagePublicId: uploaded.publicId,
          };

    let updatedVendor;
    try {
      updatedVendor = await vendorsRepository.updateByOwnerId(
        ownerId,
        updateData
      );
    } catch (dbError) {
      await cloudinaryService.deleteImage(uploaded.publicId);
      throw dbError;
    }

    if (previousPublicId && previousPublicId !== uploaded.publicId) {
      await cloudinaryService.deleteImage(previousPublicId);
    }

    return updatedVendor;
  },

  async removeVendorBrandAsset(ownerId: string, kind: 'logo' | 'cover') {
    const vendor = await this.assertActiveVendorByOwnerId(ownerId);
    const previousPublicId =
      kind === 'logo' ? vendor.logoPublicId : vendor.coverImagePublicId;

    const updateData: Prisma.VendorUpdateInput =
      kind === 'logo'
        ? { logoUrl: null, logoPublicId: null }
        : { coverImageUrl: null, coverImagePublicId: null };

    const updatedVendor = await vendorsRepository.updateByOwnerId(
      ownerId,
      updateData
    );

    if (previousPublicId) {
      await cloudinaryService.deleteImage(previousPublicId);
    }

    return updatedVendor;
  },

  async evaluatePublicationEligibility(vendorId: string) {
    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
      include: {
        owner: { select: { status: true } },
      },
    });

    if (!vendor) {
      throw ApiError.notFound('Vendor profile not found');
    }

    const reasons: string[] = [];
    if (vendor.operationalStatus !== VendorOperationalStatus.ACTIVE) {
      reasons.push('Vendor operational status must be ACTIVE');
    }
    if (vendor.owner.status !== 'ACTIVE') {
      reasons.push('Owner user account must be ACTIVE');
    }

    const restrictions = await enforcementService.getActiveRestrictions(vendor.id);
    if (restrictions.hasActivePermanentBan) {
      reasons.push('Vendor is permanently banned');
    }
    if (restrictions.hasActiveSuspension) {
      reasons.push('Vendor is currently suspended');
    }
    if (restrictions.hasActiveUnpublication) {
      reasons.push('Administrative unpublication restriction is active');
    }

    if (
      !vendor.businessName.trim() ||
      !vendor.description.trim() ||
      !vendor.contactEmail.trim() ||
      !vendor.phoneNumber.trim() ||
      !vendor.addressLine.trim() ||
      !vendor.city.trim() ||
      !vendor.state.trim() ||
      !vendor.postalCode.trim()
    ) {
      reasons.push('Essential business profile fields are incomplete');
    }

    const activeServiceCount = await prisma.service.count({
      where: {
        vendorId: vendor.id,
        isActive: true,
        category: { isActive: true },
      },
    });
    if (activeServiceCount < 1) {
      reasons.push(
        'At least one active service in an active category is required before publishing'
      );
    }

    return {
      eligible: reasons.length === 0,
      reasons,
      vendor,
    };
  },

  async publishMyVendorProfile(ownerId: string) {
    const vendor = await this.assertActiveVendorByOwnerId(ownerId);
    const evaluation = await this.evaluatePublicationEligibility(vendor.id);

    if (!evaluation.eligible) {
      throw ApiError.badRequest(
        evaluation.reasons[0] ?? 'Vendor is not eligible for publication',
        evaluation.reasons.map((message) => ({ message }))
      );
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.vendor.update({
        where: { id: vendor.id },
        data: { isPublished: true },
      });
      await auditService.record(tx, {
        actorUserId: ownerId,
        action: 'VENDOR_PUBLISHED',
        targetType: 'Vendor',
        targetId: vendor.id,
        previousState: { isPublished: vendor.isPublished },
        newState: { isPublished: true },
      });
      return updated;
    });
  },

  async unpublishMyVendorProfile(ownerId: string) {
    const vendor = await this.assertActiveVendorByOwnerId(ownerId);
    return prisma.$transaction(async (tx) => {
      const updated = await tx.vendor.update({
        where: { id: vendor.id },
        data: { isPublished: false },
      });
      await auditService.record(tx, {
        actorUserId: ownerId,
        action: 'VENDOR_UNPUBLISHED',
        targetType: 'Vendor',
        targetId: vendor.id,
        previousState: { isPublished: vendor.isPublished },
        newState: { isPublished: false },
      });
      return updated;
    });
  },
};
