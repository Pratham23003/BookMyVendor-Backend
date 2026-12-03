import { MEDIA_LIMITS, type SupportedImageFormat } from '../config/media.js';
import { ApiError } from './ApiError.js';

export interface ValidatedImageMetadata {
  format: SupportedImageFormat;
  width: number;
  height: number;
  sizeBytes: number;
}

function parsePngDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 24) return null;
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!buffer.subarray(0, 8).equals(pngSig)) return null;
  if (buffer.subarray(12, 16).toString('ascii') !== 'IHDR') return null;

  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  return { width, height };
}

function parseJpegDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return null;
  }

  let offset = 2;
  while (offset + 3 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }

    while (offset < buffer.length && buffer[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= buffer.length) break;

    const marker = buffer[offset]!;
    offset += 1;

    if (marker === 0xd9 || marker === 0xda) {
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }

    if (offset + 2 > buffer.length) break;
    const segmentLength = buffer.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > buffer.length) {
      return null;
    }

    const isSof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;

    if (isSof) {
      if (offset + 7 > buffer.length) return null;
      const height = buffer.readUInt16BE(offset + 3);
      const width = buffer.readUInt16BE(offset + 5);
      return { width, height };
    }

    offset += segmentLength;
  }

  return null;
}

function parseWebpDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 30) return null;
  if (
    buffer.subarray(0, 4).toString('ascii') !== 'RIFF' ||
    buffer.subarray(8, 12).toString('ascii') !== 'WEBP'
  ) {
    return null;
  }

  const chunkHeader = buffer.subarray(12, 16).toString('ascii');

  if (chunkHeader === 'VP8 ') {
    if (buffer.length < 30) return null;
    if (buffer[23] !== 0x9d || buffer[24] !== 0x01 || buffer[25] !== 0x2a) {
      return null;
    }
    const width = buffer.readUInt16LE(26) & 0x3fff;
    const height = buffer.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }

  if (chunkHeader === 'VP8L') {
    if (buffer.length < 25 || buffer[20] !== 0x2f) return null;
    const b0 = buffer[21]!;
    const b1 = buffer[22]!;
    const b2 = buffer[23]!;
    const b3 = buffer[24]!;
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return { width, height };
  }

  if (chunkHeader === 'VP8X') {
    if (buffer.length < 30) return null;
    const width = 1 + (buffer[24]! | (buffer[25]! << 8) | (buffer[26]! << 16));
    const height = 1 + (buffer[27]! | (buffer[28]! << 8) | (buffer[29]! << 16));
    return { width, height };
  }

  return null;
}

/**
 * Validates actual binary image content (magic bytes, structure, and dimensions)
 * rather than trusting file extensions or client MIME headers.
 */
export function validateImageBuffer(buffer: Buffer): ValidatedImageMetadata {
  if (!buffer || buffer.length === 0) {
    throw ApiError.badRequest('Uploaded image file is empty');
  }

  if (buffer.length > MEDIA_LIMITS.MAX_IMAGE_SIZE_BYTES) {
    throw ApiError.badRequest(
      `Image exceeds maximum allowed size of ${MEDIA_LIMITS.MAX_IMAGE_SIZE_BYTES / (1024 * 1024)} MB`
    );
  }

  let format: SupportedImageFormat | null = null;
  let dimensions: { width: number; height: number } | null = null;

  const pngDims = parsePngDimensions(buffer);
  if (pngDims) {
    format = 'png';
    dimensions = pngDims;
  } else {
    const jpegDims = parseJpegDimensions(buffer);
    if (jpegDims) {
      format = 'jpeg';
      dimensions = jpegDims;
    } else {
      const webpDims = parseWebpDimensions(buffer);
      if (webpDims) {
        format = 'webp';
        dimensions = webpDims;
      }
    }
  }

  if (!format || !dimensions) {
    throw ApiError.badRequest(
      'Invalid or unsupported image content. Allowed formats: JPEG, PNG, WebP.'
    );
  }

  const { width, height } = dimensions;
  if (
    width < MEDIA_LIMITS.MIN_IMAGE_WIDTH ||
    height < MEDIA_LIMITS.MIN_IMAGE_HEIGHT ||
    width > MEDIA_LIMITS.MAX_IMAGE_WIDTH ||
    height > MEDIA_LIMITS.MAX_IMAGE_HEIGHT
  ) {
    throw ApiError.badRequest(
      `Image dimensions (${width}x${height}) must be between ${MEDIA_LIMITS.MIN_IMAGE_WIDTH}x${MEDIA_LIMITS.MIN_IMAGE_HEIGHT} and ${MEDIA_LIMITS.MAX_IMAGE_WIDTH}x${MEDIA_LIMITS.MAX_IMAGE_HEIGHT}`
    );
  }

  return {
    format,
    width,
    height,
    sizeBytes: buffer.length,
  };
}
