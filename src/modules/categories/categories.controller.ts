import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { categoriesService } from './categories.service.js';
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from './categories.validator.js';

export async function listActiveCategories(
  _req: Request,
  res: Response
): Promise<void> {
  const categories = await categoriesService.listActiveCategories();

  sendSuccess(res, {
    statusCode: 200,
    message: 'Active categories retrieved successfully',
    data: { categories },
  });
}

export async function createCategory(
  req: Request,
  res: Response
): Promise<void> {
  const category = await categoriesService.createCategory(
    req.body as CreateCategoryInput
  );

  sendSuccess(res, {
    statusCode: 201,
    message: 'Category created successfully',
    data: { category },
  });
}

export async function updateCategory(
  req: Request,
  res: Response
): Promise<void> {
  const categoryId = String(req.params.categoryId);
  const category = await categoriesService.updateCategory(
    categoryId,
    req.body as UpdateCategoryInput
  );

  sendSuccess(res, {
    statusCode: 200,
    message: 'Category updated successfully',
    data: { category },
  });
}
