import type { ProductDiscountChange } from '@magenis/api-contract';
export interface CategoryCommand {
  id?: string;
  name: string;
  active: boolean;
}
export interface SubcategoryCommand extends CategoryCommand {
  categoryIds: string[];
}
export interface ProductCommand extends CategoryCommand {
  description: string;
  categoryId: string;
  subcategoryIds: string[];
  price: number;
  cost: number;
  image: string;
  additionalImages?: string[];
  inQuotation: boolean;
  initialStock?: number;
  discountChange?: ProductDiscountChange;
}
export abstract class CatalogEditor {
  abstract category(input: CategoryCommand): Promise<unknown>;
  abstract subcategory(input: SubcategoryCommand): Promise<unknown>;
  abstract publication(
    productId: string,
    active: boolean,
  ): Promise<{ id: string; active: boolean }>;
  abstract product(input: ProductCommand): Promise<unknown>;
}
