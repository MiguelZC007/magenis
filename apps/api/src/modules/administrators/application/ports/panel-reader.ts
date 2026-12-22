import type {
  AdminPage,
  AdminProductDetail,
  AdminRow,
  CatalogOptions,
} from '@magenis/api-contract';
import type { AdminPagination, CommerceListQuery } from '../../../shared/admin-pagination.js';
export interface CatalogListQuery extends AdminPagination {
  state?: 'active' | 'inactive';
  hasSubcategories?: 'yes' | 'no';
  category?: string;
  subcategory?: string;
  availability?: 'available' | 'quotation' | 'sold';
  stock?: 'yes' | 'no';
  general?: 'yes' | 'no';
}
export abstract class PanelReader {
  abstract product(productId: string): Promise<AdminProductDetail>;
  abstract productPage(query: CatalogListQuery): Promise<AdminPage<AdminRow>>;
  abstract subcategoryPage(query: CatalogListQuery): Promise<AdminPage<AdminRow>>;
  abstract accountPage(
    role: 'CUSTOMER' | 'ADMIN',
    query: CatalogListQuery,
  ): Promise<AdminPage<AdminRow>>;
  abstract products(): Promise<AdminRow[]>;
  abstract categoryPage(query: CatalogListQuery): Promise<AdminPage<AdminRow>>;
  abstract categories(): Promise<AdminRow[]>;
  abstract subcategories(): Promise<AdminRow[]>;
  abstract accounts(role: 'CUSTOMER' | 'ADMIN'): Promise<AdminRow[]>;
  abstract options(): Promise<CatalogOptions>;
  abstract salePage(query: CommerceListQuery): Promise<AdminPage<AdminRow>>;
  abstract sales(): Promise<AdminRow[]>;
}
