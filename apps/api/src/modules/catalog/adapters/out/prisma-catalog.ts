import type { CatalogSort } from '@magenis/api-contract';
import type { CatalogReader } from '../../application/ports/catalog-reader.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { publicProduct } from '../../domain/product.js';
import { BusinessError } from '../../../shared/business-error.js';

export const categoryFields = { id: true, slug: true, name: true } as const;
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
    const [rows, total] = await Promise.all([
      this.db.product.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { category: { select: categoryFields } },
        orderBy:
          sort === 'name'
            ? [{ name: 'asc' }, { id: 'asc' }]
            : [{ price: sort === 'price-asc' ? 'asc' : 'desc' }, { name: 'asc' }, { id: 'asc' }],
      }),
      this.db.product.count({ where }),
    ]);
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
    const options = {
      include: { category: { select: categoryFields } },
      orderBy: [{ name: 'asc' as const }, { id: 'asc' as const }],
    };
    const shared = row.subcategories.length
      ? await this.db.product.findMany({
          ...options,
          where: {
            active: true,
            id: { not: row.id },
            subcategories: { some: { id: { in: row.subcategories.map(({ id }) => id) } } },
          },
          take: limit,
        })
      : [];
    const remaining = limit - shared.length;
    const sameCategory = remaining
      ? await this.db.product.findMany({
          ...options,
          where: {
            active: true,
            categoryId: row.categoryId,
            id: { notIn: [row.id, ...shared.map(({ id }) => id)] },
          },
          take: remaining,
        })
      : [];
    return { ...publicProduct(row), related: [...shared, ...sameCategory].map(publicProduct) };
  }
  categories() {
    return this.db.category.findMany({
      where: { active: true },
      select: categoryFields,
      orderBy: { name: 'asc' },
    });
  }
  categoryPreviews() {
    return this.db.category.findMany({
      where: { active: true },
      orderBy: { name: 'asc' },
      select: {
        ...categoryFields,
        products: {
          where: { active: true },
          select: { slug: true, name: true, image: true },
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          take: 3,
        },
      },
    });
  }
}
