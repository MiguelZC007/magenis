import type { CatalogSort, Product } from '@magenis/api-contract';
import type { Prisma } from '../../../../generated/prisma/client.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { BusinessError } from '../../../shared/business-error.js';
import type { CatalogReader } from '../../application/ports/catalog-reader.js';
import { publicProduct } from '../../domain/product.js';

export const categoryFields = { id: true, slug: true, name: true } as const;
const alphabetical = [
  { name: 'asc' },
  { id: 'asc' },
] satisfies Prisma.ProductOrderByWithRelationInput[];
const withCategory = { category: { select: categoryFields } };
const inStock = { gt: 0 };

export class PrismaCatalog implements CatalogReader {
  constructor(private readonly db: Database) {}
  async list(
    search?: string,
    category?: string,
    sort: CatalogSort = 'name',
    page = 1,
    pageSize = 20,
  ) {
    const where = {
      active: true,
      ...(search ? { name: { contains: search, mode: 'insensitive' as const } } : {}),
      ...(category ? { category: { slug: category } } : {}),
    };
    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      sort === 'name'
        ? alphabetical
        : [{ price: sort === 'price-asc' ? 'asc' : 'desc' }, ...alphabetical];
    const offset = (page - 1) * pageSize;
    // Una página puede cruzar el límite entre disponibles y vendidos. Leer ambos
    // grupos en la misma instantánea evita duplicados si cambia el stock.
    const { rows, total } = await this.db.$transaction(
      async (tx) => {
        const available = await tx.product.count({ where: { ...where, stock: inStock } });
        const sold = await tx.product.count({ where: { ...where, stock: 0 } });
        const read = (stock: number | typeof inStock, skip: number, take: number) =>
          tx.product.findMany({
            where: { ...where, stock },
            skip,
            take,
            include: withCategory,
            orderBy,
          });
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
      items: rows.map(publicProduct),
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
    const row = await this.db.product.findFirst({
      where: { slug, active: true },
      include: { category: { select: categoryFields }, subcategories: { select: { id: true } } },
    });
    if (!row) throw new BusinessError('NOT_FOUND', 404);

    const limit = 4;
    const related: Product[] = [];
    const groups: Prisma.ProductWhereInput[] = [];
    if (row.subcategories.length) {
      const ids = row.subcategories.map(({ id }) => id);
      groups.push({ subcategories: { some: { id: { in: ids } } } });
    }
    groups.push({ categoryId: row.categoryId });
    for (const stock of [inStock, 0]) {
      for (const group of groups) {
        if (related.length === limit) break;
        const matches = await this.db.product.findMany({
          include: withCategory,
          where: {
            ...group,
            active: true,
            stock,
            id: { notIn: [row.id, ...related.map(({ id }) => id)] },
          },
          orderBy: alphabetical,
          take: limit - related.length,
        });
        related.push(...matches.map(publicProduct));
      }
    }
    return { ...publicProduct(row), related };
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
