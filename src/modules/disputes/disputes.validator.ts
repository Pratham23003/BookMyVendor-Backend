import { z } from 'zod';
import {
  AppealStatus,
  DisputeStatus,
  ReportReason,
  ReportStatus,
  ReportTargetType,
} from '../../generated/prisma/enums.js';

export const reportIdParamSchema = z.object({
  reportId: z.string().uuid('Invalid reportId format'),
});

export const disputeIdParamSchema = z.object({
  disputeId: z.string().uuid('Invalid disputeId format'),
});

export const appealIdParamSchema = z.object({
  appealId: z.string().uuid('Invalid appealId format'),
});

export const createReportBodySchema = z.object({
  targetType: z.nativeEnum(ReportTargetType),
  targetId: z.string().trim().min(1, 'targetId is required').max(120),
  reason: z.nativeEnum(ReportReason),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(2000),
  evidenceUrls: z.array(z.string().url()).max(10).optional(),
});

export const resolveReportBodySchema = z.object({
  status: z.enum([
    ReportStatus.UNDER_REVIEW,
    ReportStatus.RESOLVED_ACTION_TAKEN,
    ReportStatus.DISMISSED,
  ]),
  resolutionNotes: z
    .string()
    .trim()
    .min(3, 'Resolution notes must be at least 3 characters')
    .max(1000),
});

export const listReportsQuerySchema = z.object({
  status: z.nativeEnum(ReportStatus).optional(),
  targetType: z.nativeEnum(ReportTargetType).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const DISPUTE_CATEGORIES = [
  'SERVICE_NOT_DELIVERED',
  'POOR_QUALITY',
  'DAMAGE_OR_LOSS',
  'PAYMENT_OR_REFUND',
  'CANCELLATION_DISAGREEMENT',
  'OTHER',
] as const;

export const openDisputeBodySchema = z.object({
  category: z.enum(DISPUTE_CATEGORIES),
  summary: z.string().trim().min(5).max(160),
  description: z.string().trim().min(10).max(3000),
  disputedAmountMinor: z.number().int().positive().optional(),
});

export const submitDisputeEvidenceBodySchema = z.object({
  note: z.string().trim().min(5).max(2000),
  attachments: z
    .array(
      z.object({
        url: z.string().url(),
        label: z.string().trim().min(1).max(120).optional(),
      })
    )
    .max(10)
    .optional(),
});

export const resolveDisputeBodySchema = z.object({
  status: z.enum([
    DisputeStatus.UNDER_REVIEW,
    DisputeStatus.AWAITING_EVIDENCE,
    DisputeStatus.RESOLVED_FAVOR_CONSUMER,
    DisputeStatus.RESOLVED_FAVOR_VENDOR,
    DisputeStatus.RESOLVED_SPLIT,
    DisputeStatus.DISMISSED,
  ]),
  resolutionNotes: z.string().trim().min(5).max(2000),
  outcomeAction: z.string().trim().max(120).optional(),
  reverseAvailableVendorEarning: z.boolean().optional().default(false),
});

export const listDisputesQuerySchema = z.object({
  status: z.nativeEnum(DisputeStatus).optional(),
  bookingId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const createAppealBodySchema = z.object({
  penaltyId: z.string().uuid('Invalid penaltyId format').optional(),
  reason: z.string().trim().min(10).max(2000),
  supportingNotes: z.string().trim().max(2000).optional(),
});

export const reviewAppealBodySchema = z.object({
  status: z.enum([
    AppealStatus.UNDER_REVIEW,
    AppealStatus.APPROVED,
    AppealStatus.REJECTED,
  ]),
  decisionNotes: z.string().trim().min(3).max(1500),
});

export const listAppealsQuerySchema = z.object({
  status: z.nativeEnum(AppealStatus).optional(),
  vendorId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type CreateReportInput = z.infer<typeof createReportBodySchema>;
export type ResolveReportInput = z.infer<typeof resolveReportBodySchema>;
export type ListReportsQuery = z.infer<typeof listReportsQuerySchema>;
export type OpenDisputeInput = z.infer<typeof openDisputeBodySchema>;
export type SubmitDisputeEvidenceInput = z.infer<
  typeof submitDisputeEvidenceBodySchema
>;
export type ResolveDisputeInput = z.infer<typeof resolveDisputeBodySchema>;
export type ListDisputesQuery = z.infer<typeof listDisputesQuerySchema>;
export type CreateAppealInput = z.infer<typeof createAppealBodySchema>;
export type ReviewAppealInput = z.infer<typeof reviewAppealBodySchema>;
export type ListAppealsQuery = z.infer<typeof listAppealsQuerySchema>;
