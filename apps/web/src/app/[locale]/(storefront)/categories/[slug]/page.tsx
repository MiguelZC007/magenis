import { TrackStorePage } from '@/features/analytics/track-store-page';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { cache } from 'react';
import { API_ENDPOINTS, type Category } from '@magenis/api-contract';
import { request } from '@/lib/api/request';
import { languageAlternates, paginatedPath } from '@/lib/seo';
import { Catalog } from '@/features/catalog/catalog';
type Props = Readonly<{
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ q?: string; sort?: string; page?: string }>;
}>;
const loadCategory = cache(async (slug: string) => {
  const categories = await request<Category[]>(API_ENDPOINTS.catalog.categories.list);
  return categories.find((category) => category.slug === slug) ?? notFound();
});
export async function generateMetadata({ params, searchParams }: Props) {
  const { slug, locale } = await params,
    category = await loadCategory(slug),
    t = await getTranslations({ locale, namespace: 'nav' });
  const { page } = await searchParams;
  return {
    title: category.name + ' · ' + t('products') + ' · Magenis Store',
    alternates: languageAlternates(locale, paginatedPath('/categories/' + slug, page)),
  };
}
export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params,
    category = await loadCategory(slug);
  const { q, sort, page } = await searchParams;
  return (
    <>
      <TrackStorePage page="category" />
      <Catalog page={page} sort={sort} search={q ?? ''} category={slug} title={category.name} />
    </>
  );
}
