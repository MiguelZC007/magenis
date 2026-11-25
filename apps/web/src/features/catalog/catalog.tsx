import { getLocale, getTranslations } from 'next-intl/server';
import {
  API_ENDPOINTS,
  parseCatalogSort,
  type Product,
  type CategoryPreview,
} from '@magenis/api-contract';
import { catalogHref } from './catalog-href';
import { CategoryFilters } from './category-filters';
import { ProductGrid } from './product-grid';
import { CategoryHero } from './category-hero';
import { request } from '@/lib/api/request';
import { localizedPath } from '@/i18n/routing';

export async function Catalog({
  search,
  category,
  title,
  sort: requestedSort,
}: {
  search: string;
  category: string;
  title?: string;
  sort?: string;
}) {
  const locale = await getLocale(),
    t = await getTranslations('catalog');
  const sort = parseCatalogSort(requestedSort);
  const [products, categories] = await Promise.all([
    request<Product[]>(API_ENDPOINTS.catalog.products.list, {
      query: { q: search, category, sort },
    }),
    request<CategoryPreview[]>(API_ENDPOINTS.catalog.categories.previews),
  ]);
  return (
    <>
      <CategoryHero
        key={category}
        title={title ?? t('title')}
        selected={category}
        categories={categories
          .filter((item) => item.products.length > 0)
          .map((item) => ({
            ...item,
            href: catalogHref(item.slug, search, sort),
          }))}
      />
      <div className="catalog-results" id="catalog-results">
        <aside className="catalog-filters">
          <form
            className="catalog-search"
            role="search"
            action={localizedPath(locale, '/products') + '#catalog-results'}
          >
            <input
              type="search"
              name="q"
              aria-label={t('search')}
              placeholder={t('search')}
              defaultValue={search}
            />
            {sort !== 'name' && <input type="hidden" name="sort" value={sort} />}
            {category && <input type="hidden" name="category" value={category} />}
            <button type="submit" aria-label={t('searchAction')} title={t('searchAction')}>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <circle cx="10" cy="10" r="6.5" />
                <path d="m15 15 6 6" />
              </svg>
            </button>
          </form>
          <CategoryFilters
            key={category}
            selected={category}
            search={search}
            sort={sort}
            options={categories.map(({ slug, name }) => ({ slug, name }))}
          />
        </aside>
        <div className="catalog-list">
          <p className="muted">{t('count', { count: products.length })}</p>
          {products.length === 0 ? (
            <p>{t('empty')}</p>
          ) : (
            <ProductGrid products={products} />
          )}
        </div>
      </div>
    </>
  );
}
