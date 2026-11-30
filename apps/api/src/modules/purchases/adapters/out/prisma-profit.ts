import type { ProfitReport } from '@magenis/api-contract';
import type { Database } from '../../../../infrastructure/database/client.js';
import { commerceDates, type CommerceListQuery } from '../../../shared/admin-pagination.js';
import { calculateProfit } from '../../domain/profit-calculation.js';
import { calendarDates } from './prisma-expenses.js';

export class PrismaProfit {
  constructor(private readonly db: Database) {}

  async report(query: Pick<CommerceListQuery, 'from' | 'to'>): Promise<ProfitReport> {
    const saleRange = commerceDates(query);
    const dates = calendarDates(query);
    const filtered = Boolean(query.from || query.to);
    const [lots, expenses, sales] = await this.db.$transaction(
      [
        this.db.stockLot.findMany({ include: { lines: { select: { received: true } } } }),
        this.db.operatingExpense.findMany({
          where: {
            voided: false,
            ...(filtered && { OR: [{ date: dates }, { lotId: { not: null } }] }),
          },
          select: { lotId: true, date: true, amount: true },
        }),
        this.db.sale.findMany({
          where: {
            cancelled: false,
            ...(filtered && {
              OR: [
                { createdAt: saleRange },
                { stockSources: { some: { lotLineId: { not: null } } } },
              ],
            }),
          },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: {
            createdAt: true,
            discountAmount: true,
            quotation: {
              select: {
                lines: {
                  orderBy: { productId: 'asc' },
                  select: { productId: true, price: true, quantity: true, discountAmount: true },
                },
              },
            },
            stockSources: {
              orderBy: [{ lotLineId: 'asc' }, { id: 'asc' }],
              select: {
                productId: true,
                lotLine: { select: { lotId: true } },
                unitCost: true,
                quantity: true,
              },
            },
          },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    const calendar = {
      gte: dates.gte,
      lt: dates.lte && new Date(dates.lte.getTime() + 86_400_000),
    };
    return calculateProfit(lots, expenses, sales, calendar, saleRange);
  }
}
