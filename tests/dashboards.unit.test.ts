import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dashboardQuerySchema } from '../src/modules/dashboards/dashboards.validator.js';

describe('Phase 8.5 — Dashboard Query Validation Unit Tests', () => {
  it('defaults periodDays to 30, coerces string numbers, and rejects out-of-range windows', () => {
    const def = dashboardQuerySchema.parse({});
    assert.equal(def.periodDays, 30);

    const parsed = dashboardQuerySchema.parse({ periodDays: '90' });
    assert.equal(parsed.periodDays, 90);

    assert.equal(dashboardQuerySchema.safeParse({ periodDays: 0 }).success, false);
    assert.equal(dashboardQuerySchema.safeParse({ periodDays: 366 }).success, false);
  });
});
