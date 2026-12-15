import type { CatalogSort, Product } from '@magenis/api-contract';
import type { Prisma } from '../../../../generated/prisma/client.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { BusinessError } from '../../../shared/business-error.js';
import type { CatalogReader } from '../../application/ports/catalog-reader.js';
import { currentPrice } from '../../domain/pricing.js';
import { publicProduct } from '../../domain/product.js';

export const categoryFields = { id: true, slug: true, name: true } as const;
const alphabetical = [
  { name: 'asc' },
  { id: 'asc' },
] satisfies Prisma.ProductOrderByWithRelationInput[];
const withCategory = { category: { select: categoryFields }, discount: true } as const;
const inStock = { gt: 0 };

function running(now: Date) {
  return {
    active: true,
    AND: [
      { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
      { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    ],
  };
}

async function readGroup(
  tx: Prisma.TransactionClient,
  where: Prisma.ProductWhereInput,
  sort: CatalogSort,
  skip: number,
  take: number,
  now: number,
) {
  if (sort === 'name')
    return tx.product.findMany({ where, skip, take, include: withCategory, orderBy: alphabetical });
  const direction = sort === 'price-asc' ? 1 : -1;
  if (!(await tx.product.count({ where: { ...where, discount: running(new Date(now)) } }))) {
    return tx.product.findMany({
      where,
      skip,
      take,
      include: withCategory,
      orderBy: [{ price: direction === 1 ? 'asc' : 'desc' }, ...alphabetical],
    });
  }
  // Ordenar los precios vigentes antes de paginar; cargar las fichas solo para la página pedida.
  const prices = await tx.product.findMany({
    where,
    select: { id: true, price: true, discount: true },
    orderBy: alphabetical,
  });
  const ids = prices
    .map((p) => ({ id: p.id, price: currentPrice(p, now).price }))
    .sort((a, b) => direction * (a.price - b.price))
    .slice(skip, skip + take)
    .map((p) => p.id);
  const rows = await tx.product.findMany({ where: { id: { in: ids } }, include: withCategory });
  const lookup = new Map(rows.map((row) => [row.id, row]));
  return ids.map((id) => lookup.get(id)!);
}

export class PrismaCatalog implements CatalogReader {
  constructor(private readonly db: Database) {}
  async list(
    search?: string,
    category?: string,
    sort: CatalogSort = 'name',
    page = 1,
    pageSize = 20,
    offers = false,
  ) {
    const now = Date.now();
    const where = {
      active: true,
      ...(offers && { discount: running(new Date(now)) }),
      ...(search ? { name: { contains: search, mode: 'insensitive' as const } } : {}),
      ...(category ? { category: { slug: category } } : {}),
    };
    const offset = (page - 1) * pageSize;
    // Una página puede cruzar el límite entre disponibles y vendidos. Leer ambos
    // grupos en la misma instantánea evita duplicados si cambia el stock.
    const { rows, total } = await this.db.$transaction(
      async (tx) => {
        const available = await tx.product.count({ where: { ...where, stock: inStock } });
        const sold = await tx.product.count({ where: { ...where, stock: 0 } });
        const read = (stock: number | typeof inStock, skip: number, take: number) =>
          readGroup(tx, { ...where, stock }, sort, skip, take, now);
        const rows = offset < available ? await read(inStock, offset, pageSize) : [];
        const soldOffset = Math.max(0, offset - available);
        if (rows.length < pageSize && soldOffset < sold) {
          rows.push(...(await read(0, soldOffset, pageSize - rows.length)));
        }
        return { rows, total: available + sold };
      },
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      items: rows.map((row) => publicProduct(row, now)),
      total,
      page,
      pageSize,
      hasMore: page * pageSize < total,
    };
  }
  productIndex() {
    return this.db.product.findMany({
      where: { active: true },
      select: { slug: true },
      orderBy: { id: 'asc' },
    });
  }
  async detail(slug: string) {
    const now = Date.now();
    const row = await this.db.product.findFirst({
      where: { slug, active: true },
      include: { ...withCategory, subcategories: { select: { id: true } } },
    });
    if (!row) throw new BusinessError('NOT_FOUND', 404);

    const limit = 4;
    const related: Product[] = [];
    const ids = row.subcategories.map(({ id }) => id);
    // Cada consulta completa los huecos que dejó la anterior, sin repetir sugerencias.
    const append = async (where: Prisma.ProductWhereInput) => {
      if (related.length === limit) return;
      const matches = await this.db.product.findMany({
        include: withCategory,
        where: { ...where, active: true, id: { notIn: [row.id, ...related.map(({ id }) => id)] } },
        orderBy: alphabetical,
        take: limit - related.length,
      });
      related.push(...matches.map((match) => publicProduct(match, now)));
    };
    const suggest = async (stock: number | typeof inStock) => {
      if (ids.length) await append({ stock, subcategories: { some: { id: { in: ids } } } });
      await append({ stock, categoryId: row.categoryId });
    };
    await suggest(inStock);
    if (related.length < limit) await suggest(0);
    return { ...publicProduct(row, now), related };
  }
  categories() {
    return this.db.category.findMany({
      where: { active: true },
      select: categoryFields,
      orderBy: { name: 'asc' },
    });
  }
  async categoryPreviews() {
    const limit = 3;
    const previews = (stock: number | typeof inStock, ids?: string[]) =>
      this.db.category.findMany({
        where: { active: true, id: { in: ids } },
        orderBy: { name: 'asc' },
        select: {
          ...categoryFields,
          products: {
            where: { active: true, stock },
            select: { slug: true, name: true, image: true, stock: true },
            orderBy: alphabetical,
            take: limit,
          },
        },
      });
    const categories = await previews(inStock);
    const incomplete = categories.filter(({ products }) => products.length < limit);
    if (incomplete.length) {
      const sold = await previews(
        0,
        incomplete.map(({ id }) => id),
      );
      const byCategory = new Map(sold.map(({ id, products }) => [id, products]));
      for (const { id, products } of incomplete) {
        products.push(...(byCategory.get(id) ?? []).slice(0, limit - products.length));
      }
    }
    return categories;
  }
}
