import { getTranslations } from 'next-intl/server';
import { Catalog } from '@/features/catalog/catalog';
import { languageAlternates } from '@/lib/seo';
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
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
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const { q, category } = await searchParams;
  return <Catalog search={q ?? ''} category={category ?? ''} />;
}
