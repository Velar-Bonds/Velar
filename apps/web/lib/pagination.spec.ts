import { paginationLabel, paginatedQuery, paginationMeta, hasNextPage, hasPrevPage } from './pagination';

describe('pagination helpers', () => {
  it('normalizes a positive query', () => {
    expect(paginatedQuery(2, 20)).toBe('page=2&limit=20');
  });

  it('labels pages and empty totals correctly', () => {
    expect(paginationLabel(1, 20, 340)).toBe('Mostrando 1–20 de 340');
    expect(paginationLabel(3, 20, 42)).toBe('Mostrando 41–42 de 42');
    expect(paginationLabel(1, 20, 0)).toBe('Mostrando 0 de 0');
  });

  it('extracts totalPages in paginationMeta', () => {
    expect(paginationMeta({ data: [], total: 42, page: 2, limit: 20, totalPages: 3 })).toEqual({
      page: 2,
      limit: 20,
      total: 42,
      totalPages: 3,
    });
  });

  it('computes prev/next flags accurately', () => {
    expect(hasPrevPage(1)).toBe(false);
    expect(hasPrevPage(2)).toBe(true);
    expect(hasNextPage(1, 20, 42)).toBe(true);
    expect(hasNextPage(3, 20, 42)).toBe(false);
  });
});
