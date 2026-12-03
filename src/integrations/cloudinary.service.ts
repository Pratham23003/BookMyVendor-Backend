import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ApiError } from '../utils/ApiError.js';

export interface UploadedImageAsset {
  publicId: string;
  secureUrl: string;
  width: number;
  height: number;
  format: string;
  sizeBytes: number;
}

export interface UploadImageOptions {
  folder: string;
  publicId: string;
}

export interface DeleteImageResult {
  deleted: boolean;
  error?: string;
}

let configured = false;

function ensureCloudinaryConfigured(): void {
  if (
    !env.CLOUDINARY_CLOUD_NAME ||
    !env.CLOUDINARY_API_KEY ||
    !env.CLOUDINARY_API_SECRET
  ) {
    throw new ApiError(
      503,
      'Media storage service is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
    );
  }

  if (!configured) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });
    configured = true;
  }
}

export const cloudinaryService = {
  isConfigured(): boolean {
    return Boolean(
      env.CLOUDINARY_CLOUD_NAME &&
        env.CLOUDINARY_API_KEY &&
        env.CLOUDINARY_API_SECRET
    );
  },

  async uploadImage(
    buffer: Buffer,
    options: UploadImageOptions
  ): Promise<UploadedImageAsset> {
    ensureCloudinaryConfigured();

    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          resource_type: 'image',
          folder: options.folder,
          public_id: options.publicId,
          overwrite: false,
          unique_filename: false,
          invalidate: true,
          allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
        },
        (error, response) => {
          if (error || !response) {
            reject(
              error ?? new Error('Cloudinary upload failed without response')
            );
            return;
          }
          resolve(response);
        }
      );

      uploadStream.end(buffer);
    }).catch((error: unknown) => {
      logger.error('Cloudinary image upload failed', {
        folder: options.folder,
        publicId: options.publicId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw new ApiError(502, 'Failed to upload image to media storage');
    });

    return {
      publicId: result.public_id,
      secureUrl: result.secure_url,
      width: result.width,
      height: result.height,
      format: result.format,
      sizeBytes: result.bytes,
    };
  },

  async deleteImage(publicId: string): Promise<DeleteImageResult> {
    try {
      ensureCloudinaryConfigured();
      const response = await cloudinary.uploader.destroy(publicId, {
        resource_type: 'image',
        invalidate: true,
      });

      if (response?.result !== 'ok' && response?.result !== 'not found') {
        logger.warn('Unexpected Cloudinary destroy result', {
          publicId,
          result: response?.result,
        });
        return {
          deleted: false,
          error: `Unexpected destroy result: ${String(response?.result)}`,
        };
      }

      return { deleted: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error('Failed to delete Cloudinary asset (queued for manual/retry cleanup)', {
        publicId,
        error: message,
      });
      return { deleted: false, error: message };
    }
  },
};
