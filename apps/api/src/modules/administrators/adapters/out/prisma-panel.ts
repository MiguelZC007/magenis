import type { AdminRow } from '@magenis/api-contract';
import type { Prisma } from '../../../../generated/prisma/client.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { categoryFields } from '../../../catalog/adapters/out/prisma-catalog.js';
import { publicProduct } from '../../../catalog/domain/product.js';
import { manualSaleDetails } from '../../../sales/adapters/out/manual-sale-details.js';
import {
  adminPage,
  type CommerceListQuery,
  commerceDates,
  nameSearch,
  pageOffset,
} from '../../../shared/admin-pagination.js';
import type { CatalogListQuery, PanelReader } from '../../application/ports/panel-reader.js';

const productInclude = {
  discount: true,
  category: { select: categoryFields },
  subcategories: { select: { id: true } },
} as const;
const categoryInclude = { subcategories: { select: { name: true } } } as const;
const subcategoryInclude = { categories: { select: { id: true, name: true } } } as const;
const accountSelect = { id: true, name: true, email: true, phone: true, enabled: true } as const;
const saleInclude = {
  quotation: { include: { customer: { select: { name: true } }, lines: true } },
} as const;

function productRow(row: Prisma.ProductGetPayload<{ include: typeof productInclude }>): AdminRow {
  const product = publicProduct(row);
  return {
    id: row.id,
    name: row.name,
    detail: row.category.name,
    amount: row.price,
    ...(product.discount && { offerPrice: product.price }),
    cost: row.cost,
    image: row.image,
    additionalImages: row.additionalImages,
    active: row.active,
    inQuotation: row.inQuotation,
    categoryId: row.categoryId,
    linkedIds: row.subcategories.map((sub) => sub.id),
    description: row.description,
    stock: row.stock,
    state: product.state,
  };
}
function categoryRow(
  row: Prisma.CategoryGetPayload<{ include: typeof categoryInclude }>,
): AdminRow {
  return {
    id: row.id,
    name: row.name,
    active: row.active,
    detail: row.subcategories.map((sub) => sub.name).join(', '),
    state: row.active ? 'ACTIVE' : 'INACTIVE',
  };
}
function subcategoryRow(
  row: Prisma.SubcategoryGetPayload<{ include: typeof subcategoryInclude }>,
): AdminRow {
  return {
    id: row.id,
    name: row.name,
    active: row.active,
    linkedIds: row.categories.map((c) => c.id),
    detail: row.categories.map((c) => c.name).join(', '),
    state: row.active ? 'ACTIVE' : 'INACTIVE',
  };
}
function accountRow(row: Prisma.AccountGetPayload<{ select: typeof accountSelect }>): AdminRow {
  return {
    id: row.id,
    name: row.name,
    active: row.enabled,
    detail: row.phone ?? row.email ?? '',
    state: row.enabled ? 'ACTIVE' : 'INACTIVE',
  };
}
function saleRow({
  id,
  quotation,
  cancelled,
  createdAt,
  discountAmount,
}: Prisma.SaleGetPayload<{ include: typeof saleInclude }>): AdminRow {
  const manualSale =
    quotation.source === 'MANUAL_SALE'
      ? manualSaleDetails(quotation.lines, discountAmount)
      : undefined;
  return {
    id,
    createdAt: createdAt.toISOString(),
    state: cancelled ? 'CANCELLED' : 'APPROVED',
    name: quotation.customer.name,
    detail: quotation.lines.map((line) => line.quantity + ' × ' + line.name).join(', '),
    amount:
      manualSale?.total ??
      quotation.lines.reduce((sum, line) => sum + line.quantity * line.price, 0),
    ...(manualSale
      ? { manualSale }
      : {
          lines: quotation.lines.map(({ productId, name, quantity, price, originalPrice }) => ({
            productId,
            name,
            quantity,
            price,
            ...(originalPrice != null && { originalPrice }),
          })),
        }),
  };
}

const alphabetical = [{ name: 'asc' }, { id: 'asc' }] as const;
const recent = [{ createdAt: 'desc' }, { id: 'desc' }] as const;

function published(state: CatalogListQuery['state']) {
  return state === undefined ? undefined : state === 'active';
}

function productCriteria(query: CatalogListQuery): Prisma.ProductWhereInput {
  const stock = { yes: { gt: 0 }, no: 0 };
  const availability = {
    sold: { stock: 0 },
    available: { stock: { gt: 0 }, inQuotation: false },
    quotation: { stock: { gt: 0 }, inQuotation: true },
  };
  return {
    name: nameSearch(query.q),
    active: published(query.state),
    categoryId: query.category,
    subcategories: query.subcategory ? { some: { id: query.subcategory } } : undefined,
    AND: [
      query.stock ? { stock: stock[query.stock] } : {},
      query.availability ? availability[query.availability] : {},
    ],
  };
}

