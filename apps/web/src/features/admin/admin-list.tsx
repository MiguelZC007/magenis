'use client';

import type { AdminPage, CatalogOptions, Endpoint } from '@magenis/api-contract';
import { API_ENDPOINTS } from '@magenis/api-contract';
import Button from '@mui/material/Button';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';
import { Feedback } from '@/components/feedback';
import { TableAction } from '@/components/record-dialog';
import { Link } from '@/i18n/navigation';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';

const sizes = [10, 25, 50];

type ListOptions = {
  initialPage?: number;
  initialPageSize?: number;
  searchOnly?: boolean;
  period?: string;
  scopeFilters?: Record<string, string>;
  updatedAt?: string;
  initialFilters?: Record<string, string>;
  route?: {
    filters: Record<string, string>;
    apply: (filters: Record<string, string>) => void;
  };
};

const noFilters: Record<string, string> = {};

export function useAdminQuery(names: readonly string[], defaults = noFilters) {
  const params = useSearchParams();
  const filters = Object.fromEntries(
    names.map((name) => [name, params.get(name) ?? defaults[name] ?? '']),
  );
  return {
    filters,
    apply(next: Record<string, string>) {
      const url = new URL(window.location.href);
      for (const name of names) {
        const value = next[name] ?? '';
        if (value === (defaults[name] ?? '')) url.searchParams.delete(name);
        else url.searchParams.set(name, value);
      }
      if (url.href !== window.location.href) window.history.replaceState(null, '', url);
    },
  };
}

export function useRouteAdminPage<T>(
  endpoint: Endpoint,
  names: readonly string[],
  options: Omit<ListOptions, 'route'> = {},
) {
  const route = useAdminQuery(names, options.initialFilters);
  const params = useSearchParams();
  const remember = endpoint === API_ENDPOINTS.catalog.products.page;
  const initialPage = Number(params.get('page'));
  const initialPageSize = Number(params.get('pageSize'));
  const list = useAdminPage<T>(endpoint, {
    ...options,
    route,
    initialPage: remember && Number.isSafeInteger(initialPage) && initialPage > 0 ? initialPage : 1,
    initialPageSize: remember && sizes.includes(initialPageSize) ? initialPageSize : sizes[0],
  });
  const { page, pageSize } = list;
  useEffect(() => {
    if (!remember) return;
    const url = new URL(window.location.href);
    if (page > 1) url.searchParams.set('page', String(page));
    else url.searchParams.delete('page');
    if (pageSize !== sizes[0]) url.searchParams.set('pageSize', String(pageSize));
    else url.searchParams.delete('pageSize');
    if (url.href !== window.location.href) window.history.replaceState(null, '', url);
  }, [remember, page, pageSize]);
  return list;
}

