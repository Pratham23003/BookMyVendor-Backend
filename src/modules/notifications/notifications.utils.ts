export const ALL_NOTIFICATION_CATEGORIES = [
  'ENQUIRY',
  'MESSAGE',
  'QUOTATION',
  'BOOKING',
  'PAYMENT',
  'REFUND',
  'SETTLEMENT',
  'REVIEW',
  'DISPUTE',
  'APPEAL',
  'SYSTEM',
] as const;

export type NotificationCategoryName =
  (typeof ALL_NOTIFICATION_CATEGORIES)[number];

export interface EffectiveChannelPreference {
  category: NotificationCategoryName;
  inAppEnabled: boolean;
  emailEnabled: boolean;
}

/**
 * High-signal transactional categories default email notifications ON;
 * chat messages default email OFF to avoid inbox spam unless opted in.
 */
export function getDefaultCategoryPreference(
  category: NotificationCategoryName
): EffectiveChannelPreference {
  return {
    category,
    inAppEnabled: true,
    emailEnabled: category !== 'MESSAGE',
  };
}

export function mergeNotificationPreferences(
  stored: Array<{
    category: NotificationCategoryName;
    inAppEnabled: boolean;
    emailEnabled: boolean;
  }>
): EffectiveChannelPreference[] {
  const map = new Map(stored.map((item) => [item.category, item]));
  return ALL_NOTIFICATION_CATEGORIES.map((category) => {
    const existing = map.get(category);
    return existing ?? getDefaultCategoryPreference(category);
  });
}
