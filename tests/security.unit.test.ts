import assert from 'node:assert/strict';
import express from 'express';
import { describe, it } from 'node:test';
import { ZodError, z } from 'zod';
import { Prisma } from '../src/generated/prisma/client.js';
import { mapErrorToHttp } from '../src/middlewares/error.middleware.js';
import { createSecurityRateLimiter } from '../src/middlewares/rate-limit.middleware.js';
import { resolveRequestId } from '../src/middlewares/request-id.middleware.js';
import { ApiError } from '../src/utils/ApiError.js';

describe('Phase 9 — Security Hardening Unit Tests', () => {
  it('validates incoming X-Request-Id and replaces unsafe or malformed headers with a UUID', () => {
    const valid = resolveRequestId('req_abc-12345.xyz');
    assert.equal(valid, 'req_abc-12345.xyz');

    const tooShort = resolveRequestId('short');
    assert.notEqual(tooShort, 'short');
    assert.match(tooShort, /^[0-9a-f-]{36}$/i);

    const xssHeader = resolveRequestId('<script>alert(1)</script>');
    assert.match(xssHeader, /^[0-9a-f-]{36}$/i);

    const generated = resolveRequestId(undefined);
    assert.match(generated, /^[0-9a-f-]{36}$/i);
  });

  it('sanitizes Prisma and unexpected errors without leaking internals in production', () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError('Unique failed', {
      code: 'P2002',
      clientVersion: '7.10.1',
    });
    const conflictMapped = mapErrorToHttp(p2002, 'production');
    assert.equal(conflictMapped.statusCode, 409);

    const p2025 = new Prisma.PrismaClientKnownRequestError('Missing row', {
      code: 'P2025',
      clientVersion: '7.10.1',
    });
    const notFoundMapped = mapErrorToHttp(p2025, 'production');
    assert.equal(notFoundMapped.statusCode, 404);

    const secretCrash = new Error('postgres://user:secret@host/db connection failed');
    const prodCrash = mapErrorToHttp(secretCrash, 'production');
    assert.equal(prodCrash.statusCode, 500);
    assert.equal(prodCrash.message, 'Internal server error');

    const devCrash = mapErrorToHttp(secretCrash, 'development');
    assert.equal(devCrash.statusCode, 500);
    assert.match(devCrash.message, /connection failed/);

    const zodResult = z.object({ count: z.number() }).safeParse({ count: 'bad' });
    assert.equal(zodResult.success, false);
    const zodMapped = mapErrorToHttp(zodResult.error as ZodError, 'production');
    assert.equal(zodMapped.statusCode, 400);

    const apiMapped = mapErrorToHttp(ApiError.forbidden('Denied'), 'production');
    assert.equal(apiMapped.statusCode, 403);
  });

  it('enforces configurable HTTP rate limiting (429 Too Many Requests)', async () => {
    const testApp = express();
    testApp.use(
      createSecurityRateLimiter({
        windowMs: 60_000,
        max: 2,
        message: 'Rate limit exceeded',
      })
    );
    testApp.get('/ping', (_req, res) => {
      res.status(200).json({ ok: true });
    });

    const srv = await new Promise<import('node:http').Server>((resolve) => {
      const s = testApp.listen(0, () => resolve(s));
    });
    try {
      const addr = srv.address();
      assert.ok(addr && typeof addr === 'object');
      const url = `http://127.0.0.1:${addr.port}/ping`;

      assert.equal((await fetch(url)).status, 200);
      assert.equal((await fetch(url)).status, 200);
      const blocked = await fetch(url);
      assert.equal(blocked.status, 429);
      const body = (await blocked.json()) as { success: boolean; message: string };
      assert.equal(body.success, false);
      assert.equal(body.message, 'Rate limit exceeded');
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });
});
