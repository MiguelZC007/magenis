import { API_ENDPOINTS, type ProductDetail } from '@magenis/api-contract';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { cache } from 'react';
import { TrackStorePage } from '@/features/analytics/track-store-page';
import { AddProduct } from '@/features/cart/add-product';
import { ProductGallery } from '@/features/catalog/product-gallery';
import { ProductGrid } from '@/features/catalog/product-grid';
import { Link } from '@/i18n/navigation';
import { ApiError, request } from '@/lib/api/request';
import { money } from '@/lib/money';
import { languageAlternates } from '@/lib/seo';

type Props = Readonly<{ params: Promise<{ locale: string; slug: string }> }>;
const productBySlug = cache(async (slug: string) => {
  try {
    return await request<ProductDetail>(API_ENDPOINTS.catalog.products.bySlug, {
      params: { slug },
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
});
export async function generateMetadata({ params }: Props) {
  const { slug, locale } = await params,
    p = await productBySlug(slug),
    t = await getTranslations({ locale, namespace: 'states' });
  return {
    title: p.name + ' · ' + t(p.state) + ' · Magenis Store',
    description: p.description,
    alternates: languageAlternates(locale, '/products/' + slug),
  };
}
export default async function ProductPage({ params }: Props) {
  const { slug, locale } = await params,
    p = await productBySlug(slug),
    t = await getTranslations('catalog'),
    states = await getTranslations('states');
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: p.description,
    image: p.images.map(
      (image) => new URL(image, process.env.SITE_ORIGIN ?? 'http://localhost:3000').href,
    ),
    offers: {
      '@type': 'Offer',
      price: (p.price / 100).toFixed(2),
      priceCurrency: 'BOB',
      availability: 'https://schema.org/' + (p.canAdd ? 'InStock' : 'OutOfStock'),
    },
  };
  return (
    <>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: Product JSON-LD escapes every less-than sign.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(schema).replaceAll('<', String.raw`\u003c`),
        }}
      />
      <TrackStorePage page="product" productId={p.id} />
      <p>
        <Link href="/products">← {t('back')}</Link>
      </p>
      <div className="detail">
        <ProductGallery key={p.id} name={p.name} images={p.images} sold={p.state === 'SOLD'} />
        <article>
          <span>{p.category.name}</span>
          <h1>{p.name}</h1>
          <strong className="money">
            {p.originalPrice !== undefined && <del>{money(p.originalPrice, locale)}</del>}
            {money(p.price, locale)}
          </strong>
          {p.originalPrice !== undefined && (
            <p>
              <span className="offer-tag">
                {t('savings', { amount: money(p.originalPrice - p.price, locale) })}
              </span>
            </p>
          )}
          <p>{p.description}</p>
          <p>
            {t('availability')}: {states(p.state)}
          </p>
          <AddProduct product={{ id: p.id, name: p.name, price: p.price, canAdd: p.canAdd }} />
        </article>
      </div>
      {p.related.length > 0 && (
        <section className="related-products" aria-labelledby="related-heading">
          <h2 id="related-heading">{t('related')}</h2>
          <ProductGrid products={p.related} related />
        </section>
      )}
    </>
  );
}
