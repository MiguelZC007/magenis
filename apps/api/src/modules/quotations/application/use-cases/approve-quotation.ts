import type { ApprovalStore } from '../ports/approval-store.js';
import { BusinessError } from '../../../shared/business-error.js';
import { inSequence } from '../../../shared/in-sequence.js';
export class ApproveQuotation {
  constructor(private readonly store: ApprovalStore) {}
  execute(id: string) {
    return this.store.transaction(async (tx) => {
      if (!(await tx.claimPending(id))) {
        if (await tx.previouslyApproved(id)) return;
        throw new BusinessError('QUOTATION_CLOSED');
      }
      const lines = await tx.lines(id);
      await inSequence(lines, async (line) => {
        if (!(await tx.takeAvailableUnits(line.productId, line.quantity)))
          throw new BusinessError('INSUFFICIENT_STOCK');
      });
      await tx.createSale(id);
    });
  }
}
