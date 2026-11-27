import type {
  Product,
  ProductDetail,
  Category,
  CategoryPreview,
  CatalogSort,
  ProductPage,
} from '@magenis/api-contract';
export abstract class CatalogReader {
  abstract list(
    search?: string,
    category?: string,
    sort?: CatalogSort,
    page?: number,
    pageSize?: number,
  ): Promise<ProductPage>;
  abstract productIndex(): Promise<Pick<Product, 'slug'>[]>;
  abstract detail(slug: string): Promise<ProductDetail>;
  abstract categories(): Promise<Category[]>;
  abstract categoryPreviews(): Promise<CategoryPreview[]>;
}
