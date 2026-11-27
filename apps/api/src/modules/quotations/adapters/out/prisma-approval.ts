import type { Database } from '../../../../infrastructure/database/client.js';
import type { ApprovalStore, ApprovalTransaction } from '../../application/ports/approval-store.js';
export class PrismaApproval implements ApprovalStore {
  constructor(private readonly db: Database) {}
  transaction<T>(work: (transaction: ApprovalTransaction) => Promise<T>) {
    return this.db.$transaction((tx) =>
      work({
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
        takeAvailableUnits: async (productId, quantity) =>
          (
            await tx.product.updateMany({
              where: { id: productId, stock: { gte: quantity } },
              data: { stock: { decrement: quantity } },
            })
          ).count === 1,
        createSale: async (quotationId) => {
          await tx.sale.create({ data: { quotationId } });
        },
      }),
    );
  }
}
