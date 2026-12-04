import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ALL_NOTIFICATION_CATEGORIES,
  getDefaultCategoryPreference,
  mergeNotificationPreferences,
} from '../src/modules/notifications/notifications.utils.js';
import {
  adminBroadcastBodySchema,
  updatePreferencesBodySchema,
} from '../src/modules/notifications/notifications.validator.js';

describe('Phase 8.4 — Notifications Unit Tests', () => {
  it('computes default preferences (email off for noisy MESSAGE category) and merges overrides', () => {
    const msgDefault = getDefaultCategoryPreference('MESSAGE');
    assert.equal(msgDefault.inAppEnabled, true);
    assert.equal(msgDefault.emailEnabled, false);

    const bookingDefault = getDefaultCategoryPreference('BOOKING');
    assert.equal(bookingDefault.inAppEnabled, true);
    assert.equal(bookingDefault.emailEnabled, true);

    const merged = mergeNotificationPreferences([
      { category: 'MESSAGE', inAppEnabled: true, emailEnabled: true },
      { category: 'BOOKING', inAppEnabled: false, emailEnabled: false },
    ]);
    assert.equal(merged.length, ALL_NOTIFICATION_CATEGORIES.length);
    assert.equal(
      merged.find((m) => m.category === 'MESSAGE')?.emailEnabled,
      true
    );
    assert.equal(
      merged.find((m) => m.category === 'BOOKING')?.inAppEnabled,
      false
    );
  });

  it('validates preference updates and admin broadcast payloads', () => {
    assert.equal(
      updatePreferencesBodySchema.safeParse({
        preferences: [
          { category: 'BOOKING', inAppEnabled: true, emailEnabled: false },
        ],
      }).success,
      true
    );

    assert.equal(
      adminBroadcastBodySchema.safeParse({
        title: 'Scheduled maintenance',
        body: 'Maintenance window at 02:00 UTC.',
      }).success,
      false
    );

    assert.equal(
      adminBroadcastBodySchema.safeParse({
        targetRole: 'VENDOR',
        title: 'Tax update reminder',
        body: 'Please verify your billing settings.',
      }).success,
      true
    );
  });
});
