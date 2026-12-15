import type { DiscountInput } from '@magenis/api-contract';
import type { Database } from '../../../../infrastructure/database/client.js';
import { serialTransaction } from '../../../../infrastructure/database/transaction.js';
import { BusinessError } from '../../../shared/business-error.js';
import { validOffer } from '../../domain/pricing.js';

type Version = { id: string; revision: number };

function checkVersion(result: { count: number }) {
  if (!result.count) throw new BusinessError('DISCOUNT_CHANGED');
}

export class PrismaDiscounts {
  constructor(private readonly db: Database) {}

  async list() {
    const rows = await this.db.discount.findMany({
      include: { products: { select: { id: true } } },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return rows.map(({ products, ...row }) => ({ ...row, productIds: products.map((p) => p.id) }));
  }

  save(input: DiscountInput & Partial<Version>) {
    const { id, revision, kind, value, active } = input;
    const name = input.name.trim();
    const startsAt = input.startsAt ? new Date(input.startsAt) : null;
    const endsAt = input.endsAt ? new Date(input.endsAt) : null;
    if (
      !name ||
      (kind === 'PERCENT' && value >= 10000) ||
      (startsAt && endsAt && startsAt >= endsAt) ||
      Boolean(id) !== Boolean(revision)
    )
      throw new BusinessError('INVALID_INPUT', 400);
    const data = { name, kind, value, active, startsAt, endsAt };
    return serialTransaction(this.db, async (tx) => {
      if (!id) return tx.discount.create({ data, select: { id: true } });
      checkVersion(
        await tx.discount.updateMany({
          where: { id, revision },
          data: { ...data, revision: { increment: 1 } },
        }),
      );
      const products = await tx.product.findMany({
        where: { discountId: id },
        select: { price: true },
      });
      for (const product of products) validOffer(product.price, data);
      return { id };
    });
  }

  assign({ id, revision, productIds }: Version & { productIds: string[] }) {
    return serialTransaction(this.db, async (tx) => {
      checkVersion(
        await tx.discount.updateMany({
          where: { id, revision },
          data: { revision: { increment: 1 } },
        }),
      );
      const discount = await tx.discount.findUniqueOrThrow({ where: { id } });
      const eligible = { id: { in: productIds }, OR: [{ discountId: null }, { discountId: id }] };
      const products = await tx.product.findMany({ where: eligible, select: { price: true } });
      if (products.length !== productIds.length) throw new BusinessError('DISCOUNT_OCCUPIED');
      for (const product of products) validOffer(product.price, discount);
      await tx.product.updateMany({
        where: { discountId: id, id: { notIn: productIds } },
        data: { discountId: null },
      });
      const assigned = await tx.product.updateMany({ where: eligible, data: { discountId: id } });
      if (assigned.count !== productIds.length) throw new BusinessError('DISCOUNT_OCCUPIED');
      return { id };
    });
  }

  async remove({ id, revision }: Version) {
    checkVersion(await this.db.discount.deleteMany({ where: { id, revision } }));
    return { id };
  }
}
