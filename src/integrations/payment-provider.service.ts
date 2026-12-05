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

export interface CreateRefundInput {
  refundId: string;
  providerPaymentId: string;
  amountMinor: number;
  currency: string;
  reason?: string | null;
}

export interface CreateRefundResult {
  provider: string;
  providerRefundId: string;
  rawResponse: Record<string, unknown>;
}

export interface CreatePayoutInput {
  settlementId: string;
  settlementReference: string;
  vendorId: string;
  amountMinor: number;
  currency: string;
}

export interface CreatePayoutResult {
  provider: string;
  providerPayoutId: string;
  rawResponse: Record<string, unknown>;
}

export interface PaymentProviderAdapter {
  readonly name: string;
  createOrder(
    input: CreatePaymentOrderInput
  ): Promise<CreatePaymentOrderResult>;
  createRefund(input: CreateRefundInput): Promise<CreateRefundResult>;
  createPayout(input: CreatePayoutInput): Promise<CreatePayoutResult>;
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

  async createRefund(input: CreateRefundInput): Promise<CreateRefundResult> {
    if (env.NODE_ENV === 'production') {
      throw ApiError.serviceUnavailable(
        'Development test refund provider cannot be used in production'
      );
    }

    const providerRefundId = `dev_refund_${crypto.randomBytes(8).toString('hex')}`;
    return {
      provider: this.name,
      providerRefundId,
      rawResponse: {
        mode: 'dev-test',
        providerRefundId,
        providerPaymentId: input.providerPaymentId,
        amountMinor: input.amountMinor,
        currency: input.currency,
      },
    };
  },

  async createPayout(input: CreatePayoutInput): Promise<CreatePayoutResult> {
    if (env.NODE_ENV === 'production') {
      throw ApiError.serviceUnavailable(
        'Development test payout provider cannot be used in production'
      );
    }

    const providerPayoutId = `dev_payout_${crypto.randomBytes(8).toString('hex')}`;
    return {
      provider: this.name,
      providerPayoutId,
      rawResponse: {
        mode: 'dev-test',
        providerPayoutId,
        settlementReference: input.settlementReference,
        vendorId: input.vendorId,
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

export function verifyRazorpayCheckoutSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const secret = env.RAZORPAY_KEY_SECRET;
  if (!secret || !params.signature) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');
  const sigBuf = Buffer.from(params.signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

function getRazorpayAuthHeader(): string {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw ApiError.serviceUnavailable(
      'Razorpay credentials are not configured'
    );
  }
  const token = Buffer.from(
    `${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`
  ).toString('base64');
  return `Basic ${token}`;
}

const razorpayPaymentProvider: PaymentProviderAdapter = {
  name: 'razorpay',

  async createOrder(
    input: CreatePaymentOrderInput
  ): Promise<CreatePaymentOrderResult> {
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: getRazorpayAuthHeader(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: input.amountMinor,
        currency: input.currency,
        receipt: input.bookingReference.slice(0, 40),
        notes: {
          paymentId: input.paymentId,
          bookingReference: input.bookingReference,
        },
      }),
    });

    const data = (await response.json()) as {
      id?: string;
      amount?: number;
      currency?: string;
      error?: { description?: string };
    };

    if (!response.ok || !data.id) {
      throw ApiError.serviceUnavailable(
        data.error?.description ?? 'Failed to create Razorpay order'
      );
    }

    return {
      provider: this.name,
      providerOrderId: data.id,
      clientPayload: {
        mode: 'razorpay',
        keyId: env.RAZORPAY_KEY_ID,
        orderId: data.id,
        amountMinor: data.amount ?? input.amountMinor,
        currency: data.currency ?? input.currency,
        bookingReference: input.bookingReference,
      },
    };
  },

  async createRefund(input: CreateRefundInput): Promise<CreateRefundResult> {
    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(input.providerPaymentId)}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: getRazorpayAuthHeader(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: input.amountMinor,
          notes: {
            refundId: input.refundId,
            ...(input.reason ? { reason: input.reason } : {}),
          },
        }),
      }
    );

    const data = (await response.json()) as {
      id?: string;
      error?: { description?: string };
    };

    if (!response.ok || !data.id) {
      if (
        env.NODE_ENV !== 'production' &&
        env.RAZORPAY_KEY_ID?.startsWith('rzp_test_')
      ) {
        const fallbackRefundId = `rfnd_test_${crypto.randomBytes(8).toString('hex')}`;
        return {
          provider: this.name,
          providerRefundId: fallbackRefundId,
          rawResponse: {
            mode: 'razorpay-test-fallback',
            providerRefundId: fallbackRefundId,
            razorpayError: data.error ?? null,
          },
        };
      }
      throw ApiError.serviceUnavailable(
        data.error?.description ?? 'Failed to create Razorpay refund'
      );
    }

    return {
      provider: this.name,
      providerRefundId: data.id,
      rawResponse: data as Record<string, unknown>,
    };
  },

  async createPayout(_input: CreatePayoutInput): Promise<CreatePayoutResult> {
    throw ApiError.serviceUnavailable(
      'Automated Razorpay Route/X payouts require activated payout account configuration'
    );
  },

  verifyWebhookSignature(
    rawPayload: string,
    signature: string | undefined
  ): boolean {
    const secret = env.RAZORPAY_WEBHOOK_SECRET ?? env.PAYMENT_WEBHOOK_SECRET;
    if (!secret || !signature) {
      return false;
    }
    const expected = crypto
      .createHmac('sha256', secret)
      .update(rawPayload)
      .digest('hex');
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
    if (env.PAYMENT_PROVIDER === 'disabled') {
      throw ApiError.serviceUnavailable(
        'Payment gateway is not configured for live transactions'
      );
    }
    if (env.PAYMENT_PROVIDER === 'razorpay') {
      return razorpayPaymentProvider;
    }
    if (env.NODE_ENV === 'production') {
      throw ApiError.serviceUnavailable(
        'Payment gateway is not configured for live transactions'
      );
    }
    return devTestPaymentProvider;
  },

  getProviderByName(providerName: string): PaymentProviderAdapter {
    if (env.PAYMENT_PROVIDER === 'disabled') {
      throw ApiError.serviceUnavailable(
        'Payment gateway is not configured for live transactions'
      );
    }
    if (providerName === 'razorpay') {
      return razorpayPaymentProvider;
    }
    if (providerName === 'dev-test') {
      if (env.NODE_ENV === 'production') {
        throw ApiError.serviceUnavailable(
          'Payment gateway is not configured for live transactions'
        );
      }
      return devTestPaymentProvider;
    }
    throw ApiError.badRequest(`Unsupported payment provider: ${providerName}`);
  },
};
