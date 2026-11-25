import type { Product, Category, CategoryPreview } from '@magenis/api-contract';
export abstract class CatalogReader {
  abstract list(search?: string, category?: string): Promise<Product[]>;
  abstract detail(slug: string): Promise<Product>;
  abstract categories(): Promise<Category[]>;
  abstract categoryPreviews(): Promise<CategoryPreview[]>;
}
