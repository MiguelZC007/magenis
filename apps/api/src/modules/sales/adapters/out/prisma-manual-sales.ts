import { type ManualSaleRequest, priceSale, type SaleDiscount } from '@magenis/api-contract';
import { Prisma } from '../../../../generated/prisma/client.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { serialTransaction } from '../../../../infrastructure/database/transaction.js';
import { currentPrice } from '../../../catalog/domain/pricing.js';
import { sameOrigins, takeStock } from '../../../inventory/adapters/out/stock-origins.js';
import { BusinessError } from '../../../shared/business-error.js';
import { inSequence } from '../../../shared/in-sequence.js';
import type { ManualSales } from '../../application/ports/manual-sales.js';
import { manualSaleDetails } from './manual-sale-details.js';

const include = {
  quotation: { include: { lines: { orderBy: { productId: 'asc' } } } },
  stockSources: { include: { lotLine: { select: { lotId: true } } } },
} as const;
type RecordedSale = Prisma.SaleGetPayload<{ include: typeof include }>;
type StoredDiscount = Pick<RecordedSale, 'discountKind' | 'discountValue'>;

function discountFields(discount: SaleDiscount | undefined, amount: number) {
  return { discountKind: discount?.kind, discountValue: discount?.value, discountAmount: amount };
}

function sameDiscount(stored: StoredDiscount, discount?: SaleDiscount) {
  return (
    stored.discountKind === (discount?.kind ?? null) &&
    stored.discountValue === (discount?.value ?? null)
  );
}

function replay(sale: RecordedSale, request: ManualSaleRequest) {
  const { customerId, lines } = sale.quotation;
  const items = new Map(request.items.map((line) => [line.productId, line]));
  const matches =
    customerId === request.customerId &&
    lines.length === items.size &&
    sameDiscount(sale, request.discount) &&
    lines.every((line) => {
      const item = items.get(line.productId);
      return (
        item?.quantity === line.quantity &&
        item.unitPrice === line.price &&
        item.originalPrice === (line.originalPrice ?? undefined) &&
        sameDiscount(line, item.discount) &&
        sameOrigins(
          sale.stockSources
            .filter((source) => source.productId === line.productId)
            .map((source) => ({ lotId: source.lotLine?.lotId ?? null, quantity: source.quantity })),
          item.origins,
        )
      );
    });
  if (!matches) throw new BusinessError('SALE_REQUEST_CONFLICT');
  const { subtotal, discountAmount, total } = manualSaleDetails(lines, sale.discountAmount);
  return { id: sale.id, subtotal, discountAmount, total };
}

export class PrismaManualSales implements ManualSales {
  constructor(private readonly db: Database) {}

  async create(request: ManualSaleRequest) {
    const { customerId, requestId, items, discount } = request;
    const pricing = priceSale(request);
    if (!pricing || new Set(items.map((item) => item.productId)).size !== items.length)
      throw new BusinessError('INVALID_SALE', 400);
    const where = { manualRequestId: requestId };
    try {
      return await serialTransaction(this.db, async (tx) => {
        const existing = await tx.sale.findUnique({ where, include });
        if (existing) return replay(existing, request);

        const customer = await tx.account.findUnique({
          where: { id: customerId, role: 'CUSTOMER' },
          select: { id: true },
        });
        if (!customer) throw new BusinessError('NOT_FOUND', 404);
        const products = await tx.product.findMany({
          where: { id: { in: items.map((line) => line.productId) }, active: true },
          select: { id: true, name: true, price: true, discount: true },
        });
        if (products.length !== items.length) throw new BusinessError('UNAVAILABLE');
        const byId = new Map(products.map((product) => [product.id, product]));
        const now = Date.now();
        for (const item of items) {
          const current = currentPrice(byId.get(item.productId)!, now);
          if (
            item.originalPrice !== current.originalPrice ||
            (current.discount && (discount || item.discount || item.unitPrice !== current.price))
          ) {
            throw new BusinessError('OFFER_CHANGED');
          }
        }
        const lines = pricing.lines.toSorted((a, b) => a.productId.localeCompare(b.productId));
        const sources: Prisma.SaleStockAllocationCreateManySaleInput[] = [];
        await inSequence(lines, async ({ productId, quantity, origins }) => {
          const taken = await takeStock(tx, productId, quantity, origins, true);
          if (!taken) throw new BusinessError('INSUFFICIENT_STOCK');
          sources.push(...taken.allocations);
        });
        const sale = await tx.sale.create({
          data: {
            manualRequestId: requestId,
            stockSources: { createMany: { data: sources } },
            ...discountFields(discount, pricing.saleDiscount),
            quotation: {
              create: {
                customerId,
                requestId: 'manual:' + requestId,
                source: 'MANUAL_SALE',
                status: 'APPROVED',
                lines: {
                  create: lines.map((line) => ({
                    productId: line.productId,
                    name: byId.get(line.productId)!.name,
                    quantity: line.quantity,
                    price: line.unitPrice,
                    originalPrice: line.originalPrice,
                    ...discountFields(line.discount, line.discountAmount),
                  })),
                },
              },
            },
          },
          select: { id: true },
        });
        return { id: sale.id, ...pricing.amounts };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await this.db.sale.findUnique({ where, include });
        if (existing) return replay(existing, request);
      }
      throw error;
    }
  }
}
