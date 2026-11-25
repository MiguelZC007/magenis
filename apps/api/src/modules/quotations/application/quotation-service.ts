import type { Selection, CartReview, QuoteView } from '@magenis/api-contract';
export interface QuotationStore {
  review(items: Selection[]): Promise<CartReview>;
  submit(customerId: string, items: Selection[], requestId: string): Promise<QuoteView>;
  list(customerId?: string): Promise<QuoteView[]>;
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
  pendingAndHistory() {
    return this.store.list();
  }
  reject(id: string) {
    return this.store.reject(id);
  }
}
