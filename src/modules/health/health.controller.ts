import type { Request, Response } from 'express';
import { checkDatabaseHealth } from '../../config/database.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';

export function getHealth(_req: Request, res: Response): void {
  sendSuccess(res, {
    statusCode: 200,
    message: 'BookMyVendor API is running',
    data: {
      status: 'healthy',
    },
  });
}

export async function getDatabaseHealth(
  _req: Request,
  res: Response
): Promise<void> {
  const dbHealth = await checkDatabaseHealth();

  if (!dbHealth.connected) {
    const errorMessage =
      env.NODE_ENV === 'development' && dbHealth.error
        ? dbHealth.error
        : 'Unable to connect to PostgreSQL';

    throw new ApiError(503, 'Database is unavailable', [
      {
        field: 'database',
        message: errorMessage,
      },
    ]);
  }

  sendSuccess(res, {
    statusCode: 200,
    message: 'Database connection is healthy',
    data: {
      status: 'ready',
      database: 'connected',
    },
  });
}
