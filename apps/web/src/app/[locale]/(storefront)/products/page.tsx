import { getTranslations } from 'next-intl/server';
import { Catalog } from '@/features/catalog/catalog';
import { languageAlternates } from '@/lib/seo';
export async function generateMetadata({
  params,
}: Readonly<{ params: Promise<{ locale: string }> }>) {
  const { locale } = await params,
    t = await getTranslations({ locale, namespace: 'catalog' });
  return {
    title: t('title') + ' · Magenis Store',
    description: t('description'),
    alternates: languageAlternates(locale, '/products'),
  };
}
export default async function Products({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string; category?: string; sort?: string }>;
}>) {
  const { q, category, sort } = await searchParams;
  return <Catalog sort={sort} search={q ?? ''} category={category ?? ''} />;
}
