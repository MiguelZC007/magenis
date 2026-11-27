import type { MetadataRoute } from 'next';
import { API_ENDPOINTS, type Product, type Category } from '@magenis/api-contract';
import { request } from '@/lib/api/request';
import { localizedPath } from '@/i18n/routing';
export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = process.env.SITE_ORIGIN ?? 'http://localhost:3000';
  const [products, categories] = await Promise.all([
    request<Pick<Product, 'slug'>[]>(API_ENDPOINTS.catalog.products.index),
    request<Category[]>(API_ENDPOINTS.catalog.categories.list),
  ]);
  return [
    '/products',
    ...categories.map((c) => '/categories/' + c.slug),
    ...products.map((p) => '/products/' + p.slug),
  ].flatMap((path) => {
    const languages = { es: origin + path, en: origin + localizedPath('en', path) };
    return Object.values(languages).map((url) => ({ url, alternates: { languages } }));
  });
}
