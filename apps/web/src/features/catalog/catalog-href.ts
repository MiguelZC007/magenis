import type { CatalogSort } from '@magenis/api-contract';

export function catalogHref(
  category: string,
  search: string,
  sort: CatalogSort,
  page = 1,
  offers = false,
) {
  const path = category ? '/categories/' + encodeURIComponent(category) : '/products';
  const query = new URLSearchParams();
  if (search) query.set('q', search);
  if (sort !== 'name') query.set('sort', sort);
  if (offers) query.set('offers', '1');
  if (page > 1) query.set('page', String(page));
  return path + (query.size ? '?' + query : '') + '#catalog-results';
}
