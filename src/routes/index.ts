import { Router } from 'express';
import { adminAuditRouter } from '../modules/audit/audit.routes.js';
import { authRouter } from '../modules/auth/auth.routes.js';
import {
  adminCategoriesRouter,
  categoriesRouter,
} from '../modules/categories/categories.routes.js';
import { adminVendorsRouter } from '../modules/enforcement/enforcement.routes.js';
import { healthRouter } from '../modules/health/health.routes.js';
import { vendorsRouter } from '../modules/vendors/vendors.routes.js';
import {
  adminStorageRouter,
  adminVerificationsRouter,
} from '../modules/verification/verification.routes.js';

const apiV1Router = Router();

apiV1Router.use('/health', healthRouter);
apiV1Router.use('/auth', authRouter);
apiV1Router.use('/categories', categoriesRouter);
apiV1Router.use('/admin/categories', adminCategoriesRouter);
apiV1Router.use('/admin/verifications', adminVerificationsRouter);
apiV1Router.use('/admin/verification-storage', adminStorageRouter);
apiV1Router.use('/admin/vendors', adminVendorsRouter);
apiV1Router.use('/admin/audit-logs', adminAuditRouter);
apiV1Router.use('/vendors', vendorsRouter);

export { apiV1Router };
