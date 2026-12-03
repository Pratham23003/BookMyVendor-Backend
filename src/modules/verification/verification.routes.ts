import {
  type NextFunction,
  type Request,
  type Response,
  Router,
} from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import multer, { MulterError } from 'multer';
import {
  PHONE_OTP_CONFIG,
  VERIFICATION_LIMITS,
} from '../../config/verification.js';
import { Role } from '../../generated/prisma/enums.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import { ApiError } from '../../utils/ApiError.js';
import type { ErrorEnvelope } from '../../utils/ApiResponse.js';
import {
  approveAdminVerificationDocument,
  approveVerificationApplication,
  createVerificationApplication,
  deleteAdminVerificationDocument,
  deleteMyVerificationDocument,
  downloadAdminVerificationDocument,
  getAdminVerificationDetail,
  getMyVerification,
  getMyVerificationHistory,
  getVerificationStorageUsage,
  listAdminVerifications,
  listMyVerificationDocuments,
  rejectAdminVerificationDocument,
  rejectVerificationApplication,
  requestVendorPhoneOtp,
  submitVerificationApplication,
  uploadVerificationDocument,
  verifyVendorPhoneOtp,
  withdrawVerificationApplication,
} from './verification.controller.js';
import {
  adminReasonSchema,
  adminRejectSchema,
  adminReviewNotesSchema,
  createVerificationSchema,
  documentIdParamSchema,
  listAdminVerificationsQuerySchema,
  uploadVerificationDocBodySchema,
  verificationDocumentParamsSchema,
  verificationIdParamSchema,
  verifyPhoneOtpSchema,
} from './verification.schema.js';

const allowedDocMimes = new Set<string>(VERIFICATION_LIMITS.SUPPORTED_MIME_TYPES);

const verificationUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: VERIFICATION_LIMITS.MAX_DOCUMENT_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!allowedDocMimes.has(file.mimetype)) {
      cb(
        ApiError.badRequest(
          'Unsupported verification document type. Allowed formats: JPEG, PNG, PDF.'
        )
      );
      return;
    }
    cb(null, true);
  },
}).single('file');

function uploadVerificationFileMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  verificationUpload(req, res, (err: unknown) => {
    if (err instanceof MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(
          ApiError.badRequest(
            `Verification document exceeds maximum allowed size of ${Math.floor(
              VERIFICATION_LIMITS.MAX_DOCUMENT_SIZE_BYTES / (1024 * 1024)
            )} MB`
          )
        );
        return;
      }
      next(ApiError.badRequest(err.message));
      return;
    }
    if (err) {
      next(err);
      return;
    }
    if (!req.file) {
      next(ApiError.badRequest('Document file is required in field "file"'));
      return;
    }
    next();
  });
}

function makeRateLimiter(windowMs: number, limit: number, message: string) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req: Request) =>
      req.auth?.user.id ?? ipKeyGenerator(req.ip ?? '127.0.0.1'),
    handler: (_req: Request, res: Response) => {
      const body: ErrorEnvelope = {
        success: false,
        message,
        errors: [],
      };
      res.status(429).json(body);
    },
  });
}

const verificationUploadLimiter = makeRateLimiter(
  VERIFICATION_LIMITS.UPLOAD_RATE_LIMIT_WINDOW_MS,
  VERIFICATION_LIMITS.UPLOAD_RATE_LIMIT_MAX_REQUESTS,
  'Too many verification document uploads. Please try again later.'
);

const phoneOtpLimiter = makeRateLimiter(
  PHONE_OTP_CONFIG.RATE_LIMIT_WINDOW_MS,
  PHONE_OTP_CONFIG.RATE_LIMIT_MAX_REQUESTS,
  'Too many OTP requests. Please try again later.'
);

const adminSensitiveLimiter = makeRateLimiter(
  VERIFICATION_LIMITS.ADMIN_SENSITIVE_RATE_LIMIT_WINDOW_MS,
  VERIFICATION_LIMITS.ADMIN_SENSITIVE_RATE_LIMIT_MAX_REQUESTS,
  'Too many sensitive administrative requests. Please try again later.'
);

function requireRecentAdminAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }
  const sessionAgeSeconds =
    (Date.now() - req.auth.session.expiresAt.getTime() + 7 * 24 * 60 * 60 * 1000) /
    1000;
  if (sessionAgeSeconds > VERIFICATION_LIMITS.ADMIN_RECENT_AUTH_MAX_AGE_SECONDS) {
    throw ApiError.forbidden(
      'Recent administrator authentication is required to access sensitive documents'
    );
  }
  next();
}

const vendorVerificationRouter = Router();
vendorVerificationRouter.use(requireAuth, requireRoles(Role.VENDOR));

/**
 * @openapi
 * /vendors/me/verification/phone/request-otp:
 *   post:
 *     tags: [Verification]
 *     summary: Request phone ownership OTP for vendor business phone number
 *     responses:
 *       200: { description: OTP dispatched }
 */
vendorVerificationRouter.post(
  '/phone/request-otp',
  phoneOtpLimiter,
  requestVendorPhoneOtp
);

/**
 * @openapi
 * /vendors/me/verification/phone/verify-otp:
 *   post:
 *     tags: [Verification]
 *     summary: Verify vendor business phone number with 6-digit OTP
 *     responses:
 *       200: { description: Phone verified }
 */
vendorVerificationRouter.post(
  '/phone/verify-otp',
  phoneOtpLimiter,
  validateRequest({ body: verifyPhoneOtpSchema }),
  verifyVendorPhoneOtp
);

/**
 * @openapi
 * /vendors/me/verification:
 *   post:
 *     tags: [Verification]
 *     summary: Create a draft verification application
 *     responses:
 *       201: { description: Draft verification created }
 */
vendorVerificationRouter.post(
  '/',
  validateRequest({ body: createVerificationSchema }),
  createVerificationApplication
);

/**
 * @openapi
 * /vendors/me/verification:
 *   get:
 *     tags: [Verification]
 *     summary: Get current or latest verification application
 *     responses:
 *       200: { description: Verification application retrieved }
 */
vendorVerificationRouter.get('/', getMyVerification);

/**
 * @openapi
 * /vendors/me/verification/history:
 *   get:
 *     tags: [Verification]
 *     summary: List verification application history
 *     responses:
 *       200: { description: History retrieved }
 */
vendorVerificationRouter.get('/history', getMyVerificationHistory);

/**
 * @openapi
 * /vendors/me/verification/documents:
 *   post:
 *     tags: [Verification]
 *     summary: Upload and encrypt a verification document (JPEG, PNG, PDF up to 2 MB)
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [file, documentType]
 *             properties:
 *               file: { type: string, format: binary }
 *               documentType: { type: string }
 *     responses:
 *       201: { description: Document uploaded and encrypted }
 */
vendorVerificationRouter.post(
  '/documents',
  verificationUploadLimiter,
  uploadVerificationFileMiddleware,
  validateRequest({ body: uploadVerificationDocBodySchema }),
  uploadVerificationDocument
);

/**
 * @openapi
 * /vendors/me/verification/documents:
 *   get:
 *     tags: [Verification]
 *     summary: List metadata of uploaded verification documents (no binary content)
 *     responses:
 *       200: { description: Documents metadata retrieved }
 */
vendorVerificationRouter.get('/documents', listMyVerificationDocuments);

/**
 * @openapi
 * /vendors/me/verification/documents/{documentId}:
 *   delete:
 *     tags: [Verification]
 *     summary: Delete a document from a DRAFT verification application
 *     parameters:
 *       - in: path
 *         name: documentId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: Document deleted }
 */
vendorVerificationRouter.delete(
  '/documents/:documentId',
  validateRequest({ params: documentIdParamSchema }),
  deleteMyVerificationDocument
);

