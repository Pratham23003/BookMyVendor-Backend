import { env } from '../config/env.js';
import { DocumentScanStatus } from '../generated/prisma/enums.js';
import { logger } from '../config/logger.js';

const EICAR_SIGNATURE =
  'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

export interface DocumentScanResult {
  status: DocumentScanStatus;
  reason?: string;
}

/**
 * Malware screening integration boundary.
 *
 * Production requires a dedicated, privacy-preserving internal scanner (e.g., ClamAV daemon)
 * and must NEVER send sensitive identity documents to arbitrary third-party scanning APIs.
 * In development (`MALWARE_SCANNER_MODE=synthetic-dev`), recognizes the standard EICAR test string.
 */
export const documentScannerService = {
  async scanBuffer(buffer: Buffer): Promise<DocumentScanResult> {
    if (
      env.NODE_ENV === 'production' ||
      env.MALWARE_SCANNER_MODE === 'disabled'
    ) {
      logger.warn(
        'Malware scanner is not configured for live scanning; failing closed with SCAN_FAILED'
      );
      return {
        status: DocumentScanStatus.SCAN_FAILED,
        reason: 'Malware scanner is not configured',
      };
    }

    const contentSnippet = buffer
      .subarray(0, Math.min(buffer.length, 4096))
      .toString('ascii');

    if (contentSnippet.includes(EICAR_SIGNATURE)) {
      return {
        status: DocumentScanStatus.INFECTED,
        reason: 'Synthetic EICAR malware test signature detected',
      };
    }

    return {
      status: DocumentScanStatus.CLEAN,
    };
  },
};
