import { Router } from 'express';
import { adminAuditRouter } from '../modules/audit/audit.routes.js';
import { authRouter } from '../modules/auth/auth.routes.js';
import { bookingsRouter } from '../modules/bookings/bookings.routes.js';
import { dashboardsRouter } from '../modules/dashboards/dashboards.routes.js';
import {
  adminCategoriesRouter,
  categoriesRouter,
} from '../modules/categories/categories.routes.js';
import {
  adminDashboardRouter,
  dashboardsRouter,
} from '../modules/dashboards/dashboards.routes.js';
import { discoveryRouter } from '../modules/discovery/discovery.routes.js';
import { enquiriesRouter } from '../modules/enquiries/enquiries.routes.js';
import { adminVendorsRouter } from '../modules/enforcement/enforcement.routes.js';
import { healthRouter } from '../modules/health/health.routes.js';
import { messagingRouter } from '../modules/messaging/messaging.routes.js';
import {
  paymentsRouter,
  paymentWebhooksRouter,
} from '../modules/payments/payments.routes.js';
import { quotationsRouter } from '../modules/quotations/quotations.routes.js';
import {
  adminReputationRouter,
  publicVendorReputationRouter,
} from '../modules/reputation/reputation.routes.js';
import {
  adminAppealsRouter,
  adminDisputesRouter,
  adminReportsRouter,
  disputesRouter,
  reportsRouter,
} from '../modules/disputes/disputes.routes.js';
import {
  adminNotificationsRouter,
  notificationsRouter,
} from '../modules/notifications/notifications.routes.js';
import {
  adminReviewsRouter,
  publicVendorReviewsRouter,
  reviewsRouter,
} from '../modules/reviews/reviews.routes.js';
import {
  adminBookingsRouter,
  refundsRouter,
} from '../modules/refunds/refunds.routes.js';
import { savedVendorsRouter } from '../modules/saved-vendors/saved-vendors.routes.js';
import {
  adminEarningsRouter,
  adminPlatformSettingsRouter,
  adminSettlementsRouter,
} from '../modules/settlements/settlements.routes.js';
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
// Mount private /vendors/onboard and /vendors/me* before public /:slug discovery routes
apiV1Router.use('/vendors', vendorsRouter);
apiV1Router.use('/vendors', publicVendorReviewsRouter);
apiV1Router.use('/vendors', publicVendorReputationRouter);
apiV1Router.use('/vendors', discoveryRouter);
apiV1Router.use('/users', savedVendorsRouter);
apiV1Router.use('/enquiries', enquiriesRouter);
apiV1Router.use('/conversations', messagingRouter);
apiV1Router.use('/quotations', quotationsRouter);
apiV1Router.use('/bookings', bookingsRouter);
apiV1Router.use('/payments', paymentsRouter);
apiV1Router.use('/refunds', refundsRouter);
apiV1Router.use('/reviews', reviewsRouter);
apiV1Router.use('/reports', reportsRouter);
apiV1Router.use('/disputes', disputesRouter);
apiV1Router.use('/notifications', notificationsRouter);
apiV1Router.use('/dashboards', dashboardsRouter);
apiV1Router.use('/admin/dashboard', adminDashboardRouter);
apiV1Router.use('/admin/notifications', adminNotificationsRouter);
apiV1Router.use('/admin/reviews', adminReviewsRouter);
apiV1Router.use('/admin/reports', adminReportsRouter);
apiV1Router.use('/admin/disputes', adminDisputesRouter);
apiV1Router.use('/admin/appeals', adminAppealsRouter);
apiV1Router.use('/admin/bookings', adminBookingsRouter);
apiV1Router.use('/admin/platform-settings', adminPlatformSettingsRouter);
apiV1Router.use('/admin/earnings', adminEarningsRouter);
apiV1Router.use('/admin/settlements', adminSettlementsRouter);
apiV1Router.use('/admin/reputation', adminReputationRouter);
apiV1Router.use('/webhooks', paymentWebhooksRouter);

export { apiV1Router };
