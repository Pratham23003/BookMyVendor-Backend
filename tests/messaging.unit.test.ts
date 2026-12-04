import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import {
  listMessagesQuerySchema,
  MESSAGING_LIMITS,
  sendMessageBodySchema,
  socketSendMessagePayloadSchema,
} from '../src/modules/messaging/messaging.validator.js';

describe('Phase 5.2 — Messaging Validation Unit Tests', () => {
  it('trims valid message body and preserves clientMessageId', () => {
    const parsed = sendMessageBodySchema.parse({
      body: '  Hello, are you available for 15 January?  ',
      clientMessageId: 'msg-client-001',
    });
    assert.equal(parsed.body, 'Hello, are you available for 15 January?');
    assert.equal(parsed.clientMessageId, 'msg-client-001');
  });

  it('rejects empty body, oversized body, invalid socket conversationId, and oversized page limit', () => {
    assert.throws(() => sendMessageBodySchema.parse({ body: '   ' }));
    assert.throws(() =>
      sendMessageBodySchema.parse({
        body: 'a'.repeat(MESSAGING_LIMITS.maxMessageLength + 1),
      })
    );
    assert.throws(() =>
      socketSendMessagePayloadSchema.parse({
        conversationId: 'not-a-uuid',
        body: 'Hi',
      })
    );
    assert.throws(() =>
      listMessagesQuerySchema.parse({
        limit: MESSAGING_LIMITS.maxPageLimit + 1,
      })
    );

    const validSocket = socketSendMessagePayloadSchema.parse({
      conversationId: crypto.randomUUID(),
      body: 'Hi there',
    });
    assert.equal(validSocket.body, 'Hi there');
  });
});
