import type { ManualSaleRequest, ManualSaleResult } from '@magenis/api-contract';

export abstract class ManualSales {
  abstract create(input: ManualSaleRequest): Promise<ManualSaleResult>;
}
