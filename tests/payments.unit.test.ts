import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  paymentProviderService,
  signDevTestWebhookPayload,
} from '../src/integrations/payment-provider.service.js';
import {
  initiateBalancePaymentBodySchema,
  paymentWebhookPayloadSchema,
} from '../src/modules/payments/payments.validator.js';

describe('Phase 7.1 — Payment Provider & Validation Unit Tests', () => {
  it('verifies HMAC-SHA256 webhook signatures and rejects tampered payloads', () => {
    const adapter = paymentProviderService.getActiveProvider();
    const raw = JSON.stringify({ eventId: 'evt_1', amountMinor: 100000 });
    const sig = signDevTestWebhookPayload(raw);

    assert.equal(adapter.verifyWebhookSignature(raw, sig), true);
    assert.equal(
      adapter.verifyWebhookSignature(
        JSON.stringify({ eventId: 'evt_1', amountMinor: 999999 }),
        sig
      ),
      false
    );
    assert.equal(adapter.verifyWebhookSignature(raw, 'bad-signature'), false);
    assert.equal(adapter.verifyWebhookSignature(raw, undefined), false);
  });

  it('rejects invalid payment amounts and malformed webhook payloads', () => {
    assert.throws(() =>
      initiateBalancePaymentBodySchema.parse({ amountMinor: 0 })
    );
    assert.throws(() =>
      initiateBalancePaymentBodySchema.parse({ amountMinor: -500 })
    );
    assert.throws(() =>
      paymentWebhookPayloadSchema.parse({
        eventId: 'e1',
        eventType: 'payment.succeeded',
        providerOrderId: 'ord_1',
        amountMinor: 0,
        currency: 'INR',
      })
    );
  });
});
