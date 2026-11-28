import type { ProductOrigins } from '@magenis/api-contract';
import type { ApprovalStore } from '../ports/approval-store.js';
import { BusinessError } from '../../../shared/business-error.js';
import { inSequence } from '../../../shared/in-sequence.js';
export class ApproveQuotation {
  constructor(private readonly store: ApprovalStore) {}
  execute(id: string, selection: ProductOrigins[] = []) {
    return this.store.transaction(async (tx) => {
      if (!(await tx.claimPending(id))) {
        if (await tx.previouslyApproved(id)) return;
        throw new BusinessError('QUOTATION_CLOSED');
      }
      const lines = await tx.lines(id);
      const byProduct = new Map(selection.map((entry) => [entry.productId, entry.origins]));
      const productIds = new Set(lines.map((line) => line.productId));
      if (
        byProduct.size !== selection.length ||
        selection.some((entry) => !productIds.has(entry.productId))
      )
        throw new BusinessError('STOCK_ORIGINS_CHANGED');
      await inSequence(lines, async (line) => {
        if (
          !(await tx.takeAvailableUnits(
            line.productId,
            line.quantity,
            byProduct.get(line.productId),
          ))
        )
          throw new BusinessError('INSUFFICIENT_STOCK');
      });
      await tx.createSale(id);
    });
  }
}
