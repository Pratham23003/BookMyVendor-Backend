import path from 'node:path';
import { VERIFICATION_LIMITS } from '../config/verification.js';
import { ApiError } from './ApiError.js';
import { validateImageBuffer } from './image-validator.js';

export interface ValidatedVerificationDocument {
  format: 'jpeg' | 'png' | 'pdf';
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
  sizeBytes: number;
  sanitizedFileName: string;
}

function isValidPdfBuffer(buffer: Buffer): boolean {
  if (buffer.length < 16) return false;
  const header = buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') return false;

  const tail = buffer
    .subarray(Math.max(0, buffer.length - 1024))
    .toString('ascii');
  return tail.includes('%%EOF');
}

export function sanitizeDocumentFileName(originalName: string): string {
  const baseName = path.basename(originalName || 'document');
  const cleaned = baseName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, 100);
  return cleaned || 'document';
}

/**
 * Validates verification document binary content (JPEG, PNG, PDF) and size.
 * Never trusts client MIME headers or filename extensions alone.
 */
export function validateVerificationDocumentBuffer(
  buffer: Buffer,
  originalName: string
): ValidatedVerificationDocument {
  if (!buffer || buffer.length === 0) {
    throw ApiError.badRequest('Uploaded verification document is empty');
  }

  if (buffer.length > VERIFICATION_LIMITS.MAX_DOCUMENT_SIZE_BYTES) {
    throw ApiError.badRequest(
      `Verification document exceeds maximum allowed size of ${Math.floor(
        VERIFICATION_LIMITS.MAX_DOCUMENT_SIZE_BYTES / (1024 * 1024)
      )} MB`
    );
  }

  const sanitizedFileName = sanitizeDocumentFileName(originalName);

  if (isValidPdfBuffer(buffer)) {
    return {
      format: 'pdf',
      mimeType: 'application/pdf',
      sizeBytes: buffer.length,
      sanitizedFileName,
    };
  }

  try {
    const imageMeta = validateImageBuffer(buffer);
    if (imageMeta.format === 'jpeg' || imageMeta.format === 'png') {
      return {
        format: imageMeta.format,
        mimeType: imageMeta.format === 'jpeg' ? 'image/jpeg' : 'image/png',
        sizeBytes: buffer.length,
        sanitizedFileName,
      };
    }
  } catch {
    // Fall through to unified rejection below
  }

  throw ApiError.badRequest(
    'Invalid or unsupported verification document. Allowed formats: JPEG, PNG, PDF.'
  );
}
