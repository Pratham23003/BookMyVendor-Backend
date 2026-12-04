import path from 'node:path';
import { fileURLToPath } from 'node:url';
import swaggerJsdoc from 'swagger-jsdoc';
import { env } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const modulesGlob = path
  .resolve(__dirname, '../modules/**/*.routes.{ts,js}')
  .replace(/\\/g, '/');

const swaggerOptions: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'BookMyVendor API',
      version: '1.0.0',
      description:
        'REST API for BookMyVendor — Event Vendor Marketplace. "Find the right people for your perfect event."',
    },
    servers: [
      {
        url: `http://localhost:${env.PORT}/api/v1`,
        description: 'Local development server (API v1)',
      },
    ],
    tags: [
      {
        name: 'Health',
        description: 'Service liveness and database readiness endpoints',
      },
      {
        name: 'Auth',
        description:
          'Session profile and role-protected authorization endpoints (Better Auth cookie auth is mounted at /api/auth/*)',
      },
      {
        name: 'Categories',
        description:
          'Public active service categories and ADMIN category management',
      },
      {
        name: 'Vendors',
        description: 'Vendor onboarding and private business profile management',
      },
      {
        name: 'Discovery',
        description: 'Public vendor discovery, search, filtering, ranking, and profiles',
      },
      {
        name: 'Saved Vendors',
        description: 'Authenticated user saved vendor bookmarks',
      },
      {
        name: 'Enquiries',
        description: 'Consumer enquiries and vendor enquiry lifecycle management',
      },
      {
        name: 'Messaging',
        description: 'Persistent consumer-vendor conversations, REST history, and Socket.IO real-time messaging',
      },
      {
        name: 'Quotations',
        description: 'Customized vendor quotations, revisions, expiry, and consumer acceptance/rejection',
      },
      {
        name: 'Bookings',
        description: 'Vendor-approved booking lifecycle, deadlines, cancellations, and completion',
      },
      {
        name: 'Payments',
        description: 'Advance/balance payment initiation, transaction history, and signed provider webhooks',
      },
      {
        name: 'Refunds',
        description: 'Cancellation refund allocation, provider refund webhooks, and administrative cancellations',
      },
      {
        name: 'Settlements',
        description: 'Platform commission settings, vendor earnings ledger, and payout settlements',
      },
      {
        name: 'Reviews',
        description: 'Verified completed-booking reviews, vendor replies, rating aggregates, and moderation',
      },
      {
        name: 'Reputation',
        description: 'Composite vendor reputation scores, tiers, snapshot history, and discovery ranking',
      },
      {
        name: 'Trust & Safety',
        description: 'Content abuse reports, booking disputes with evidence and settlement hold, and enforcement appeals',
      },
      {
        name: 'Notifications',
        description: 'In-app & email notifications, real-time unread tracking, channel preferences, and admin announcements',
      },
      {
        name: 'Dashboards',
        description: 'Role-scoped Consumer, Vendor, and Admin operational, funnel, and financial overview APIs',
      },
      {
        name: 'Services',
        description: 'Vendor-owned service management (indicative pricing)',
      },
      {
        name: 'Portfolio',
        description: 'Vendor portfolio items and Cloudinary image uploads',
      },
      {
        name: 'Verification',
        description: 'Vendor phone OTP and verification application workflows',
      },
      {
        name: 'Admin Verification',
        description: 'Administrative verification review and encrypted document retrieval',
      },
      {
        name: 'Admin Enforcement',
        description: 'Warnings, ranking penalties, revocation, suspension, reinstatement, and bans',
      },
      {
        name: 'Audit',
        description: 'Append-only administrative audit logs',
      },
    ],
    components: {
      schemas: {
        ErrorDetail: {
          type: 'object',
          properties: {
            field: {
              type: 'string',
              example: 'email',
            },
            message: {
              type: 'string',
              example: 'Invalid email address',
            },
          },
          required: ['message'],
        },
        SuccessResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: true,
            },
            message: {
              type: 'string',
              example: 'Operation completed successfully',
            },
            data: {
              type: 'object',
              additionalProperties: true,
            },
          },
          required: ['success', 'message', 'data'],
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: false,
            },
            message: {
              type: 'string',
              example: 'Something went wrong',
            },
            errors: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/ErrorDetail',
              },
            },
          },
          required: ['success', 'message', 'errors'],
        },
        HealthStatus: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              example: 'healthy',
            },
          },
          required: ['status'],
        },
        DatabaseHealthStatus: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              example: 'ready',
            },
            database: {
              type: 'string',
              example: 'connected',
            },
          },
          required: ['status', 'database'],
        },
      },
    },
  },
  apis: [modulesGlob],
};

export const swaggerSpec = swaggerJsdoc(swaggerOptions);
