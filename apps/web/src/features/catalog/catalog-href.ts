import type { CatalogSort } from '@magenis/api-contract';

export function catalogHref(category: string, search: string, sort: CatalogSort) {
  const path = category ? '/categories/' + encodeURIComponent(category) : '/products';
  const query = new URLSearchParams();
  if (search) query.set('q', search);
  if (sort !== 'name') query.set('sort', sort);
  return path + (query.size ? '?' + query : '') + '#catalog-results';
}
