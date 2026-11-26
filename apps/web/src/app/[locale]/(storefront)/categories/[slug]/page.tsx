import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { cache } from 'react';
import { API_ENDPOINTS, type Category } from '@magenis/api-contract';
import { request } from '@/lib/api/request';
import { languageAlternates } from '@/lib/seo';
import { Catalog } from '@/features/catalog/catalog';
type Props = Readonly<{
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ q?: string; sort?: string }>;
}>;
const loadCategory = cache(async (slug: string) => {
  const categories = await request<Category[]>(API_ENDPOINTS.catalog.categories.list);
  return categories.find((category) => category.slug === slug) ?? notFound();
});
export async function generateMetadata({ params }: Props) {
  const { slug, locale } = await params,
    category = await loadCategory(slug),
    t = await getTranslations({ locale, namespace: 'nav' });
  return {
    title: category.name + ' · ' + t('products') + ' · Magenis Store',
    alternates: languageAlternates(locale, '/categories/' + slug),
  };
}
export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params,
    category = await loadCategory(slug);
  const { q, sort } = await searchParams;
  return <Catalog sort={sort} search={q ?? ''} category={slug} title={category.name} />;
}
