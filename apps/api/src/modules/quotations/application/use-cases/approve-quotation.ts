import type { ApprovalStore } from '../ports/approval-store.js';
import { BusinessError } from '../../../shared/business-error.js';
export class ApproveQuotation {
  constructor(private store: ApprovalStore) {}
  execute(id: string) {
    return this.store.transaction(async (tx) => {
      if (!(await tx.claimPending(id))) {
        if (await tx.previouslyApproved(id)) return;
        throw new BusinessError('QUOTATION_CLOSED');
      }
      for (const line of await tx.lines(id)) {
        if (!(await tx.takeAvailableUnits(line.productId, line.quantity)))
          throw new BusinessError('INSUFFICIENT_STOCK');
      }
      await tx.createSale(id);
    });
  }
}
