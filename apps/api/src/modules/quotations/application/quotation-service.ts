import type { Selection, CartReview, QuoteView, AdminPage } from '@magenis/api-contract';
import type { CommerceListQuery } from '../../shared/admin-pagination.js';
export interface QuotationStore {
  review(items: Selection[]): Promise<CartReview>;
  submit(customerId: string, items: Selection[], requestId: string): Promise<QuoteView>;
  list(customerId?: string): Promise<QuoteView[]>;
  adminPage(query: CommerceListQuery): Promise<AdminPage<QuoteView>>;
  reject(id: string): Promise<void>;
}
export class QuotationService {
  constructor(readonly store: QuotationStore) {}
  review(items: Selection[]) {
    return this.store.review(items);
  }
  submit(customerId: string, items: Selection[], requestId: string) {
    return this.store.submit(customerId, items, requestId);
  }
  history(customerId: string) {
    return this.store.list(customerId);
  }
  adminPage(query: CommerceListQuery) {
    return this.store.adminPage(query);
  }
  pendingAndHistory() {
    return this.store.list();
  }
  reject(id: string) {
    return this.store.reject(id);
  }
}