export function useAdminPage<T>(
  endpoint: Endpoint,
  {
    initialPage = 1,
    initialPageSize = sizes[0]!,
    period,
    scopeFilters,
    updatedAt,
    initialFilters = noFilters,
    route,
    searchOnly = false,
  }: Readonly<ListOptions> = {},
) {
  const [localFilters, setLocalFilters] = useState(initialFilters);
  const filters = route?.filters ?? localFilters;
  const applyFilters = route?.apply ?? setLocalFilters;
  const query = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value.trim() !== ''),
  );
  if (period) query.set('period', period);
  for (const [key, value] of Object.entries(scopeFilters ?? {})) {
    if (value) query.set(key, value);
  }
  const scope = query.toString();
  const enabled = !searchOnly || query.has('q');
  const [position, setPosition] = useState({ page: initialPage, scope });
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: AdminPage<T>; error?: unknown }>();
  const page = position.scope === scope ? position.page : 1;
  const key = JSON.stringify([endpoint.path, scope, page, pageSize, revision, updatedAt]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => {
        const query = Object.fromEntries(new URLSearchParams(scope));
        authenticated<AdminPage<T>>(endpoint, {
          query: { ...query, page: String(page), pageSize: String(pageSize) },
          signal: controller.signal,
        })
          .then((data) => {
            if (controller.signal.aborted) return;
            const last = Math.max(1, Math.ceil(data.total / pageSize));
            if (page > last) setPosition({ page: last, scope });
            else setResult({ key, data });
          })
          .catch((error: unknown) => {
            if (!controller.signal.aborted) setResult({ key, error });
          });
      },
      searchOnly ? 300 : 180,
    );
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [enabled, endpoint, key, page, pageSize, scope, searchOnly]);

  const current = result?.key === key ? result : undefined;
  return {
    filters,
    hasFilters: Object.keys(filters).some(
      (name) => (filters[name] ?? '') !== (initialFilters[name] ?? ''),
    ),
    data: current?.data,
    error: current?.error,
    page,
    pageSize,
    setFilter(name: string, value: string) {
      if (searchOnly && filters[name] !== value) setResult(undefined);
      applyFilters({ ...filters, [name]: value });
      setPosition({ page: 1, scope });
    },
    resetFilters() {
      applyFilters(initialFilters);
      setPosition({ page: 1, scope });
    },
    setPage(next: number) {
      setPosition({ page: next, scope });
    },
    setPageSize(size: number) {
      setPageSize(size);
      setPosition({ page: 1, scope });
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

type PageState = ReturnType<typeof useAdminPage<unknown>>;

function AdminFilterField({
  name,
  label,
  type,
  options,
  value,
  setFilter,
}: Filter & { value: string; setFilter: PageState['setFilter'] }) {
  const t = useTranslations('adminTable');
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: Both branches render a native control inside its label.
    <label>
      {label}
      {options ? (
        <select value={value} onChange={(event) => setFilter(name, event.target.value)}>
          <option value="">{t('all')}</option>
          {options.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={type}
          maxLength={type === 'search' ? 200 : undefined}
          value={value}
          onChange={(event) => setFilter(name, event.target.value)}
        />
      )}
    </label>
  );
}

export function AdminFilters({
  fields,
  filters,
  setFilter,
  hasFilters,
  resetFilters,
}: Readonly<{ fields: Filter[] }> &
  Pick<PageState, 'filters' | 'setFilter' | 'hasFilters' | 'resetFilters'>) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const id = useId();
  const primary = fields.filter((field) => field.type === 'search');
  const secondary = fields.filter((field) => field.type !== 'search');
  const active = secondary.filter(({ name }) => filters[name]).length;
  const renderField = (field: Filter) => (
    <AdminFilterField
      key={field.name}
      {...field}
      value={filters[field.name] ?? ''}
      setFilter={setFilter}
    />
  );
  return (
    <div className="admin-filters">
      {primary.map(renderField)}
      {secondary.length > 0 && (
        <>
          {primary.length > 0 && (
            <Button
              type="button"
              variant="outlined"
              className="admin-filter-toggle"
              aria-expanded={open}
              aria-controls={id}
              onClick={() => setOpen(!open)}
            >
              {t('adminUi.filters')}
              {active > 0 && ' (' + active + ')'}
            </Button>
          )}
          <div
            className="admin-secondary-filters"
            id={id}
            data-collapsible={primary.length > 0}
            data-open={open}
          >
            {secondary.map(renderField)}
          </div>
        </>
      )}
      {hasFilters && (
        <Button type="button" onClick={resetFilters}>
          {t('adminUi.clearFilters')}
        </Button>
      )}
    </div>
  );
}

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
      <div className="record-actions">
        <TableAction
          icon="previous"
          label={t('previous')}
          disabled={page === 1 || !data}
          onClick={() => setPage(page - 1)}
        />
        <TableAction
          icon="next"
          label={t('next')}
          disabled={!data?.hasMore}
          onClick={() => setPage(page + 1)}
        />
      </div>
    </div>
  );
}

export function AdminListStatus({
  data,
  error,
  empty,
  hasFilters,
  refresh,
}: Readonly<{ empty?: string }> & Pick<PageState, 'data' | 'error' | 'hasFilters' | 'refresh'>) {
  const t = useTranslations();
  if (error instanceof ApiError && error.status === 401)
    return (
      <Link href="/admin/sign-in" className="chip">
        {t('auth.adminSignIn')}
      </Link>
    );
  if (error) return <AdminLoadError error={error} retry={refresh} />;
  if (!data) return <output className="admin-list-message">{t('common.loading')}</output>;
  if (data.items.length === 0)
    return (
      <output className="admin-list-message">
        {empty ?? (hasFilters ? t('adminUi.noMatches') : t('panel.empty'))}
      </output>
    );
  return null;
}

export function AdminLoadError({ error, retry }: Readonly<{ error: unknown; retry: () => void }>) {
  const t = useTranslations('common');
  return (
    <div className="admin-load-error">
      <Feedback error={error} />
      <Button onClick={retry}>{t('retry')}</Button>
    </div>
  );
}
