import type { QuoteView, Selection } from '@magenis/api-contract';
import { Prisma } from '../../../../generated/prisma/client.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { BusinessError } from '../../../shared/business-error.js';
import { reviewCart } from '../../../cart/domain/review-cart.js';
import { manualSaleDetails } from '../../../sales/adapters/out/manual-sale-details.js';
import {
  adminPage,
  commerceDates,
  nameSearch,
  pageOffset,
  type CommerceListQuery,
} from '../../../shared/admin-pagination.js';
import type { QuotationStore } from '../../application/quotation-service.js';

const include = {
  lines: true,
  sale: { select: { cancelled: true, discountAmount: true } },
  customer: { select: { name: true } },
} as const;
type Record = Prisma.QuotationGetPayload<{ include: typeof include }>;
function view(row: Record, admin = false): QuoteView {
  const lines = row.lines.map(({ productId, name, price, quantity }) => ({
    name,
    price,
    quantity,
    ...(admin && { productId }),
  }));
  const manualSale =
    row.source === 'MANUAL_SALE' && row.sale
      ? manualSaleDetails(row.lines, row.sale.discountAmount)
      : undefined;
  return {
    id: row.id,
    status: row.sale?.cancelled ? 'CANCELLED' : row.status,
    customerName: row.customer.name,
    lines,
    total: manualSale?.total ?? lines.reduce((sum, line) => sum + line.price * line.quantity, 0),
    ...(manualSale && { manualSale }),
  };
}
async function price(tx: Prisma.TransactionClient, items: Selection[]) {
  const products = await tx.product.findMany({
    where: { id: { in: items.map((item) => item.productId) } },
    select: { id: true, name: true, stock: true, price: true, active: true },
  });
  return reviewCart(items, products);
}
export class PrismaQuotations implements QuotationStore {
  constructor(private readonly db: Database) {}
  review(items: Selection[]) {
    return price(this.db, items);
  }
  async list(customerId?: string) {
    const rows = await this.db.quotation.findMany({
      where: customerId === undefined ? { source: 'STOREFRONT' } : { customerId },
      include,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => view(row, customerId === undefined));
  }
  async adminPage(query: CommerceListQuery) {
    const name = nameSearch(query.q);
    const where: Prisma.QuotationWhereInput = {
      source: 'STOREFRONT',
      createdAt: commerceDates(query),
      customer: name ? { name } : undefined,
      status: query.status === 'CANCELLED' ? undefined : query.status,
      sale: query.status === 'APPROVED' ? { isNot: { cancelled: true } } : undefined,
      ...(query.status === 'CANCELLED' && { sale: { is: { cancelled: true } } }),
    };
    const [total, rows] = await this.db.$transaction(
      [
        this.db.quotation.count({ where }),
        this.db.quotation.findMany({
          where,
          include,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: pageOffset(query),
          take: query.pageSize,
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return adminPage(
      query,
      total,
      rows.map((row) => ({ ...view(row, true), createdAt: row.createdAt.toISOString() })),
    );
  }

  async submit(customerId: string, items: Selection[], requestId: string) {
    return this.db.$transaction(async (tx) => {
      const where = { customerId_requestId: { customerId, requestId } };
      const found = await tx.quotation.findUnique({ where, include });
      if (found) return view(found);
      const cart = await price(tx, items);
      if (!cart.canSubmit) throw new BusinessError('CART_CHANGED');
      const lines = cart.lines.map(({ productId, name, quantity, price }) => ({
        productId,
        name,
        quantity,
        price,
      }));
      return view(
        await tx.quotation.create({
          data: { customerId, requestId, lines: { create: lines } },
          include,
        }),
      );
    });
  }
  async reject(id: string) {
    const changed = await this.db.quotation.updateMany({
      where: { id, status: 'PENDING', source: 'STOREFRONT' },
      data: { status: 'REJECTED' },
    });
    if (!changed.count) throw new BusinessError('QUOTATION_CLOSED');
  }
}
