import type { NextFunction, Request, Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import multer, { MulterError } from 'multer';
import { MEDIA_LIMITS } from '../config/media.js';
import { ApiError } from '../utils/ApiError.js';
import type { ErrorEnvelope } from '../utils/ApiResponse.js';

const allowedMimeTypes = new Set<string>(MEDIA_LIMITS.SUPPORTED_MIME_TYPES);

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MEDIA_LIMITS.MAX_IMAGE_SIZE_BYTES,
    files: MEDIA_LIMITS.MAX_IMAGES_PER_PORTFOLIO_ITEM,
  },
  fileFilter: (_req, file, cb) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      cb(
        ApiError.badRequest(
          'Unsupported file type. Allowed formats: JPEG, PNG, WebP.'
        )
      );
      return;
    }
    cb(null, true);
  },
});

function handleMulterError(
  err: unknown,
  next: NextFunction
): void {
  if (err instanceof MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      next(
        ApiError.badRequest(
          `Image exceeds maximum allowed size of ${MEDIA_LIMITS.MAX_IMAGE_SIZE_BYTES / (1024 * 1024)} MB`
        )
      );
      return;
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      next(
        ApiError.badRequest(
          `Cannot upload more than ${MEDIA_LIMITS.MAX_IMAGES_PER_PORTFOLIO_ITEM} images per request`
        )
      );
      return;
    }
    next(ApiError.badRequest(err.message));
    return;
  }

  next(err);
}

export function uploadSingleImage(fieldName = 'file') {
  const middleware = memoryUpload.single(fieldName);
  return (req: Request, res: Response, next: NextFunction): void => {
    middleware(req, res, (err: unknown) => {
      if (err) {
        handleMulterError(err, next);
        return;
      }
      if (!req.file) {
        next(ApiError.badRequest(`Image file is required in field "${fieldName}"`));
        return;
      }
      next();
    });
  };
}

export function uploadMultipleImages(
  fieldName = 'files',
  maxCount: number = MEDIA_LIMITS.MAX_IMAGES_PER_PORTFOLIO_ITEM
) {
  const middleware = memoryUpload.array(fieldName, maxCount);
  return (req: Request, res: Response, next: NextFunction): void => {
    middleware(req, res, (err: unknown) => {
      if (err) {
        handleMulterError(err, next);
        return;
      }
      const files = req.files as Express.Multer.File[] | undefined;
      if (!files || files.length === 0) {
        next(
          ApiError.badRequest(
            `At least one image file is required in field "${fieldName}"`
          )
        );
        return;
      }
      next();
    });
  };
}

export const uploadRateLimiter = rateLimit({
  windowMs: MEDIA_LIMITS.UPLOAD_RATE_LIMIT_WINDOW_MS,
  limit: MEDIA_LIMITS.UPLOAD_RATE_LIMIT_MAX_REQUESTS,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) =>
    req.auth?.user.id ?? ipKeyGenerator(req.ip ?? '127.0.0.1'),
  handler: (_req: Request, res: Response) => {
    const body: ErrorEnvelope = {
      success: false,
      message: 'Too many upload requests. Please try again later.',
      errors: [],
    };
    res.status(429).json(body);
  },
});
