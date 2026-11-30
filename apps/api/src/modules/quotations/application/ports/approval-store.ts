import type { StockOrigin } from '@magenis/api-contract';

export interface ApprovalTransaction {
  claimPending(id: string): Promise<boolean>;
  previouslyApproved(id: string): Promise<boolean>;
  lines(id: string): Promise<{ productId: string; quantity: number }[]>;
  takeAvailableUnits(
    productId: string,
    quantity: number,
    origins?: StockOrigin[],
  ): Promise<boolean>;
  createSale(id: string): Promise<void>;
}
export interface ApprovalStore {
  transaction<T>(work: (transaction: ApprovalTransaction) => Promise<T>): Promise<T>;
}
