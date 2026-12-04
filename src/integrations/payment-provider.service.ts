import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export interface CreatePaymentOrderInput {
  paymentId: string;
  bookingReference: string;
  amountMinor: number;
  currency: string;
}

export interface CreatePaymentOrderResult {
  provider: string;
  providerOrderId: string;
  clientPayload: Record<string, unknown>;
}

export interface PaymentProviderAdapter {
  readonly name: string;
  createOrder(
    input: CreatePaymentOrderInput
  ): Promise<CreatePaymentOrderResult>;
  verifyWebhookSignature(rawPayload: string, signature: string | undefined): boolean;
}

const DEV_TEST_FALLBACK_SECRET = 'dev-test-webhook-secret-local-only';

function getDevTestWebhookSecret(): string {
  return env.PAYMENT_WEBHOOK_SECRET ?? DEV_TEST_FALLBACK_SECRET;
}

export function signDevTestWebhookPayload(rawPayload: string): string {
  return crypto
    .createHmac('sha256', getDevTestWebhookSecret())
    .update(rawPayload)
    .digest('hex');
}

const devTestPaymentProvider: PaymentProviderAdapter = {
  name: 'dev-test',

  async createOrder(
    input: CreatePaymentOrderInput
  ): Promise<CreatePaymentOrderResult> {
    if (env.NODE_ENV === 'production') {
      throw ApiError.serviceUnavailable(
        'Development test payment provider cannot be used in production'
      );
    }

    const providerOrderId = `dev_order_${crypto.randomBytes(8).toString('hex')}`;
    return {
      provider: this.name,
      providerOrderId,
      clientPayload: {
        mode: 'dev-test',
        providerOrderId,
        bookingReference: input.bookingReference,
        amountMinor: input.amountMinor,
        currency: input.currency,
      },
    };
  },

  verifyWebhookSignature(
    rawPayload: string,
    signature: string | undefined
  ): boolean {
    if (env.NODE_ENV === 'production') {
      return false;
    }
    if (!signature) {
      return false;
    }
    const expected = signDevTestWebhookPayload(rawPayload);
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(sigBuf, expBuf);
  },
};

export const paymentProviderService = {
  getActiveProvider(): PaymentProviderAdapter {
    if (env.NODE_ENV === 'production' || env.PAYMENT_PROVIDER === 'disabled') {
      throw ApiError.serviceUnavailable(
        'Payment gateway is not configured for live transactions'
      );
    }
    return devTestPaymentProvider;
  },

  getProviderByName(providerName: string): PaymentProviderAdapter {
    if (env.NODE_ENV === 'production' || env.PAYMENT_PROVIDER === 'disabled') {
      throw ApiError.serviceUnavailable(
        'Payment gateway is not configured for live transactions'
      );
    }
    if (providerName !== 'dev-test') {
      throw ApiError.badRequest(`Unsupported payment provider: ${providerName}`);
    }
    return devTestPaymentProvider;
  },
};
