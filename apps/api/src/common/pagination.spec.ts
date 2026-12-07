import { parsePagination, paginatedResponse } from './pagination';

describe('parsePagination', () => {
  it('usa page=1 y limit=20 por defecto', () => {
    expect(parsePagination(undefined, undefined)).toEqual({ page: 1, limit: 20, from: 0, to: 19 });
  });

  it('calcula el rango para page=2 y limit=5', () => {
    expect(parsePagination('2', '5')).toEqual({ page: 2, limit: 5, from: 5, to: 9 });
  });

  it('limita valores invalidos', () => {
    expect(parsePagination('0', '-1')).toEqual({ page: 1, limit: 1, from: 0, to: 0 });
    expect(parsePagination('-5', '500')).toEqual({ page: 1, limit: 100, from: 0, to: 99 });
    expect(parsePagination('abc', 'xyz')).toEqual({ page: 1, limit: 20, from: 0, to: 19 });
    expect(parsePagination('2.9', '10.7')).toEqual({ page: 2, limit: 10, from: 10, to: 19 });
  });
});

describe('paginatedResponse', () => {
  it('devuelve la forma PaginatedResponse con totalPages', () => {
    expect(paginatedResponse(['a', 'b'], 12, 2, 5)).toEqual({
      data: ['a', 'b'],
      total: 12,
      page: 2,
      limit: 5,
      totalPages: 3,
    });
  });

  it('calcula totalPages=0 cuando total es 0', () => {
    expect(paginatedResponse([], 0, 1, 20)).toEqual({
      data: [],
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 0,
    });
  });
});
