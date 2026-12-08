export interface PaginationParams {
  page: number;
  limit: number;
}

export function parsePagination(query: Record<string, unknown>): PaginationParams {
  // `?page=abc` daba NaN y Prisma respondía 500: un valor inválido vuelve al default
  const toInt = (value: unknown, fallback: number) => {
    const n = parseInt(String(value ?? ''), 10);
    return Number.isFinite(n) ? n : fallback;
  };
  const page = Math.min(100_000, Math.max(1, toInt(query.page, 1)));
  const limit = Math.min(100, Math.max(1, toInt(query.limit, 20)));
  return { page, limit };
}

export function paginatedResult<T>(
  data: T[],
  total: number,
  params: PaginationParams,
) {
  return {
    data,
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.ceil(total / params.limit),
    },
  };
}
