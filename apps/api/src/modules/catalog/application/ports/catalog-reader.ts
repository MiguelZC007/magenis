import type {
  CatalogSort,
  Category,
  CategoryPreview,
  Product,
  ProductDetail,
  ProductPage,
} from '@magenis/api-contract';
export abstract class CatalogReader {
  abstract list(
    search?: string,
    category?: string,
    sort?: CatalogSort,
    page?: number,
    pageSize?: number,
    offers?: boolean,
  ): Promise<ProductPage>;
  abstract productIndex(): Promise<Pick<Product, 'slug'>[]>;
  abstract detail(slug: string): Promise<ProductDetail>;
  abstract categories(): Promise<Category[]>;
  abstract categoryPreviews(): Promise<CategoryPreview[]>;
}
