import { TrackStorePage } from '@/features/analytics/track-store-page';
import { getTranslations } from 'next-intl/server';
import { Catalog } from '@/features/catalog/catalog';
import { languageAlternates, paginatedPath } from '@/lib/seo';
export async function generateMetadata({
  params,
  searchParams,
}: Readonly<{ params: Promise<{ locale: string }>; searchParams?: Promise<{ page?: string }> }>) {
  const { locale } = await params,
    t = await getTranslations({ locale, namespace: 'catalog' });
  const { page } = await (searchParams ?? Promise.resolve({ page: undefined }));
  return {
    title: t('title') + ' · Magenis Store',
    description: t('description'),
    alternates: languageAlternates(locale, paginatedPath('/products', page)),
  };
}
export default async function Products({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string; category?: string; sort?: string; page?: string }>;
}>) {
  const { q, category, sort, page } = await searchParams;
  return (
    <>
      <TrackStorePage page="catalog" />
      <Catalog page={page} sort={sort} search={q ?? ''} category={category ?? ''} />
    </>
  );
}
