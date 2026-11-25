import type { Product, Category, CategoryPreview, CatalogSort } from '@magenis/api-contract';
export abstract class CatalogReader {
  abstract list(search?: string, category?: string, sort?: CatalogSort): Promise<Product[]>;
  abstract detail(slug: string): Promise<Product>;
  abstract categories(): Promise<Category[]>;
  abstract categoryPreviews(): Promise<CategoryPreview[]>;
}
