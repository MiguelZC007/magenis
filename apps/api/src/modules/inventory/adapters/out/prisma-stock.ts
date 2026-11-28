import type { StockAdjustmentInput } from '@magenis/api-contract';
import type { StockAdjustments } from '../../application/ports/stock-adjustments.js';
import { Prisma } from '../../../../generated/prisma/client.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { serialTransaction } from '../../../../infrastructure/database/transaction.js';
import { BusinessError } from '../../../shared/business-error.js';
import { readOrigins, restockLot, takeStock, validStock } from './stock-origins.js';

export async function moveUnits(tx: Prisma.TransactionClient, id: string, quantity: number) {
  const p = await tx.product.findUniqueOrThrow({
    where: { id },
    include: {
      category: true,
      subcategories: { include: { categories: { select: { id: true } } } },
    },
  });
  if (p.stock + quantity < 0) throw new BusinessError('INSUFFICIENT_STOCK');
  if (!validStock(p.stock + quantity)) throw new BusinessError('INVALID_INPUT', 400);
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
  sources(productId: string) {
    return this.db.$transaction((tx) => readOrigins(tx, productId), {
      isolationLevel: 'RepeatableRead',
    });
  }

  adjust(productId: string, input: StockAdjustmentInput) {
    const { quantity, reason, requestId, origins } = input;
    if (!quantity || !reason.trim()) throw new BusinessError('INVALID_INPUT', 400);
    return serialTransaction(this.db, async (tx) => {
      if (await tx.stockAdjustment.findUnique({ where: { id: requestId } })) return;
      let recordedOrigins = origins;
      if (quantity < 0) {
        const taken = await takeStock(tx, productId, -quantity, origins);
        if (!taken) throw new BusinessError('INSUFFICIENT_STOCK');
        recordedOrigins = taken.origins;
      } else {
        recordedOrigins = origins ?? [{ lotId: null, quantity }];
        const origin = recordedOrigins[0];
        if (recordedOrigins.length !== 1 || !origin || origin.quantity !== quantity)
          throw new BusinessError('STOCK_ORIGINS_CHANGED');
        await moveUnits(tx, productId, quantity);
        if (origin.lotId) await restockLot(tx, origin.lotId, productId, quantity);
      }
      await tx.stockAdjustment.create({
        data: {
          id: requestId,
          productId,
          quantity,
          reason: reason.trim(),
          origins: recordedOrigins.map(({ lotId, quantity }) => ({ lotId, quantity })),
        },
      });
    });
  }
}
