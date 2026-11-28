import type { AdminPage } from '@magenis/api-contract';
import { BusinessError } from './business-error.js';

export interface AdminPagination {
  page: number;
  pageSize: number;
  q?: string;
}

export interface CommerceListQuery extends AdminPagination {
  status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  from?: string;
  to?: string;
}

export function pageOffset({ page, pageSize }: AdminPagination) {
  return (page - 1) * pageSize;
}

export function adminPage<T>(query: AdminPagination, total: number, items: T[]): AdminPage<T> {
  return {
    items,
    total,
    page: query.page,
    pageSize: query.pageSize,
    hasMore: query.page * query.pageSize < total,
  };
}

export function nameSearch(search?: string) {
  const term = search?.trim();
  return term ? { contains: term, mode: 'insensitive' as const } : undefined;
}

export function commerceDates({ from, to }: Pick<CommerceListQuery, 'from' | 'to'>) {
  if (from && to && from > to) throw new BusinessError('INVALID_INPUT', 400);
  return {
    gte: from ? new Date(from + 'T00:00:00-04:00') : undefined,
    lt: to ? new Date(Date.parse(to + 'T00:00:00-04:00') + 86400000) : undefined,
  };
}
