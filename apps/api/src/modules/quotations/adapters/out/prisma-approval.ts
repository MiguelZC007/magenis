import type { Prisma } from '../../../../generated/prisma/client.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { serialTransaction } from '../../../../infrastructure/database/transaction.js';
import { takeStock } from '../../../inventory/adapters/out/stock-origins.js';
import type { ApprovalStore, ApprovalTransaction } from '../../application/ports/approval-store.js';

export class PrismaApproval implements ApprovalStore {
  constructor(private readonly db: Database) {}

  transaction<T>(work: (transaction: ApprovalTransaction) => Promise<T>) {
    return serialTransaction(this.db, (tx) => {
      const sources: Prisma.SaleStockAllocationCreateManySaleInput[] = [];
      return work({
        claimPending: async (id) =>
          (
            await tx.quotation.updateMany({
              where: { id, status: 'PENDING', source: 'STOREFRONT' },
              data: { status: 'APPROVED' },
            })
          ).count === 1,
        previouslyApproved: async (id) =>
          !!(await tx.quotation.findFirst({
            where: { id, status: 'APPROVED', source: 'STOREFRONT' },
            select: { id: true },
          })),
        lines: (id) =>
          tx.quoteLine.findMany({
            where: { quotationId: id },
            select: { productId: true, quantity: true },
            orderBy: { productId: 'asc' },
          }),
        takeAvailableUnits: async (productId, quantity, origins) => {
          const taken = await takeStock(tx, productId, quantity, origins);
          if (!taken) return false;
          sources.push(...taken.allocations);
          return true;
        },
        createSale: async (quotationId) => {
          await tx.sale.create({
            data: { quotationId, stockSources: { createMany: { data: sources } } },
          });
        },
      });
    });
  }
}
