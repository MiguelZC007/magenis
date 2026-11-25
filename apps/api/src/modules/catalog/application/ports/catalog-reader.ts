import type {
  Product,
  ProductDetail,
  Category,
  CategoryPreview,
  CatalogSort,
} from '@magenis/api-contract';
export abstract class CatalogReader {
  abstract list(search?: string, category?: string, sort?: CatalogSort): Promise<Product[]>;
  abstract detail(slug: string): Promise<ProductDetail>;
  abstract categories(): Promise<Category[]>;
  abstract categoryPreviews(): Promise<CategoryPreview[]>;
}