/**
 * @openapi
 * /vendors/me/verification/submit:
 *   post:
 *     tags: [Verification]
 *     summary: Submit draft verification application for administrative review
 *     responses:
 *       200: { description: Application submitted }
 */
vendorVerificationRouter.post('/submit', submitVerificationApplication);

/**
 * @openapi
 * /vendors/me/verification/withdraw:
 *   post:
 *     tags: [Verification]
 *     summary: Withdraw an active verification application
 *     responses:
 *       200: { description: Application withdrawn }
 */
vendorVerificationRouter.post('/withdraw', withdrawVerificationApplication);

const adminVerificationsRouter = Router();
adminVerificationsRouter.use(requireAuth, requireRoles(Role.ADMIN));

/**
 * @openapi
 * /admin/verifications:
 *   get:
 *     tags: [Admin Verification]
 *     summary: List vendor verification applications (metadata only)
 *     responses:
 *       200: { description: Applications retrieved }
 */
adminVerificationsRouter.get(
  '/',
  validateRequest({ query: listAdminVerificationsQuerySchema }),
  listAdminVerifications
);

/**
 * @openapi
 * /admin/verifications/{verificationId}:
 *   get:
 *     tags: [Admin Verification]
 *     summary: Get verification application details and document metadata
 *     parameters:
 *       - in: path
 *         name: verificationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: Details retrieved }
 */
adminVerificationsRouter.get(
  '/:verificationId',
  validateRequest({ params: verificationIdParamSchema }),
  getAdminVerificationDetail
);

/**
 * @openapi
 * /admin/verifications/{verificationId}/documents/{documentId}:
 *   get:
 *     tags: [Admin Verification]
 *     summary: Decrypt and download a sensitive verification document (ADMIN only)
 *     parameters:
 *       - in: path
 *         name: verificationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: documentId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Decrypted binary document stream
 *         headers:
 *           Cache-Control:
 *             schema: { type: string, example: no-store }
 *         content:
 *           application/pdf:
 *             schema: { type: string, format: binary }
 *           image/png:
 *             schema: { type: string, format: binary }
 *           image/jpeg:
 *             schema: { type: string, format: binary }
 */
adminVerificationsRouter.get(
  '/:verificationId/documents/:documentId',
  adminSensitiveLimiter,
  requireRecentAdminAuth,
  validateRequest({ params: verificationDocumentParamsSchema }),
  downloadAdminVerificationDocument
);

adminVerificationsRouter.post(
  '/:verificationId/documents/:documentId/approve',
  adminSensitiveLimiter,
  validateRequest({ params: verificationDocumentParamsSchema }),
  approveAdminVerificationDocument
);

adminVerificationsRouter.post(
  '/:verificationId/documents/:documentId/reject',
  adminSensitiveLimiter,
  validateRequest({
    params: verificationDocumentParamsSchema,
    body: adminReasonSchema,
  }),
  rejectAdminVerificationDocument
);

adminVerificationsRouter.delete(
  '/:verificationId/documents/:documentId',
  adminSensitiveLimiter,
  validateRequest({
    params: verificationDocumentParamsSchema,
    body: adminReasonSchema,
  }),
  deleteAdminVerificationDocument
);

adminVerificationsRouter.post(
  '/:verificationId/approve',
  adminSensitiveLimiter,
  validateRequest({
    params: verificationIdParamSchema,
    body: adminReviewNotesSchema,
  }),
  approveVerificationApplication
);

adminVerificationsRouter.post(
  '/:verificationId/reject',
  adminSensitiveLimiter,
  validateRequest({
    params: verificationIdParamSchema,
    body: adminRejectSchema,
  }),
  rejectVerificationApplication
);

const adminStorageRouter = Router();
adminStorageRouter.use(requireAuth, requireRoles(Role.ADMIN));
adminStorageRouter.get('/usage', getVerificationStorageUsage);

export {
  adminStorageRouter,
  adminVerificationsRouter,
  vendorVerificationRouter,
};
