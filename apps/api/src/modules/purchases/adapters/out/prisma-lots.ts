import type { LotDetail, LotInput, LotSummary } from '@magenis/api-contract';
import type { Prisma } from '../../../../generated/prisma/client.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { serialTransaction } from '../../../../infrastructure/database/transaction.js';
import { moveUnits } from '../../../inventory/adapters/out/prisma-stock.js';
import { validStock } from '../../../inventory/adapters/out/stock-origins.js';
import { adminPage, pageOffset, type AdminPagination } from '../../../shared/admin-pagination.js';
import { BusinessError } from '../../../shared/business-error.js';

const counts = { received: true, remaining: true } as const;
type StockLotCounts = Prisma.StockLotGetPayload<{ include: { lines: { select: typeof counts } } }>;

function summary(lot: StockLotCounts): LotSummary {
  const received = lot.lines.reduce((sum, line) => sum + line.received, 0);
  return {
    id: lot.id,
    number: lot.number,
    purchaseDate: lot.purchaseDate.toISOString().slice(0, 10),
    cost: lot.cost,
    received,
    remaining: lot.lines.reduce((sum, line) => sum + line.remaining, 0),
    averageCost: received > 0 ? Math.round(lot.cost / received) : null,
  };
}

export class PrismaLots {
  constructor(private readonly db: Database) {}

  async page(query: AdminPagination) {
    const term = query.q?.trim();
    const number = Number(term);
    const where: Prisma.StockLotWhereInput = term
      ? { number: Number.isInteger(number) && validStock(number) ? number : 0 }
      : {};
    const [total, rows] = await this.db.$transaction(
      [
        this.db.stockLot.count({ where }),
        this.db.stockLot.findMany({
          where,
          include: { lines: { select: counts } },
          orderBy: [{ purchaseDate: 'desc' }, { number: 'desc' }],
          skip: pageOffset(query),
          take: query.pageSize,
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return adminPage(query, total, rows.map(summary));
  }

  async detail(id: string): Promise<LotDetail> {
    const lot = await this.db.stockLot.findUniqueOrThrow({
      where: { id },
      include: {
        lines: {
          where: { OR: [{ linked: true }, { received: { gt: 0 } }] },
          include: { product: { select: { name: true } } },
          orderBy: [{ product: { name: 'asc' } }, { productId: 'asc' }],
        },
      },
    });
    return {
      ...summary(lot),
      lines: lot.lines.map(({ productId, product, received, remaining, linked }) => ({
        productId,
        name: product.name,
        received,
        remaining,
        linked,
      })),
    };
  }

  async create(input: LotInput) {
    const lot = await this.db.stockLot.upsert({
      where: { id: input.id },
      create: { ...input, purchaseDate: new Date(input.purchaseDate) },
      update: {},
    });
    if (
      lot.cost !== input.cost ||
      lot.purchaseDate.toISOString().slice(0, 10) !== input.purchaseDate
    )
      throw new BusinessError('LOT_REQUEST_CONFLICT');

    return { id: lot.id };
  }

  revise(lotId: string, productId: string, requestId: string, receive?: number) {
    return serialTransaction(this.db, async (tx) => {
      const operation = receive === undefined ? 'UNLINK' : 'LINK';
      const replay = await tx.stockReceiptChange.findUnique({
        where: { id: requestId },
        include: { line: { select: { lotId: true, productId: true } } },
      });
      if (replay) {
        if (
          replay.line.lotId !== lotId ||
          replay.line.productId !== productId ||
          replay.operation !== operation ||
          (receive !== undefined && replay.quantity !== receive)
        )
          throw new BusinessError('LOT_REQUEST_CONFLICT');
        return;
      }

      await tx.stockLot.findUniqueOrThrow({ where: { id: lotId }, select: { id: true } });
      const where = { lotId_productId: { lotId, productId } };
      const line = await tx.stockLotLine.findUnique({ where });
      if (receive === undefined && !line?.linked) throw new BusinessError('NOT_FOUND', 404);
      const quantity = receive ?? -line!.remaining;
      const received = (line?.received ?? 0) + quantity;
      if (!validStock(received)) throw new BusinessError('INVALID_INPUT', 400);

      if (quantity !== 0) await moveUnits(tx, productId, quantity);
      const change = { id: requestId, quantity, operation };
      await tx.stockLotLine.upsert({
        where,
        create: { lotId, productId, received, remaining: quantity, receipts: { create: change } },
        update: {
          received,
          remaining: { increment: quantity },
          linked: receive !== undefined,
          receipts: { create: change },
        },
      });
    });
  }
}
