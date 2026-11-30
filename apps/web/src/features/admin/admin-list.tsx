'use client';

import { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import { useTranslations } from 'next-intl';
import type { AdminPage, CatalogOptions, Endpoint } from '@magenis/api-contract';
import { API_ENDPOINTS } from '@magenis/api-contract';
import { Feedback } from '@/components/feedback';
import { Link } from '@/i18n/navigation';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';

const sizes = [10, 25, 50];

export function useAdminPage<T>(
  endpoint: Endpoint,
  {
    period,
    updatedAt,
    initialFilters = {},
  }: Readonly<{
    period?: string;
    updatedAt?: string;
    initialFilters?: Record<string, string>;
  }> = {},
) {
  const [filters, setFilters] = useState(initialFilters);
  const [position, setPosition] = useState({ page: 1, period });
  const [pageSize, setPageSize] = useState(sizes[0]!);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: AdminPage<T>; error?: unknown }>();
  if (position.period !== period) setPosition({ page: 1, period });
  const page = position.period === period ? position.page : 1;
  const key = JSON.stringify({
    endpoint: endpoint.path,
    filters,
    page,
    pageSize,
    revision,
    period,
    updatedAt,
  });

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const query = Object.fromEntries(
        Object.entries(filters).filter(([, value]) => value.trim() !== ''),
      );
      if (period) query.period = period;
      authenticated<AdminPage<T>>(endpoint, {
        query: { ...query, page: String(page), pageSize: String(pageSize) },
        signal: controller.signal,
      })
        .then((data) => {
          if (controller.signal.aborted) return;
          const last = Math.max(1, Math.ceil(data.total / pageSize));
          if (page > last) setPosition({ page: last, period });
          else setResult({ key, data });
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) setResult({ key, error });
        });
    }, 180);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [endpoint, filters, key, page, pageSize, period]);

  const current = result?.key === key ? result : undefined;
  return {
    filters,
    data: current?.data,
    error: current?.error,
    page,
    pageSize,
    setFilter(name: string, value: string) {
      setFilters((previous) => ({ ...previous, [name]: value }));
      setPosition({ page: 1, period });
    },
    setPage(next: number) {
      setPosition({ page: next, period });
    },
    setPageSize(size: number) {
      setPageSize(size);
      setPosition({ page: 1, period });
    },
    refresh() {
      setRevision((value) => value + 1);
    },
  };
}

const emptyOptions: CatalogOptions = { categories: [], subcategories: [] };

export function useCatalogOptions(enabled: boolean) {
  const [data, setData] = useState(emptyOptions);
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    authenticated<CatalogOptions>(API_ENDPOINTS.catalog.options, { signal: controller.signal })
      .then((options) => {
        if (controller.signal.aborted) return;
        setData(options);
        setError(undefined);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setError(error);
      });
    return () => controller.abort();
  }, [enabled, revision]);

  return { data, error, refresh: () => setRevision((value) => value + 1) };
}

type Filter = {
  name: string;
  label: string;
  type?: 'date' | 'search';
  options?: { value: string; label: string }[];
};

export function AdminFilters({
  fields,
  filters,
  setFilter,
}: Readonly<{
  fields: Filter[];
  filters: Record<string, string>;
  setFilter: (key: string, value: string) => void;
}>) {
  const t = useTranslations('adminTable');
  return (
    <div className="admin-filters">
      {fields.map(({ name, label, type, options }) => (
        // biome-ignore lint/a11y/noLabelWithoutControl: Both branches render a native control inside its label.
        <label key={name}>
          {label}
          {options ? (
            <select
              value={filters[name] ?? ''}
              onChange={(event) => setFilter(name, event.target.value)}
            >
              <option value="">{t('all')}</option>
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              type={type}
              maxLength={type === 'search' ? 200 : undefined}
              value={filters[name] ?? ''}
              onChange={(event) => setFilter(name, event.target.value)}
            />
          )}
        </label>
      ))}
    </div>
  );
}

type PageState = ReturnType<typeof useAdminPage<unknown>>;

export function AdminPageControls({
  data,
  page,
  pageSize,
  setPage,
  setPageSize,
}: Readonly<Pick<PageState, 'data' | 'page' | 'pageSize' | 'setPage' | 'setPageSize'>>) {
  const t = useTranslations('adminTable');
  return (
    <div className="admin-pagination">
      <label>
        {t('rows')}
        <select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>
          {sizes.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
      {data && (
        <output>
          {t('range', {
            from: data.total ? (data.page - 1) * data.pageSize + 1 : 0,
            to: Math.min(data.page * data.pageSize, data.total),
            total: data.total,
          })}
        </output>
      )}
      <Button disabled={page === 1 || !data} onClick={() => setPage(page - 1)}>
        {t('previous')}
      </Button>
      <Button disabled={!data?.hasMore} onClick={() => setPage(page + 1)}>
        {t('next')}
      </Button>
    </div>
  );
}

export function AdminListStatus({
  data,
  error,
  empty,
}: Readonly<{ data?: AdminPage<unknown>; error?: unknown; empty?: string }>) {
  const t = useTranslations();
  if (error instanceof ApiError && error.status === 401)
    return (
      <Link href="/admin/sign-in" className="chip">
        {t('auth.adminSignIn')}
      </Link>
    );
  if (error) return <Feedback error={error} />;
  if (!data) return <p>{t('common.loading')}</p>;
  if (data.items.length === 0) return <p>{empty ?? t('panel.empty')}</p>;
  return null;
}
