import type { Category, Product } from '@magenis/api-contract';
import { type CatalogPrice, currentPrice } from './pricing.js';

export interface ProductRecord extends CatalogPrice {
  id: string;
  slug: string;
  name: string;
  description: string;
  image: string;
  additionalImages: string[];
  category: Category;
  stock: number;
  active: boolean;
  inQuotation: boolean;
}
export function publicProduct(row: ProductRecord, now = Date.now()): Product {
  const { id, slug, name, description, image, category, stock } = row;
  let state: Product['state'] = 'AVAILABLE';
  if (stock === 0) state = 'SOLD';
  else if (row.inQuotation) state = 'IN_QUOTATION';
  return {
    id,
    slug,
    name,
    description,
    image,
    images: [image, ...row.additionalImages],
    category,
    ...currentPrice(row, now),
    stock,
    state,
    canAdd: row.active && stock > 0,
  };
}