export class PrismaPanel implements PanelReader {
  constructor(private readonly db: Database) {}
  async product(productId: string) {
    const [row, discounts] = await this.db.$transaction(
      [
        this.db.product.findUniqueOrThrow({ where: { id: productId }, include: productInclude }),
        this.db.discount.findMany({ orderBy: [...alphabetical] }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      ...productRow(row),
      discountId: row.discountId,
      discounts: discounts.map(({ startsAt, endsAt, ...discount }) => ({
        ...discount,
        startsAt: startsAt?.toISOString() ?? null,
        endsAt: endsAt?.toISOString() ?? null,
      })),
    };
  }

  async products() {
    return (
      await this.db.product.findMany({ include: productInclude, orderBy: [...alphabetical] })
    ).map(productRow);
  }

  async productPage(query: CatalogListQuery) {
    const where = productCriteria(query);
    const [total, rows] = await this.db.$transaction(
      [
        this.db.product.count({ where }),
        this.db.product.findMany({
          where,
          include: productInclude,
          orderBy: [...alphabetical],
          skip: pageOffset(query),
          take: query.pageSize,
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return adminPage(query, total, rows.map(productRow));
  }

  async categoryPage(query: CatalogListQuery) {
    const relations = { yes: { some: {} }, no: { none: {} } };
    const where: Prisma.CategoryWhereInput = {
      name: nameSearch(query.q),
      active: published(query.state),
      subcategories: query.hasSubcategories ? relations[query.hasSubcategories] : undefined,
    };
    const [total, rows] = await this.db.$transaction(
      [
        this.db.category.count({ where }),
        this.db.category.findMany({
          where,
          include: categoryInclude,
          orderBy: [...alphabetical],
          skip: pageOffset(query),
          take: query.pageSize,
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return adminPage(query, total, rows.map(categoryRow));
  }

  async categories() {
    return (
      await this.db.category.findMany({ include: categoryInclude, orderBy: [...alphabetical] })
    ).map(categoryRow);
  }

  async subcategories() {
    return (
      await this.db.subcategory.findMany({
        include: subcategoryInclude,
        orderBy: [...alphabetical],
      })
    ).map(subcategoryRow);
  }

  async subcategoryPage(query: CatalogListQuery) {
    const general = { yes: { none: {} }, no: { some: {} } };
    const where: Prisma.SubcategoryWhereInput = {
      name: nameSearch(query.q),
      active: published(query.state),
      categories: query.category ? { some: { id: query.category } } : undefined,
      AND: query.general ? { categories: general[query.general] } : undefined,
    };
    const [total, rows] = await this.db.$transaction(
      [
        this.db.subcategory.count({ where }),
        this.db.subcategory.findMany({
          where,
          include: subcategoryInclude,
          orderBy: [...alphabetical],
          skip: pageOffset(query),
          take: query.pageSize,
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return adminPage(query, total, rows.map(subcategoryRow));
  }

  async accounts(role: 'CUSTOMER' | 'ADMIN') {
    return (
      await this.db.account.findMany({
        where: { role },
        select: accountSelect,
        orderBy: [...alphabetical],
      })
    ).map(accountRow);
  }

  async accountPage(role: 'CUSTOMER' | 'ADMIN', query: CatalogListQuery) {
    const term = nameSearch(query.q);
    const phone = query.q?.replace(/[\s().-]/g, '');
    const where: Prisma.AccountWhereInput = {
      role,
      enabled: published(query.state),
      OR: term
        ? [
            { name: term },
            role === 'ADMIN' ? { email: term } : { phone: nameSearch(phone) ?? term },
          ]
        : undefined,
    };
    const [total, rows] = await this.db.$transaction(
      [
        this.db.account.count({ where }),
        this.db.account.findMany({
          where,
          select: accountSelect,
          orderBy: [...alphabetical],
          skip: pageOffset(query),
          take: query.pageSize,
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return adminPage(query, total, rows.map(accountRow));
  }

  async options() {
    const select = { id: true, name: true, active: true };
    const [categories, subcategories] = await this.db.$transaction([
      this.db.category.findMany({ select, orderBy: [...alphabetical] }),
      this.db.subcategory.findMany({
        select: { ...select, categories: { select: { id: true } } },
        orderBy: [...alphabetical],
      }),
    ]);
    return {
      categories,
      subcategories: subcategories.map(({ categories: links, ...item }) => ({
        ...item,
        categoryIds: links.map(({ id }) => id),
      })),
    };
  }

  async sales() {
    return (await this.db.sale.findMany({ include: saleInclude, orderBy: [...recent] })).map(
      saleRow,
    );
  }

  async salePage(query: CommerceListQuery) {
    const name = nameSearch(query.q);
    const where: Prisma.SaleWhereInput = {
      createdAt: commerceDates(query),
      cancelled: query.status ? query.status === 'CANCELLED' : undefined,
      quotation: name ? { customer: { name } } : undefined,
    };
    const [total, rows] = await this.db.$transaction(
      [
        this.db.sale.count({ where }),
        this.db.sale.findMany({
          where,
          include: saleInclude,
          orderBy: [...recent],
          skip: pageOffset(query),
          take: query.pageSize,
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return adminPage(query, total, rows.map(saleRow));
  }
}
