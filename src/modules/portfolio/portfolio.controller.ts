import type { Request, Response } from 'express';
import { ApiError } from '../../utils/ApiError.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { portfolioService } from './portfolio.service.js';
import type {
  CreatePortfolioInput,
  UpdatePortfolioInput,
} from './portfolio.validator.js';

export async function createPortfolioItem(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const portfolio = await portfolioService.createPortfolioItem(
    req.auth.user.id,
    req.body as CreatePortfolioInput
  );

  sendSuccess(res, {
    statusCode: 201,
    message: 'Portfolio item created successfully',
    data: { portfolio },
  });
}

export async function listMyPortfolios(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const portfolios = await portfolioService.listMyPortfolios(req.auth.user.id);

  sendSuccess(res, {
    statusCode: 200,
    message: 'Portfolio items retrieved successfully',
    data: { portfolios },
  });
}

export async function getMyPortfolioById(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const portfolio = await portfolioService.getMyPortfolioById(
    req.auth.user.id,
    String(req.params.portfolioId)
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Portfolio item retrieved successfully',
    data: { portfolio },
  });
}

export async function updateMyPortfolio(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const portfolio = await portfolioService.updateMyPortfolio(
    req.auth.user.id,
    String(req.params.portfolioId),
    req.body as UpdatePortfolioInput
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Portfolio item updated successfully',
    data: { portfolio },
  });
}

export async function deleteMyPortfolio(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const result = await portfolioService.deleteMyPortfolio(
    req.auth.user.id,
    String(req.params.portfolioId)
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Portfolio item deleted successfully',
    data: result,
  });
}

export async function addPortfolioMedia(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  const altText =
    typeof (req.body as { altText?: unknown })?.altText === 'string'
      ? (req.body as { altText: string }).altText
      : undefined;

  const media = await portfolioService.addPortfolioMedia(
    req.auth.user.id,
    String(req.params.portfolioId),
    files,
    altText
  );

  sendSuccess(res, {
    statusCode: 201,
    message: 'Portfolio media uploaded successfully',
    data: { media },
  });
}

export async function deletePortfolioMedia(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.auth) {
    throw ApiError.unauthorized('Authentication required');
  }

  const result = await portfolioService.deletePortfolioMedia(
    req.auth.user.id,
    String(req.params.portfolioId),
    String(req.params.mediaId)
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Portfolio media deleted successfully',
    data: result,
  });
}
