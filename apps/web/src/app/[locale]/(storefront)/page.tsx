import { redirect } from 'next/navigation';
import { campaignSource } from '@/features/analytics/campaign-source';
import { localizedPath } from '@/i18n/routing';

export default async function Home({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ utm_source?: string | string[] }>;
}>) {
  const { utm_source } = await searchParams;
  const source = campaignSource(Array.isArray(utm_source) ? utm_source[0] : utm_source);
  const catalog = localizedPath((await params).locale, '/products');
  redirect(source ? `${catalog}?utm_source=${source}` : catalog);
}
