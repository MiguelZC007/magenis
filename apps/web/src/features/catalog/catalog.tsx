import {
  API_ENDPOINTS,
  type CategoryPreview,
  type ProductPage,
  parseCatalogSort,
} from '@magenis/api-contract';
import { getLocale, getTranslations } from 'next-intl/server';
import { localizedPath } from '@/i18n/routing';
import { request } from '@/lib/api/request';
import { catalogHref } from './catalog-href';
import { CategoryFilters } from './category-filters';
import { CategoryHero } from './category-hero';
import { InfiniteProducts } from './infinite-products';

export async function Catalog({
  search,
  category,
  title,
  sort: requestedSort,
  page = '1',
  offers = false,
}: Readonly<{
  search: string;
  category: string;
  title?: string;
  sort?: string;
  page?: string;
  offers?: boolean;
}>) {
  const locale = await getLocale(),
    t = await getTranslations('catalog');
  const sort = parseCatalogSort(requestedSort);
  const [products, categories] = await Promise.all([
    request<ProductPage>(API_ENDPOINTS.catalog.products.list, {
      query: { q: search, category, sort, page, pageSize: '20', ...(offers && { offers: '1' }) },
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
            href: catalogHref(item.slug, search, sort, 1, offers),
          }))}
      />
      <div className="catalog-results" id="catalog-results">
        <aside className="catalog-filters">
          {/* biome-ignore lint/a11y/useSemanticElements: This native form is the search landmark. */}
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
            {offers && <input type="hidden" name="offers" value="1" />}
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
            offers={offers}
            key={category}
            selected={category}
            search={search}
            sort={sort}
            options={categories.map(({ slug, name }) => ({ slug, name }))}
          />
        </aside>
        <div className="catalog-list">
          <InfiniteProducts
            key={JSON.stringify([search, category, sort, page, offers])}
            offers={offers}
            initial={products}
            search={search}
            category={category}
            sort={sort}
          />
        </div>
      </div>
    </>
  );
}
