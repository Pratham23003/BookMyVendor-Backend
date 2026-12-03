import { prisma } from '../config/database.js';
import { env } from '../config/env.js';
import type { Prisma } from '../generated/prisma/client.js';
import { ApiError } from '../utils/ApiError.js';
import { encryptionUtil } from '../utils/encryption.js';

function buildAadContext(documentId: string, verificationId: string): string {
  return `verification-doc:${verificationId}:${documentId}`;
}

export const verificationStorageService = {
  /**
   * Fail-closed production readiness check for sensitive identity document processing.
   */
  assertReadyForSensitiveDocuments(): void {
    if (!env.VERIFICATION_ENCRYPTION_KEY) {
      throw new ApiError(
        503,
        'Verification document encryption key is not configured'
      );
    }

    if (env.NODE_ENV === 'production') {
      if (
        !env.VERIFICATION_LIVE_COLLECTION_ENABLED ||
        env.MALWARE_SCANNER_MODE === 'disabled' ||
        env.SMS_PROVIDER === 'disabled'
      ) {
        throw new ApiError(
          503,
          'Production verification document collection is disabled until key management, malware scanning, SMS verification, and admin MFA are operational'
        );
      }
    }
  },

  async storeEncryptedContent(
    tx: Prisma.TransactionClient,
    params: {
      documentId: string;
      verificationId: string;
      plaintextBuffer: Buffer;
    }
  ): Promise<void> {
    this.assertReadyForSensitiveDocuments();

    const encrypted = encryptionUtil.encryptDocument(
      params.plaintextBuffer,
      buildAadContext(params.documentId, params.verificationId)
    );

    await tx.verificationDocumentContent.create({
      data: {
        documentId: params.documentId,
        encryptedData: new Uint8Array(encrypted.encryptedData),
        initializationVector: new Uint8Array(encrypted.initializationVector),
        authenticationTag: new Uint8Array(encrypted.authenticationTag),
        encryptionKeyVersion: encrypted.encryptionKeyVersion,
      },
    });
  },

  async retrieveDecryptedContent(params: {
    documentId: string;
    verificationId: string;
  }): Promise<Buffer> {
    this.assertReadyForSensitiveDocuments();

    const content = await prisma.verificationDocumentContent.findUnique({
      where: { documentId: params.documentId },
    });

    if (!content) {
      throw ApiError.notFound('Encrypted document content not found');
    }

    return encryptionUtil.decryptDocument(
      {
        encryptedData: Buffer.from(content.encryptedData),
        initializationVector: Buffer.from(content.initializationVector),
        authenticationTag: Buffer.from(content.authenticationTag),
        encryptionKeyVersion: content.encryptionKeyVersion,
      },
      buildAadContext(params.documentId, params.verificationId)
    );
  },

  async deleteEncryptedContent(
    tx: Prisma.TransactionClient,
    documentId: string
  ): Promise<void> {
    await tx.verificationDocumentContent.deleteMany({
      where: { documentId },
    });
  },
};
