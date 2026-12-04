import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { discoveryService } from './discovery.service.js';
import {
  discoverVendorsQuerySchema,
  suggestionsQuerySchema,
  vendorPortfolioParamsSchema,
  vendorSlugParamSchema,
} from './discovery.validator.js';

export async function listPublicVendors(
  req: Request,
  res: Response
): Promise<void> {
  const query = discoverVendorsQuerySchema.parse(req.query);
  const result = await discoveryService.listPublicVendors(query);
  sendSuccess(res, {
    message: 'Vendors retrieved successfully',
    data: result,
  });
}

export async function getVendorSuggestions(
  req: Request,
  res: Response
): Promise<void> {
  const query = suggestionsQuerySchema.parse(req.query);
  const suggestions = await discoveryService.getSuggestions(query);
  sendSuccess(res, {
    message: 'Suggestions retrieved successfully',
    data: suggestions,
  });
}

export async function getVendorLocations(
  _req: Request,
  res: Response
): Promise<void> {
  const locations = await discoveryService.getLocations();
  sendSuccess(res, {
    message: 'Vendor locations retrieved successfully',
    data: locations,
  });
}

export async function getPublicVendorProfile(
  req: Request,
  res: Response
): Promise<void> {
  const { slug } = vendorSlugParamSchema.parse(req.params);
  const vendor = await discoveryService.getPublicVendorProfile(slug);
  sendSuccess(res, {
    message: 'Vendor profile retrieved successfully',
    data: vendor,
  });
}

export async function getPublicVendorServices(
  req: Request,
  res: Response
): Promise<void> {
  const { slug } = vendorSlugParamSchema.parse(req.params);
  const services = await discoveryService.getPublicVendorServices(slug);
  sendSuccess(res, {
    message: 'Vendor services retrieved successfully',
    data: services,
  });
}

export async function getPublicVendorPortfolios(
  req: Request,
  res: Response
): Promise<void> {
  const { slug } = vendorSlugParamSchema.parse(req.params);
  const portfolios = await discoveryService.getPublicVendorPortfolios(slug);
  sendSuccess(res, {
    message: 'Vendor portfolio retrieved successfully',
    data: portfolios,
  });
}

export async function getPublicVendorPortfolioById(
  req: Request,
  res: Response
): Promise<void> {
  const { slug, portfolioId } = vendorPortfolioParamsSchema.parse(req.params);
  const portfolio = await discoveryService.getPublicVendorPortfolioById(
    slug,
    portfolioId
  );
  sendSuccess(res, {
    message: 'Vendor portfolio item retrieved successfully',
    data: portfolio,
  });
}
