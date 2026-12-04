import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../../config/database.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { PHONE_OTP_CONFIG } from '../../config/verification.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendTransactionalEmail } from '../../utils/email.js';
import { vendorsService } from '../vendors/vendors.service.js';

const DEV_SMS_LOG_PATH = path.resolve(process.cwd(), 'logs', 'dev-sms.jsonl');

function hashOtp(otp: string, vendorId: string): string {
  return crypto
    .createHmac('sha256', env.BETTER_AUTH_SECRET)
    .update(`${vendorId}:${otp}`)
    .digest('hex');
}

async function dispatchSms(
  phoneNumber: string,
  contactEmail: string,
  otp: string
): Promise<void> {
  if (env.SMS_PROVIDER === 'disabled') {
    throw new ApiError(
      503,
      'SMS delivery provider is not configured for phone verification'
    );
  }

  if (env.SMS_PROVIDER === 'email-fallback') {
    await sendTransactionalEmail({
      to: contactEmail,
      subject: 'Your BookMyVendor verification OTP',
      text: `Your BookMyVendor verification OTP for ${phoneNumber} is: ${otp}. It expires in ${PHONE_OTP_CONFIG.OTP_EXPIRY_MINUTES} minutes.`,
      actionUrl: '/vendor/dashboard',
      purpose: 'notification',
    });
    return;
  }

  if (env.NODE_ENV === 'production') {
    throw new ApiError(
      503,
      'SMS delivery provider is not configured for phone verification'
    );
  }

  await fs.mkdir(path.dirname(DEV_SMS_LOG_PATH), { recursive: true });
  const record = {
    timestamp: new Date().toISOString(),
    to: phoneNumber,
    purpose: 'vendor-phone-verification',
    otp,
  };
  await fs.appendFile(DEV_SMS_LOG_PATH, `${JSON.stringify(record)}\n`, 'utf8');

  logger.info('Development phone verification OTP captured locally', {
    purpose: 'vendor-phone-verification',
    sink: 'logs/dev-sms.jsonl',
  });
}

export const phoneOtpService = {
  async requestPhoneOtp(ownerId: string) {
    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);

    if (vendor.phoneVerified) {
      throw ApiError.badRequest('Vendor phone number is already verified');
    }

    const latestOtp = await prisma.vendorPhoneOtp.findFirst({
      where: { vendorId: vendor.id },
      orderBy: { createdAt: 'desc' },
    });

    if (latestOtp) {
      const elapsedSeconds =
        (Date.now() - latestOtp.createdAt.getTime()) / 1000;
      if (elapsedSeconds < PHONE_OTP_CONFIG.RESEND_COOLDOWN_SECONDS) {
        throw new ApiError(
          429,
          `Please wait ${Math.ceil(
            PHONE_OTP_CONFIG.RESEND_COOLDOWN_SECONDS - elapsedSeconds
          )} seconds before requesting another OTP`
        );
      }
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const otpHash = hashOtp(otp, vendor.id);
    const expiresAt = new Date(
      Date.now() + PHONE_OTP_CONFIG.OTP_EXPIRY_MINUTES * 60 * 1000
    );

    await prisma.$transaction(async (tx) => {
      await tx.vendorPhoneOtp.updateMany({
        where: { vendorId: vendor.id, consumedAt: null },
        data: { consumedAt: new Date() },
      });

      await tx.vendorPhoneOtp.create({
        data: {
          vendorId: vendor.id,
          phoneNumber: vendor.phoneNumber,
          otpHash,
          expiresAt,
        },
      });
    });

    await dispatchSms(vendor.phoneNumber, vendor.contactEmail, otp);

    return {
      phoneNumber: vendor.phoneNumber,
      expiresAt,
    };
  },

  async verifyPhoneOtp(ownerId: string, otp: string) {
    const vendor = await vendorsService.assertActiveVendorByOwnerId(ownerId);

    const activeOtp = await prisma.vendorPhoneOtp.findFirst({
      where: {
        vendorId: vendor.id,
        phoneNumber: vendor.phoneNumber,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!activeOtp) {
      throw ApiError.badRequest('No active OTP found. Please request a new OTP.');
    }

    if (activeOtp.expiresAt.getTime() < Date.now()) {
      throw ApiError.badRequest('OTP has expired. Please request a new OTP.');
    }

    if (activeOtp.attempts >= PHONE_OTP_CONFIG.MAX_ATTEMPTS) {
      throw ApiError.badRequest(
        'Maximum OTP verification attempts exceeded. Please request a new OTP.'
      );
    }

    const expectedHash = hashOtp(otp, vendor.id);
    const matches = crypto.timingSafeEqual(
      Buffer.from(activeOtp.otpHash, 'hex'),
      Buffer.from(expectedHash, 'hex')
    );

    if (!matches) {
      await prisma.vendorPhoneOtp.update({
        where: { id: activeOtp.id },
        data: { attempts: { increment: 1 } },
      });
      throw ApiError.badRequest('Invalid OTP code');
    }

    const verifiedAt = new Date();
    const updatedVendor = await prisma.$transaction(async (tx) => {
      const consumed = await tx.vendorPhoneOtp.updateMany({
        where: { id: activeOtp.id, consumedAt: null },
        data: { consumedAt: verifiedAt },
      });
      if (consumed.count !== 1) {
        throw ApiError.conflict('OTP has already been consumed');
      }

      return tx.vendor.update({
        where: { id: vendor.id },
        data: {
          phoneVerified: true,
          phoneVerifiedAt: verifiedAt,
        },
      });
    });

    return {
      phoneVerified: updatedVendor.phoneVerified,
      phoneVerifiedAt: updatedVendor.phoneVerifiedAt,
    };
  },
};
