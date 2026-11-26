import type { SaleCancellations } from '../../application/ports/sale-cancellations.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { serialTransaction } from '../../../../infrastructure/database/transaction.js';
import { inSequence } from '../../../shared/in-sequence.js';
import { moveUnits } from '../../../inventory/adapters/out/prisma-stock.js';
export class PrismaSales implements SaleCancellations {
  constructor(private readonly db: Database) {}
  cancel(id: string) {
    return serialTransaction(this.db, async (tx) => {
      const sale = await tx.sale.findUniqueOrThrow({
        where: { id },
        include: { quotation: { include: { lines: { orderBy: { productId: 'asc' } } } } },
      });
      if (sale.cancelled) return;
      await inSequence(sale.quotation.lines, (line) =>
        moveUnits(tx, line.productId, line.quantity),
      );
      await tx.sale.update({ where: { id }, data: { cancelled: true } });
    });
  }
}
