import type { Response } from 'express';
import type { ErrorDetail } from './ApiError.js';

export interface SuccessEnvelope<T> {
  success: true;
  message: string;
  data: T;
}

export interface ErrorEnvelope {
  success: false;
  message: string;
  errors: ErrorDetail[];
}

export class ApiResponse<T> implements SuccessEnvelope<T> {
  public readonly success = true as const;
  public readonly message: string;
  public readonly data: T;

  constructor(message: string, data: T) {
    this.message = message;
    this.data = data;
  }
}

export function sendSuccess<T>(
  res: Response,
  options: {
    statusCode?: number;
    message: string;
    data: T;
  }
): Response<SuccessEnvelope<T>> {
  const { statusCode = 200, message, data } = options;
  return res.status(statusCode).json(new ApiResponse(message, data));
}
