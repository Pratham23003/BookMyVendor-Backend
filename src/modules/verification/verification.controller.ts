import type { Request, Response } from 'express';
import type {
  VerificationApplicationStatus,
  VerificationDocumentType,
  VendorBusinessType,
} from '../../generated/prisma/enums.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { phoneOtpService } from './phone-otp.service.js';
import { listAdminVerificationsQuerySchema } from './verification.schema.js';
import { verificationService } from './verification.service.js';

export async function requestVendorPhoneOtp(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const result = await phoneOtpService.requestPhoneOtp(req.auth.user.id);
  sendSuccess(res, {
    statusCode: 200,
    message: 'Phone verification OTP dispatched',
    data: result,
  });
}

export async function verifyVendorPhoneOtp(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { otp } = req.body as { otp: string };
  const result = await phoneOtpService.verifyPhoneOtp(req.auth.user.id, otp);
  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor phone number verified successfully',
    data: result,
  });
}

export async function createVerificationApplication(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { businessType, consentAccepted } = req.body as {
    businessType: VendorBusinessType;
    consentAccepted: boolean;
  };
  const verification = await verificationService.createDraftApplication(
    req.auth.user.id,
    businessType,
    consentAccepted
  );
  sendSuccess(res, {
    statusCode: 201,
    message: 'Draft verification application created successfully',
    data: { verification },
  });
}

export async function getMyVerification(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const verification = await verificationService.getMyCurrentApplication(
    req.auth.user.id
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Verification status retrieved successfully',
    data: { verification },
  });
}

export async function getMyVerificationHistory(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const history = await verificationService.getMyApplicationHistory(
    req.auth.user.id
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Verification history retrieved successfully',
    data: { history },
  });
}

export async function uploadVerificationDocument(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  if (!req.file) throw ApiError.badRequest('Verification document file is required');
  const { documentType } = req.body as { documentType: VerificationDocumentType };
  const document = await verificationService.uploadVerificationDocument(
    req.auth.user.id,
    documentType,
    req.file
  );
  sendSuccess(res, {
    statusCode: 201,
    message: 'Verification document uploaded and encrypted successfully',
    data: { document },
  });
}

export async function listMyVerificationDocuments(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const documents = await verificationService.listMyVerificationDocuments(
    req.auth.user.id
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Verification documents retrieved successfully',
    data: { documents },
  });
}

export async function deleteMyVerificationDocument(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const result = await verificationService.deleteDraftDocument(
    req.auth.user.id,
    String(req.params.documentId)
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Verification document deleted successfully',
    data: result,
  });
}

export async function submitVerificationApplication(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const verification = await verificationService.submitApplication(
    req.auth.user.id
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Verification application submitted for review',
    data: { verification },
  });
}

export async function withdrawVerificationApplication(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const verification = await verificationService.withdrawApplication(
    req.auth.user.id
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Verification application withdrawn',
    data: { verification },
  });
}

export async function listAdminVerifications(
  req: Request,
  res: Response
): Promise<void> {
  const query = listAdminVerificationsQuerySchema.parse(req.query);
  const result = await verificationService.listAdminVerifications({
    status: query.status as VerificationApplicationStatus | undefined,
    page: query.page,
    limit: query.limit,
  });
  sendSuccess(res, {
    statusCode: 200,
    message: 'Verification applications retrieved successfully',
    data: result,
  });
}

export async function getAdminVerificationDetail(
  req: Request,
  res: Response
): Promise<void> {
  const verification = await verificationService.getAdminVerificationDetail(
    String(req.params.verificationId)
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Verification application details retrieved successfully',
    data: { verification },
  });
}

export async function downloadAdminVerificationDocument(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { buffer, mimeType, sanitizedFileName } =
    await verificationService.downloadAdminVerificationDocument(
      req.auth.user.id,
      String(req.params.verificationId),
      String(req.params.documentId)
    );

  res.setHeader('Content-Type', mimeType);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${sanitizedFileName}"`
  );
  res.status(200).send(buffer);
}

export async function approveAdminVerificationDocument(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const document = await verificationService.reviewDocument(
    req.auth.user.id,
    String(req.params.verificationId),
    String(req.params.documentId),
    'APPROVE'
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Verification document approved',
    data: { document },
  });
}

export async function rejectAdminVerificationDocument(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { reason } = req.body as { reason: string };
  const document = await verificationService.reviewDocument(
    req.auth.user.id,
    String(req.params.verificationId),
    String(req.params.documentId),
    'REJECT',
    reason
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Verification document rejected',
    data: { document },
  });
}

export async function deleteAdminVerificationDocument(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { reason } = req.body as { reason: string };
  const document = await verificationService.adminDeleteDocument(
    req.auth.user.id,
    String(req.params.verificationId),
    String(req.params.documentId),
    reason
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Verification document deleted',
    data: { document },
  });
}

export async function approveVerificationApplication(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { internalReviewNotes } = req.body as { internalReviewNotes?: string };
  const result = await verificationService.approveVerificationApplication(
    req.auth.user.id,
    String(req.params.verificationId),
    internalReviewNotes
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor verification application approved',
    data: result,
  });
}

export async function rejectVerificationApplication(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) throw ApiError.unauthorized('Authentication required');
  const { reason, internalReviewNotes } = req.body as {
    reason: string;
    internalReviewNotes?: string;
  };
  const result = await verificationService.rejectVerificationApplication(
    req.auth.user.id,
    String(req.params.verificationId),
    reason,
    internalReviewNotes
  );
  sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor verification application rejected',
    data: result,
  });
}

export async function getVerificationStorageUsage(
  _req: Request,
  res: Response
): Promise<void> {
  const usage = await verificationService.getStorageUsageStats();
  sendSuccess(res, {
    statusCode: 200,
    message: 'Verification storage usage retrieved successfully',
    data: usage,
  });
}
