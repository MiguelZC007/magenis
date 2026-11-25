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
    state: stock === 0 ? 'SOLD' : row.inQuotation ? 'IN_QUOTATION' : 'AVAILABLE',
    canAdd: row.active && stock > 0,
  };
}
