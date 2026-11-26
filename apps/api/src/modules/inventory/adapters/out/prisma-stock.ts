import type { StockAdjustments } from '../../application/ports/stock-adjustments.js';
import { Prisma } from '../../../../generated/prisma/client.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { serialTransaction } from '../../../../infrastructure/database/transaction.js';
import { BusinessError } from '../../../shared/business-error.js';
export async function moveUnits(tx: Prisma.TransactionClient, id: string, quantity: number) {
  const p = await tx.product.findUniqueOrThrow({
    where: { id },
    include: {
      category: true,
      subcategories: { include: { categories: { select: { id: true } } } },
    },
  });
  if (p.stock + quantity < 0) throw new BusinessError('INSUFFICIENT_STOCK');
  const replenished = p.stock === 0 && quantity > 0;
  const canPublish =
    p.category.active &&
    p.subcategories.every(
      (s) => s.active && (!s.categories.length || s.categories.some((c) => c.id === p.categoryId)),
    );
  await tx.product.update({
    where: { id },
    data: {
      stock: { increment: quantity },
      ...(replenished ? { inQuotation: false, active: p.active && canPublish } : {}),
    },
  });
}
export class PrismaStock implements StockAdjustments {
  constructor(private readonly db: Database) {}
  adjust(productId: string, input: { requestId: string; quantity: number; reason: string }) {
    if (!input.quantity || !input.reason.trim()) throw new BusinessError('INVALID_INPUT', 400);
    return serialTransaction(this.db, async (tx) => {
      if (await tx.stockAdjustment.findUnique({ where: { id: input.requestId } })) return;
      await moveUnits(tx, productId, input.quantity);
      await tx.stockAdjustment.create({
        data: {
          id: input.requestId,
          productId,
          quantity: input.quantity,
          reason: input.reason.trim(),
        },
      });
    });
  }
}
