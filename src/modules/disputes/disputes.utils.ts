import crypto from 'node:crypto';

export const ACTIVE_REPORT_STATUSES = ['OPEN', 'UNDER_REVIEW'] as const;
export const ACTIVE_DISPUTE_STATUSES = [
  'OPEN',
  'UNDER_REVIEW',
  'AWAITING_EVIDENCE',
] as const;
export const TERMINAL_DISPUTE_STATUSES = [
  'RESOLVED_FAVOR_CONSUMER',
  'RESOLVED_FAVOR_VENDOR',
  'RESOLVED_SPLIT',
  'DISMISSED',
] as const;
export const ACTIVE_APPEAL_STATUSES = ['PENDING', 'UNDER_REVIEW'] as const;

export const DISPUTABLE_BOOKING_STATUSES = [
  'CONFIRMED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const;

export function generateDisputeReference(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `DSP-${datePart}-${randomPart}`;
}

export function isActiveDisputeStatus(status: string): boolean {
  return (ACTIVE_DISPUTE_STATUSES as readonly string[]).includes(status);
}

export function isTerminalDisputeStatus(status: string): boolean {
  return (TERMINAL_DISPUTE_STATUSES as readonly string[]).includes(status);
}

export function isBookingDisputable(status: string): boolean {
  return (DISPUTABLE_BOOKING_STATUSES as readonly string[]).includes(status);
}
