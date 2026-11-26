import type { PanelReader } from '../../application/ports/panel-reader.js';
import type { AdminRow } from '@magenis/api-contract';
import type { Database } from '../../../../infrastructure/database/client.js';
import { publicProduct } from '../../../catalog/domain/product.js';
import { categoryFields } from '../../../catalog/adapters/out/prisma-catalog.js';

export class PrismaPanel implements PanelReader {
  constructor(private readonly db: Database) {}
  async products(): Promise<AdminRow[]> {
    const products = await this.db.product.findMany({
      include: { category: { select: categoryFields }, subcategories: { select: { id: true } } },
      orderBy: { name: 'asc' },
    });
    return products.map((row) => ({
      id: row.id,
      name: row.name,
      detail: row.category.name,
      amount: row.price,
      cost: row.cost,
      image: row.image,
      additionalImages: row.additionalImages,
      active: row.active,
      inQuotation: row.inQuotation,
      categoryId: row.categoryId,
      linkedIds: row.subcategories.map((s) => s.id),
      description: row.description,
      stock: row.stock,
      state: publicProduct(row).state,
    }));
  }
  async categories(): Promise<AdminRow[]> {
    const rows = await this.db.category.findMany({
      include: { subcategories: true },
      orderBy: { name: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      active: row.active,
      detail: row.subcategories.map((sub) => sub.name).join(', '),
      state: row.active ? 'ACTIVE' : 'INACTIVE',
    }));
  }
  async subcategories(): Promise<AdminRow[]> {
    const rows = await this.db.subcategory.findMany({
      include: { categories: true },
      orderBy: { name: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      active: row.active,
      linkedIds: row.categories.map((c) => c.id),
      detail: row.categories.map((c) => c.name).join(', '),
      state: row.active ? 'ACTIVE' : 'INACTIVE',
    }));
  }
  async accounts(role: 'CUSTOMER' | 'ADMIN'): Promise<AdminRow[]> {
    const rows = await this.db.account.findMany({
      where: { role },
      select: { id: true, name: true, email: true, phone: true, enabled: true },
      orderBy: { name: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      active: row.enabled,
      detail: row.phone ?? row.email ?? '',
      state: row.enabled ? 'ACTIVE' : 'INACTIVE',
    }));
  }
  async sales(): Promise<AdminRow[]> {
    const rows = await this.db.sale.findMany({
      include: { quotation: { include: { customer: { select: { name: true } }, lines: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(({ id, quotation, cancelled }) => ({
      id,
      state: cancelled ? 'CANCELLED' : 'APPROVED',
      name: quotation.customer.name,
      detail: quotation.lines.map((l) => l.quantity + ' × ' + l.name).join(', '),
      amount: quotation.lines.reduce((sum, l) => sum + l.quantity * l.price, 0),
    }));
  }
}
