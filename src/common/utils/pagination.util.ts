
import { BadRequestException } from '@nestjs/common';

export interface PaginationOptions {
  page?: string | number;
  limit?: string | number;
}

export interface PaginationResult {
  page: number;
  limit: number;
  skip: number;
}

export function getPagination(
  options: PaginationOptions,
): PaginationResult {
  const page = Number(options.page ?? 1);
  const limit = Number(options.limit ?? 10);

  if (
    !Number.isInteger(page) ||
    !Number.isInteger(limit) ||
    page < 1 ||
    limit < 1 ||
    limit > 100
  ) {
    throw new BadRequestException(
      'Page must be a positive integer and limit must be between 1 and 100.',
    );
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

export function getPaginationMetadata(
  page: number,
  limit: number,
  totalItems: number,
) {
  const totalPages = Math.ceil(totalItems / limit);

  return {
    currentPage: page,
    limit,
    totalItems,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1 && totalPages > 0,
  };
}
