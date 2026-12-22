import type { Discount } from './discounts.js';
import type { ManualSaleDetails, SaleDiscount } from './sales.js';

export * from './discounts.js';
export * from './endpoints.js';
export * from './purchases.js';
export * from './sales.js';
export type CatalogSort = 'name' | 'price-asc' | 'price-desc';
export function parseCatalogSort(value: unknown): CatalogSort {
  return value === 'price-asc' || value === 'price-desc' ? value : 'name';
}
export type ProductState = 'AVAILABLE' | 'IN_QUOTATION' | 'SOLD';
export interface Category {
  id: string;
  name: string;
  slug: string;
}
export interface CategoryPreview extends Category {
  products: Pick<Product, 'slug' | 'name' | 'image' | 'stock'>[];
}
export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  image: string;
  images: string[];
  category: Category;
  price: number;
  originalPrice?: number;
  discount?: SaleDiscount;
  stock: number;
  state: ProductState;
  canAdd: boolean;
}
export interface ProductDetail extends Product {
  related: Product[];
}
export interface ProductPage {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}
export interface Selection {
  productId: string;
  quantity: number;
  expectedPrice: number;
}
export interface ProductPreview {
  originalPrice?: number;
  image?: string;
  slug?: string;
}
export interface CartLine extends Selection, ProductPreview {
  name: string;
  availableStock: number;
  price: number;
  subtotal: number;
  issue: 'UNAVAILABLE' | 'INSUFFICIENT_STOCK' | 'PRICE_CHANGED' | null;
}
export interface CartReview {
  lines: CartLine[];
  total: number;
  canSubmit: boolean;
}
export type QuoteState = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export interface QuoteView {
  id: string;
  status: QuoteState;
  customerName: string;
  createdAt?: string;
  total: number;
  lines: (ProductPreview & { productId?: string; name: string; quantity: number; price: number })[];
  manualSale?: ManualSaleDetails;
}
export interface Principal {
  id: string;
  name: string;
  role: 'CUSTOMER' | 'ADMIN';
}
export interface SignInResult {
  accessToken: string;
  user: Principal;
}
export interface AdminRow {
  createdAt?: string;
  id: string;
  name: string;
  detail?: string;
  amount?: number;
  offerPrice?: number;
  stock?: number;
  state?: string;
  active?: boolean;
  categoryId?: string;
  linkedIds?: string[];
  cost?: number;
  image?: string;
  additionalImages?: string[];
  description?: string;
  inQuotation?: boolean;
  manualSale?: ManualSaleDetails;
  lines?: QuoteView['lines'];
}
export * from './analytics.js';

export interface AdminProductDetail extends AdminRow {
  discountId: string | null;
  discounts: Omit<Discount, 'productIds'>[];
}
export interface ProductDiscountChange {
  id: string;
  revision: number;
  assign: boolean;
}
export interface AdminPage<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface CatalogOptions {
  categories: CatalogOption[];
  subcategories: (CatalogOption & { categoryIds: string[] })[];
}

export interface CatalogOption {
  id: string;
  name: string;
  active: boolean;
}
