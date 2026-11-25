import Image from 'next/image';
import { getLocale, getTranslations } from 'next-intl/server';
import { API_ENDPOINTS, type Product, type CategoryPreview } from '@magenis/api-contract';
import { CategoryHero } from './category-hero';
import { request } from '@/lib/api/request';
import { Link } from '@/i18n/navigation';
import { localizedPath } from '@/i18n/routing';
import { money } from '@/lib/money';

export async function Catalog({
  search,
  category,
  title,
}: {
  search: string;
  category: string;
  title?: string;
}) {
  const locale = await getLocale(),
    t = await getTranslations('catalog'),
    states = await getTranslations('states');
  const [products, categories] = await Promise.all([
    request<Product[]>(API_ENDPOINTS.catalog.products.list, { query: { q: search, category } }),
    request<CategoryPreview[]>(API_ENDPOINTS.catalog.categories.previews),
  ]);
  function categoryHref(value: string) {
    const query = new URLSearchParams();
    if (search) query.set('q', search);
    return (
      (value ? '/categories/' + encodeURIComponent(value) : '/products') +
      (query.size ? '?' + query : '')
    );
  }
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
            href: categoryHref(item.slug) + '#catalog-results',
          }))}
      />
      <div className="catalog-results" id="catalog-results">
        <div className="toolbar">
          <nav aria-label={t('filter')} className="chips">
            <Link
              className="chip"
              href={categoryHref('')}
              aria-current={!category ? 'true' : undefined}
            >
              {t('all')}
            </Link>
            {categories.map((c) => (
              <Link
                className="chip"
                href={categoryHref(c.slug)}
                key={c.id}
                aria-current={c.slug === category ? 'true' : undefined}
              >
                {c.name}
              </Link>
            ))}
          </nav>
          <form className="search" action={localizedPath(locale, '/products')}>
            <input
              name="q"
              aria-label={t('search')}
              placeholder={t('search')}
              defaultValue={search}
            />
            {category && <input type="hidden" name="category" value={category} />}
            <button className="chip" type="submit">
              {t('searchAction')}
            </button>
          </form>
        </div>
        <p className="muted">{t('count', { count: products.length })}</p>
        {products.length === 0 ? (
          <p>{t('empty')}</p>
        ) : (
          <div className="grid">
            {products.map((product, index) => (
              <article className="product" key={product.id}>
                <Link href={'/products/' + product.slug}>
                  <Image
                    src={product.image}
                    width={600}
                    height={750}
                    sizes="(max-width:720px) 45vw, 30vw"
                    loading={index === 0 ? 'eager' : 'lazy'}
                    alt={product.name}
                  />
                  <div className="caption">
                    <small>{product.category.name}</small>
                    <small>{states(product.state)}</small>
                  </div>
                  <h2>{product.name}</h2>
                </Link>
                <span className="money">{money(product.price, locale)}</span>
              </article>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
