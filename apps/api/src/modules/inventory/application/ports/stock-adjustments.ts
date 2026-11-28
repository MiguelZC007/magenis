import type { AvailableOrigin, StockAdjustmentInput } from '@magenis/api-contract';

export abstract class StockAdjustments {
  abstract sources(productId: string): Promise<AvailableOrigin[]>;
  abstract adjust(productId: string, input: StockAdjustmentInput): Promise<void>;
}
