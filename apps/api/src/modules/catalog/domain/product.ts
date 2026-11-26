import type { Product, Category } from '@magenis/api-contract';

export interface ProductRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  image: string;
  additionalImages: string[];
  category: Category;
  price: number;
  stock: number;
  active: boolean;
  inQuotation: boolean;
}
export function publicProduct(row: ProductRecord): Product {
  const { id, slug, name, description, image, category, price, stock } = row;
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
    price,
    stock,
    state,
    canAdd: row.active && stock > 0,
  };
}
