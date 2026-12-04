import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import { createEnquirySchema } from '../src/modules/enquiries/enquiries.validator.js';

describe('Phase 5.1 — Enquiry Validation Unit Tests', () => {
  const validVendorId = crypto.randomUUID();
  const validServiceId = crypto.randomUUID();

  it('accepts valid enquiry payload with default INR currency', () => {
    const start = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);

    const parsed = createEnquirySchema.parse({
      vendorId: validVendorId,
      serviceId: validServiceId,
      eventType: 'Wedding',
      eventStartAt: start.toISOString(),
      eventEndAt: end.toISOString(),
      eventLocation: 'Grand Palace Lawn',
      eventCity: 'Ludhiana',
      eventState: 'Punjab',
      requirements: 'Full-day wedding candid photography and drone coverage.',
      budgetMinor: 4500000,
    });

    assert.equal(parsed.currency, 'INR');
    assert.equal(parsed.budgetMinor, 4500000);
  });

  it('rejects past eventStartAt, eventEndAt before eventStartAt, and non-positive budgetMinor', () => {
    const past = new Date(Date.now() - 60 * 60 * 1000);
    const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const earlier = new Date(future.getTime() - 60 * 60 * 1000);

    assert.throws(() =>
      createEnquirySchema.parse({
        vendorId: validVendorId,
        eventType: 'Wedding',
        eventStartAt: past.toISOString(),
        eventLocation: 'Hall A',
        eventCity: 'Ludhiana',
        eventState: 'Punjab',
        requirements: 'Need photography for 6 hours.',
      })
    );

    assert.throws(() =>
      createEnquirySchema.parse({
        vendorId: validVendorId,
        eventType: 'Wedding',
        eventStartAt: future.toISOString(),
        eventEndAt: earlier.toISOString(),
        eventLocation: 'Hall A',
        eventCity: 'Ludhiana',
        eventState: 'Punjab',
        requirements: 'Need photography for 6 hours.',
      })
    );

    assert.throws(() =>
      createEnquirySchema.parse({
        vendorId: validVendorId,
        eventType: 'Wedding',
        eventStartAt: future.toISOString(),
        eventLocation: 'Hall A',
        eventCity: 'Ludhiana',
        eventState: 'Punjab',
        requirements: 'Need photography for 6 hours.',
        budgetMinor: 0,
      })
    );
  });
});
