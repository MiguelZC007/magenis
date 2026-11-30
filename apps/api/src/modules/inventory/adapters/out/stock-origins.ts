import { MAX_SALE_AMOUNT, type AvailableOrigin, type StockOrigin } from '@magenis/api-contract';
import type { Prisma } from '../../../../generated/prisma/client.js';
import { BusinessError } from '../../../shared/business-error.js';
import { inSequence } from '../../../shared/in-sequence.js';

const lotLines = {
  where: { OR: [{ linked: true }, { received: { gt: 0 } }] },
  include: { lot: { select: { number: true } } },
  orderBy: { lotId: 'asc' },
} satisfies Prisma.Product$lotLinesArgs;
const select = { stock: true, cost: true, lotLines } as const;
type Stock = Prisma.ProductGetPayload<{ select: typeof select }>;
type Allocation = Omit<Prisma.SaleStockAllocationCreateManySaleInput, 'id'>;

function available(product: Stock, stock = product.stock): AvailableOrigin[] {
  const sources = product.lotLines.map(({ lotId, remaining, lot }) => ({
    lotId,
    lotNumber: lot.number,
    quantity: remaining,
  }));
  const unassigned = stock - sources.reduce((sum, source) => sum + source.quantity, 0);
  return unassigned > 0
    ? [...sources, { lotId: null, lotNumber: null, quantity: unassigned }]
    : sources;
}

export async function readOrigins(tx: Prisma.TransactionClient, productId: string) {
  return available(await tx.product.findUniqueOrThrow({ where: { id: productId }, select }));
}

export function sameOrigins(saved: StockOrigin[], input?: StockOrigin[]) {
  if (!input) return true;
  const byLot = new Map(saved.map(({ lotId, quantity }) => [lotId, quantity]));
  return (
    input.length === byLot.size &&
    new Set(input.map(({ lotId }) => lotId)).size === input.length &&
    input.every(({ lotId, quantity }) => byLot.get(lotId) === quantity)
  );
}

function allocate(
  sources: AvailableOrigin[],
  stock: number,
  quantity: number,
  input?: StockOrigin[],
) {
  const byLot = new Map(sources.map((source) => [source.lotId, source.quantity]));
  const origins =
    input ??
    (byLot.size === 1 || stock === quantity
      ? sources.map((source) => ({
          lotId: source.lotId,
          quantity: Math.min(quantity, source.quantity),
        }))
      : []);
  if (
    new Set(origins.map((origin) => origin.lotId)).size !== origins.length ||
    origins.reduce((sum, origin) => sum + origin.quantity, 0) !== quantity ||
    origins.some(
      (origin) => origin.quantity < 1 || origin.quantity > (byLot.get(origin.lotId) ?? 0),
    )
  ) {
    throw new BusinessError('STOCK_ORIGINS_CHANGED');
  }
  return origins;
}

export async function takeStock(
  tx: Prisma.TransactionClient,
  productId: string,
  quantity: number,
  origins?: StockOrigin[],
  active?: true,
) {
  const updated = await tx.product.updateMany({
    where: { id: productId, active, stock: { gte: quantity } },
    data: { stock: { decrement: quantity } },
  });
  if (!updated.count) return null;

  const product = await tx.product.findUniqueOrThrow({ where: { id: productId }, select });
  const stock = product.stock + quantity;
  const assignment = allocate(
    available(product, stock).filter((source) => source.quantity > 0),
    stock,
    quantity,
    origins,
  );
  const ids = new Map(product.lotLines.map((line) => [line.lotId, line.id]));
  const allocations: Allocation[] = [];
  await inSequence(assignment, async (source) => {
    const lotLineId = source.lotId === null ? null : ids.get(source.lotId)!;
    const unitCost = lotLineId === null && product.cost > 0 ? product.cost : null;
    if (lotLineId) {
      await tx.stockLotLine.update({
        where: { id: lotLineId },
        data: { remaining: { decrement: source.quantity } },
      });
    }
    allocations.push({ productId, lotLineId, quantity: source.quantity, unitCost });
  });
  return { allocations, origins: assignment };
}

export async function restockLot(
  tx: Prisma.TransactionClient,
  lotId: string,
  productId: string,
  quantity: number,
) {
  const line = await tx.stockLotLine.findUnique({
    where: { lotId_productId: { lotId, productId } },
  });
  if (!line) throw new BusinessError('STOCK_ORIGINS_CHANGED');
  const sold = await tx.saleStockAllocation.aggregate({
    where: { lotLineId: line.id, sale: { cancelled: false } },
    _sum: { quantity: true },
  });
  if (line.remaining + quantity > line.received - (sold._sum.quantity ?? 0))
    throw new BusinessError('STOCK_ORIGINS_CHANGED');

  await tx.stockLotLine.update({
    where: { id: line.id },
    data: { remaining: { increment: quantity }, linked: true },
  });
}

export function validStock(count: number) {
  return count >= 0 && count <= MAX_SALE_AMOUNT;
}
