export const MEDIA_LIMITS = {
  MAX_IMAGE_SIZE_BYTES: 5 * 1024 * 1024, // 5 MB
  MAX_IMAGE_WIDTH: 8192,
  MAX_IMAGE_HEIGHT: 8192,
  MIN_IMAGE_WIDTH: 1,
  MIN_IMAGE_HEIGHT: 1,
  SUPPORTED_FORMATS: ['jpeg', 'png', 'webp'] as const,
  SUPPORTED_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp'] as const,
  MAX_PORTFOLIO_ITEMS_PER_VENDOR: 20,
  MAX_IMAGES_PER_PORTFOLIO_ITEM: 10,
  UPLOAD_RATE_LIMIT_WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  UPLOAD_RATE_LIMIT_MAX_REQUESTS: 30,
} as const;

export type SupportedImageFormat = (typeof MEDIA_LIMITS.SUPPORTED_FORMATS)[number];
