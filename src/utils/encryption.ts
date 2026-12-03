import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTE_LENGTH = 12; // 96-bit IV recommended for GCM
const AUTH_TAG_BYTE_LENGTH = 16; // 128-bit authentication tag

export interface EncryptedPayload {
  encryptedData: Buffer;
  initializationVector: Buffer;
  authenticationTag: Buffer;
  encryptionKeyVersion: number;
}

function parsePreviousKeys(raw?: string): Map<number, Buffer> {
  const map = new Map<number, Buffer>();
  if (!raw) return map;

  for (const entry of raw.split(',')) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const [versionStr, hexKey] = trimmed.split(':');
    const version = Number(versionStr);
    if (
      !Number.isInteger(version) ||
      version < 1 ||
      !hexKey ||
      !/^[0-9a-fA-F]{64}$/.test(hexKey)
    ) {
      throw new ApiError(
        500,
        'Invalid VERIFICATION_PREVIOUS_ENCRYPTION_KEYS configuration'
      );
    }
    map.set(version, Buffer.from(hexKey, 'hex'));
  }

  return map;
}

function getEncryptionKeyForVersion(version: number): Buffer {
  if (
    version === env.VERIFICATION_ENCRYPTION_KEY_VERSION &&
    env.VERIFICATION_ENCRYPTION_KEY
  ) {
    return Buffer.from(env.VERIFICATION_ENCRYPTION_KEY, 'hex');
  }

  const previousKeys = parsePreviousKeys(
    env.VERIFICATION_PREVIOUS_ENCRYPTION_KEYS
  );
  const rotatedKey = previousKeys.get(version);
  if (rotatedKey) {
    return rotatedKey;
  }

  throw new ApiError(
    503,
    `Verification encryption key for version ${version} is unavailable`
  );
}

export const encryptionUtil = {
  getActiveKeyVersion(): number {
    if (!env.VERIFICATION_ENCRYPTION_KEY) {
      throw new ApiError(
        503,
        'VERIFICATION_ENCRYPTION_KEY is not configured'
      );
    }
    return env.VERIFICATION_ENCRYPTION_KEY_VERSION;
  },

  encryptDocument(
    plaintext: Buffer,
    aadContext: string
  ): EncryptedPayload {
    const keyVersion = this.getActiveKeyVersion();
    const key = getEncryptionKeyForVersion(keyVersion);
    const iv = crypto.randomBytes(IV_BYTE_LENGTH);

    const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
      authTagLength: AUTH_TAG_BYTE_LENGTH,
    });
    cipher.setAAD(Buffer.from(aadContext, 'utf8'));

    const encryptedData = Buffer.concat([
      cipher.update(plaintext),
      cipher.final(),
    ]);
    const authenticationTag = cipher.getAuthTag();

    return {
      encryptedData,
      initializationVector: iv,
      authenticationTag,
      encryptionKeyVersion: keyVersion,
    };
  },

  decryptDocument(
    payload: EncryptedPayload,
    aadContext: string
  ): Buffer {
    const key = getEncryptionKeyForVersion(payload.encryptionKeyVersion);

    if (
      payload.initializationVector.length !== IV_BYTE_LENGTH ||
      payload.authenticationTag.length !== AUTH_TAG_BYTE_LENGTH
    ) {
      throw new ApiError(400, 'Corrupted encrypted document metadata');
    }

    try {
      const decipher = crypto.createDecipheriv(
        ALGORITHM,
        key,
        payload.initializationVector,
        { authTagLength: AUTH_TAG_BYTE_LENGTH }
      );
      decipher.setAAD(Buffer.from(aadContext, 'utf8'));
      decipher.setAuthTag(payload.authenticationTag);

      return Buffer.concat([
        decipher.update(payload.encryptedData),
        decipher.final(),
      ]);
    } catch {
      throw new ApiError(
        500,
        'Document integrity verification failed during decryption'
      );
    }
  },
};
