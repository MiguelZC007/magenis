'use client';

import { API_ENDPOINTS, type CatalogSort, type ProductPage } from '@magenis/api-contract';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { localizedPath } from '@/i18n/routing';
import { request } from '@/lib/api/request';
import { catalogHref } from './catalog-href';
import { ProductGridView } from './product-grid-view';

export function InfiniteProducts({
  initial,
  search,
  category,
  sort,
  offers = false,
}: Readonly<{
  initial: ProductPage;
  search: string;
  category: string;
  sort: CatalogSort;
  offers?: boolean;
}>) {
  const locale = useLocale();
  const t = useTranslations('catalog');
  const states = useTranslations('states');
  const [products, setProducts] = useState(initial.items);
  const [pagination, setPagination] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const active = useRef(false);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const loadMore = useCallback(async () => {
    if (active.current || !pagination.hasMore) return;
    active.current = true;
    const pending = new AbortController();
    controller.current = pending;
    setLoading(true);
    setError(false);
    try {
      const next = await request<ProductPage>(API_ENDPOINTS.catalog.products.list, {
        query: {
          q: search,
          category,
          sort,
          ...(offers && { offers: '1' }),
          page: String(pagination.page + 1),
          pageSize: String(pagination.pageSize),
        },
        signal: pending.signal,
      });
      if (pending.signal.aborted) return;
      setProducts((previous) => {
        const seen = new Set(previous.map(({ id }) => id));
        return [...previous, ...next.items.filter(({ id }) => !seen.has(id))];
      });
      setPagination(next);
    } catch {
      if (!pending.signal.aborted) setError(true);
    } finally {
      if (controller.current === pending) active.current = false;
      if (!pending.signal.aborted) setLoading(false);
    }
  }, [search, category, sort, offers, pagination.hasMore, pagination.page, pagination.pageSize]);

  useEffect(() => {
    if (
      !pagination.hasMore ||
      error ||
      !sentinel.current ||
      typeof IntersectionObserver === 'undefined'
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: '300px' },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [loadMore, pagination.hasMore, error]);

  return (
    <>
      <p className="muted">{t('count', { count: pagination.total })}</p>
      {products.length === 0 ? (
        <p>{t('empty')}</p>
      ) : (
        <ProductGridView
          products={products}
          locale={locale}
          stateLabels={{
            AVAILABLE: states('AVAILABLE'),
            IN_QUOTATION: states('IN_QUOTATION'),
            SOLD: states('SOLD'),
          }}
        />
      )}
      <div className="catalog-pagination" ref={sentinel} aria-busy={loading}>
        <output className="muted">
          {loading
            ? t('loadingMore')
            : t('showing', { count: products.length, total: pagination.total })}
        </output>
        {error && <p role="alert">{t('loadError')}</p>}
        {pagination.hasMore && (
          <a
            href={localizedPath(
              locale,
              catalogHref(category, search, sort, pagination.page + 1, offers),
            )}
            className="catalog-load-more"
            aria-disabled={loading}
            onClick={(event) => {
              if (
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey ||
                event.altKey ||
                event.button !== 0
              )
                return;
              event.preventDefault();
              void loadMore();
            }}
          >
            {error ? t('retryMore') : t('loadMore')}
          </a>
        )}
        {initial.page > 1 && (
          <a href={localizedPath(locale, catalogHref(category, search, sort, 1, offers))}>
            {t('firstPage')}
          </a>
        )}
      </div>
    </>
  );
}
