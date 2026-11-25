import type { CatalogSort } from '@magenis/api-contract';
import type { CatalogReader } from '../../application/ports/catalog-reader.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { publicProduct } from '../../domain/product.js';
import { BusinessError } from '../../../shared/business-error.js';

export const categoryFields = { id: true, slug: true, name: true } as const;
export class PrismaCatalog implements CatalogReader {
  constructor(private db: Database) {}
  async list(search?: string, category?: string, sort: CatalogSort = 'name') {
    const rows = await this.db.product.findMany({
      where: {
        active: true,
        ...(search ? { name: { contains: search, mode: 'insensitive' as const } } : {}),
        ...(category ? { category: { slug: category } } : {}),
      },
      include: { category: { select: categoryFields } },
      orderBy:
        sort === 'name'
          ? [{ name: 'asc' }, { id: 'asc' }]
          : [{ price: sort === 'price-asc' ? 'asc' : 'desc' }, { name: 'asc' }, { id: 'asc' }],
    });
    return rows.map(publicProduct);
  }
  async detail(slug: string) {
    const row = await this.db.product.findFirst({
      where: { slug, active: true },
      include: { category: { select: categoryFields } },
    });
    if (!row) throw new BusinessError('NOT_FOUND', 404);
    return publicProduct(row);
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
