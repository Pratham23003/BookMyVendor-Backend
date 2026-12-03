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
