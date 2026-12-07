import { PaginatedResponse, PaginationParams } from '@velar/types';

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

export function parsePagination(
  page?: string | number,
  limit?: string | number,
): PaginationParams {
  const rawPage = Number(page);
  const rawLimit = Number(limit);
  const parsedPage =
    Number.isFinite(rawPage) && rawPage !== 0
      ? Math.max(1, Math.floor(rawPage))
      : DEFAULT_PAGE;
  const parsedLimit =
    Number.isFinite(rawLimit) && rawLimit !== 0
      ? Math.min(MAX_LIMIT, Math.max(1, Math.floor(rawLimit)))
      : DEFAULT_LIMIT;
  const from = (parsedPage - 1) * parsedLimit;
  const to = from + parsedLimit - 1;
  return { page: parsedPage, limit: parsedLimit, from, to };
}

export function paginatedResponse<T>(
  data: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedResponse<T> {
  const safeTotal = Math.max(0, total);
  const totalPages = limit > 0 ? Math.ceil(safeTotal / limit) : 0;
  return { data, total: safeTotal, page, limit, totalPages };
}
