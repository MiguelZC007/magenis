import type { Expense, ExpenseInput } from '@magenis/api-contract';
import type { OperatingExpense } from '../../../../generated/prisma/client.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import {
  adminPage,
  commerceDates,
  nameSearch,
  pageOffset,
  type CommerceListQuery,
} from '../../../shared/admin-pagination.js';
import { BusinessError } from '../../../shared/business-error.js';

export function calendarDates(query: Pick<CommerceListQuery, 'from' | 'to'>) {
  commerceDates(query);
  return {
    gte: query.from ? new Date(query.from) : undefined,
    lte: query.to ? new Date(query.to) : undefined,
  };
}

function expenseView(row: OperatingExpense & { lot: { number: number } | null }): Expense {
  return {
    id: row.id,
    date: row.date.toISOString().slice(0, 10),
    concept: row.concept,
    amount: row.amount,
    lotId: row.lotId,
    lotNumber: row.lot?.number ?? null,
  };
}

export class PrismaExpenses {
  constructor(private readonly db: Database) {}

  async page(query: CommerceListQuery) {
    const where = { voided: false, date: calendarDates(query), concept: nameSearch(query.q) };
    const [total, rows] = await this.db.$transaction(
      [
        this.db.operatingExpense.count({ where }),
        this.db.operatingExpense.findMany({
          where,
          orderBy: [{ date: 'desc' }, { id: 'desc' }],
          include: { lot: { select: { number: true } } },
          skip: pageOffset(query),
          take: query.pageSize,
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return adminPage(query, total, rows.map(expenseView));
  }

  async save({ id, date, concept, amount, lotId }: ExpenseInput) {
    const name = concept.trim();
    if (!name) throw new BusinessError('INVALID_INPUT', 400);

    return this.db.$transaction(async (tx) => {
      if (lotId)
        await tx.stockLot.findUniqueOrThrow({ where: { id: lotId }, select: { id: true } });
      const data = { date: new Date(date), concept: name, amount, lotId };
      const row = await tx.operatingExpense.upsert({
        where: { id, voided: false },
        create: { id, ...data },
        update: data,
        include: { lot: { select: { number: true } } },
      });
      return expenseView(row);
    });
  }

  async void(id: string) {
    await this.db.operatingExpense.update({ where: { id }, data: { voided: true } });
  }
}
