import { describe, expect, it, vi } from 'vitest';

vi.mock('../../apps/api/src/modules/auth/adapters/out/passwords', () => ({
  passwords: { hash: async () => 'fixture-hash' },
}));

import { Prisma } from '../../apps/api/src/generated/prisma/client';
import { connectDatabase } from '../../apps/api/src/infrastructure/database/client';
import { serialTransaction } from '../../apps/api/src/infrastructure/database/transaction';
import { PrismaAdministrators } from '../../apps/api/src/modules/administrators/adapters/out/prisma-administrators';
import { PrismaPanel } from '../../apps/api/src/modules/administrators/adapters/out/prisma-panel';
import { PrismaIdentityStore } from '../../apps/api/src/modules/auth/adapters/out/prisma-identity-store';
import { TokenService } from '../../apps/api/src/modules/auth/adapters/out/token-service';
import { PrismaCatalog } from '../../apps/api/src/modules/catalog/adapters/out/prisma-catalog';
import { PrismaCatalogEditor } from '../../apps/api/src/modules/catalog/adapters/out/prisma-catalog-editor';
import { PrismaCustomers } from '../../apps/api/src/modules/customers/adapters/out/prisma-customers';
import {
  moveUnits,
  PrismaStock,
} from '../../apps/api/src/modules/inventory/adapters/out/prisma-stock';
import { PrismaApproval } from '../../apps/api/src/modules/quotations/adapters/out/prisma-approval';
import { PrismaQuotations } from '../../apps/api/src/modules/quotations/adapters/out/prisma-quotations';
import { QuotationService } from '../../apps/api/src/modules/quotations/application/quotation-service';
import { PrismaManualSales } from '../../apps/api/src/modules/sales/adapters/out/prisma-manual-sales';
import { PrismaSales } from '../../apps/api/src/modules/sales/adapters/out/prisma-sales';

const product = {
  id: 'p',
  name: 'P',
  slug: 'p',
  description: '',
  image: '/api/media/cover',
  additionalImages: [],
  price: 100,
  cost: 50,
  active: true,
  stock: 1,
  inQuotation: false,
  categoryId: 'c',
  category: { id: 'c', name: 'C', slug: 'c', active: true },
  subcategories: [],
};
function fixture() {
  function table(value = {}) {
    return {
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn().mockResolvedValue(value),
      update: vi.fn().mockResolvedValue(value),
      upsert: vi.fn().mockResolvedValue(value),
      findFirst: vi.fn().mockResolvedValue(value),
      findFirstOrThrow: vi.fn().mockResolvedValue(value),
      findUnique: vi.fn().mockResolvedValue(value),
      findUniqueOrThrow: vi.fn().mockResolvedValue(value),
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    };
  }
  const tx = {
    product: table(product),
    category: table(product.category),
    subcategory: table(),
    account: table(),
    refreshSession: table(),
    uploadedImage: table(),
    stockAdjustment: table(),
    quotation: table(),
    quoteLine: table(),
    sale: table(),
  };
  const db = { ...tx, $transaction: vi.fn((work) => work(tx)) };
  return { db, tx };
}
describe('catalog reads', () => {
  it('supports all sorts, search and category without exposing costs', async () => {
    const { db } = fixture();
    db.product.findMany.mockResolvedValue([product]);
    const catalog = new PrismaCatalog(db as never);
    for (const sort of ['name', 'price-asc', 'price-desc'] as const) {
      db.product.count.mockResolvedValueOnce(1);
      const result = await catalog.list('p', 'c', sort);
      expect(result.items[0]).not.toHaveProperty('cost');
      expect(db.product.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: {
            active: true,
            stock: { gt: 0 },
            name: { contains: 'p', mode: 'insensitive' },
            category: { slug: 'c' },
          },
        }),
      );
    }
    await catalog.list();
    await catalog.categories();
    await catalog.categoryPreviews();
    expect(db.category.findMany).toHaveBeenCalledTimes(2);
  });
  it('prioritizes shared subcategories, fills remaining suggestions and rejects missing products', async () => {
    const { db } = fixture();
    const catalog = new PrismaCatalog(db as never);
    db.product.findFirst.mockResolvedValue({ ...product, subcategories: [{ id: 's' }] });
    db.product.findMany.mockResolvedValueOnce([product]).mockResolvedValueOnce([product]);
    expect((await catalog.detail('p')).related).toHaveLength(2);
    db.product.findMany.mockResolvedValue(Array(4).fill(product));
    expect((await catalog.detail('p')).related).toHaveLength(4);
    db.product.findFirst.mockResolvedValue(product);
    db.product.findMany.mockResolvedValue([]);
    expect((await catalog.detail('p')).related).toEqual([]);
    db.product.findFirst.mockResolvedValue(null);
    await expect(catalog.detail('missing')).rejects.toThrow('NOT_FOUND');
  });
});
describe('catalog edits', () => {
  const input = {
    name: ' Product ',
    active: true,
    image: '/api/media/cover',
    description: '',
    price: 100,
    cost: 50,
    categoryId: 'c',
    subcategoryIds: [],
    inQuotation: false,
  };
  it('creates and updates categories and protects active classifications', async () => {
    const { db } = fixture();
    const editor = new PrismaCatalogEditor(db as never);
    await editor.category({ name: 'C', active: true });
    expect(db.category.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ name: 'C' }) }),
    );
    await editor.category({ name: 'C', active: true, id: 'c' });
    await editor.category({ name: 'C', active: false, id: 'c' });
    db.product.count.mockResolvedValue(1);
    await expect(editor.category({ name: 'C', active: false, id: 'c' })).rejects.toThrow(
      'CLASSIFICATION_IN_USE',
    );
    await expect(editor.category({ name: ' ', active: true })).rejects.toThrow('INVALID_INPUT');
  });
  it('preserves subcategory associations and prevents incompatible changes', async () => {
    const { db } = fixture();
    const editor = new PrismaCatalogEditor(db as never);
    await editor.subcategory({ name: 'Infantil', categoryIds: [], active: true });
    await editor.subcategory({ id: 's', name: 'Infantil', categoryIds: [], active: true });
    db.product.findMany.mockResolvedValue([{ categoryId: 'c' }]);
    await expect(
      editor.subcategory({ id: 's', name: 'I', categoryIds: [], active: false }),
    ).rejects.toThrow('CLASSIFICATION_IN_USE');
    db.category.count.mockResolvedValue(1);
    await expect(
      editor.subcategory({ id: 's', name: 'I', categoryIds: ['other'], active: true }),
    ).rejects.toThrow('CLASSIFICATION_IN_USE');
    await editor.subcategory({ id: 's', name: 'I', categoryIds: ['c'], active: true });
    await expect(editor.subcategory({ name: 'I', categoryIds: [], active: true })).rejects.toThrow(
      'INVALID_CLASSIFICATION',
    );
  });
  it('requires uploaded unique images and valid classifications when publishing', async () => {
    const { db } = fixture();
    const editor = new PrismaCatalogEditor(db as never);
    db.uploadedImage.count.mockResolvedValue(1);
    await editor.product(input);
    expect(db.product.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ name: 'Product', stock: 1, cost: 50 }),
      }),
    );
    await editor.product({ ...input, name: '你好', initialStock: 2, active: false });
    expect(db.product.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ slug: expect.stringMatching(/^item-/), stock: 2 }),
      }),
    );
    await editor.product({ ...input, id: 'p' });
    await editor.product({ ...input, id: 'p', additionalImages: [] });
    await editor.product({ ...input, id: 'p', additionalImages: ['/api/media/new'] });
    await expect(editor.product({ ...input, additionalImages: [input.image] })).rejects.toThrow(
      'INVALID_IMAGE',
    );
    await expect(editor.product({ ...input, image: '/bad' })).rejects.toThrow('INVALID_IMAGE');
    await expect(editor.product({ ...input, image: '/api/media/' })).rejects.toThrow(
      'INVALID_IMAGE',
    );
    db.uploadedImage.count.mockResolvedValue(0);
    await expect(editor.product(input)).rejects.toThrow('INVALID_IMAGE');
    db.category.findFirst.mockResolvedValue(null);
    await expect(editor.product(input)).rejects.toThrow('INVALID_CLASSIFICATION');
    db.category.findFirst.mockResolvedValue(product.category);
    await expect(editor.product({ ...input, subcategoryIds: ['s'] })).rejects.toThrow(
      'INVALID_CLASSIFICATION',
    );
    db.product.findUniqueOrThrow.mockResolvedValue({ ...product, stock: 0, active: false });
    await editor.product({ ...input, id: 'p', active: false });
    await editor.product({ ...input, id: 'p' });
    expect(db.product.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ inQuotation: false }) }),
    );
  });
});
describe('accounts and tokens', () => {
  it('creates customer identities, normalizes lookups and validates renames', async () => {
    const { db } = fixture();
    const identity = new PrismaIdentityStore(db as never);
    await identity.create('Ana', '+59169680252', 'hash');
    await identity.find('email', 'ADMIN');
    await identity.find('phone', 'CUSTOMER');
    expect(db.account.findFirst).toHaveBeenLastCalledWith({
      where: { role: 'CUSTOMER', phone: 'phone' },
    });
    const customer = new PrismaCustomers(db as never);
    await customer.rename('id', ' Ana ');
    expect(db.account.updateMany).toHaveBeenLastCalledWith({
      where: { id: 'id', role: 'CUSTOMER' },
      data: { name: 'Ana' },
    });
    await expect(customer.rename('id', '')).rejects.toThrow('INVALID_INPUT');
    db.account.updateMany.mockResolvedValue({ count: 0 });
    await expect(customer.rename('id', 'A')).rejects.toThrow('NOT_FOUND');
  });
  it('protects the last admin and revokes sessions after password or access changes', async () => {
    const { db } = fixture();
    const admins = new PrismaAdministrators(db as never);
    const command = { name: 'Admin', email: 'A@Example.com', enabled: true };
    await expect(admins.save({ ...command, name: ' ' })).rejects.toThrow('INVALID_INPUT');
    await expect(admins.save(command)).rejects.toThrow('INVALID_INPUT');
    await admins.save({ ...command, password: 'long-password' });
    db.account.findFirstOrThrow.mockResolvedValue({ id: 'a', enabled: true });
    await expect(admins.save({ ...command, id: 'a', enabled: false })).rejects.toThrow(
      'LAST_ADMIN',
    );
    db.account.count.mockResolvedValue(2);
    await admins.save({ ...command, id: 'a', enabled: false });
    await admins.save({ ...command, id: 'a', password: 'long-password' });
    await admins.save({ ...command, id: 'a' });
    db.account.findFirstOrThrow.mockResolvedValue({ id: 'a', enabled: false });
    await admins.save({ ...command, id: 'a', enabled: false });
    expect(db.refreshSession.deleteMany).toHaveBeenCalledTimes(3);
  });
  it('issues signed tokens, rotates once and rejects expired, disabled or consumed sessions', async () => {
    const { db } = fixture();
    expect(() => new TokenService(db as never, 'short')).toThrow('JWT_SECRET');
    const service = new TokenService(db as never, '01234567890123456789012345678901');
    const user = { id: 'a', name: 'Ana', role: 'CUSTOMER' as const };
    const issued = await service.issue(user);
    expect(issued.accessToken.split('.')).toHaveLength(3);
    const previous = {
      expiresAt: new Date(Date.now() + 60000),
      account: { ...user, enabled: true },
    };
    db.refreshSession.findUnique.mockResolvedValue(previous);
    const rotated = await service.rotate(issued.refreshToken);
    expect(rotated.user).toEqual(user);
    expect(rotated.refreshToken).not.toBe(issued.refreshToken);
    await service.revoke(rotated.refreshToken);
    for (const session of [
      null,
      { ...previous, expiresAt: new Date(0) },
      { ...previous, account: { ...user, enabled: false } },
    ]) {
      db.refreshSession.findUnique.mockResolvedValue(session);
      await expect(service.rotate('old')).rejects.toThrow('UNAUTHORIZED');
    }
    db.refreshSession.findUnique.mockResolvedValue(previous);
    db.refreshSession.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.rotate('used')).rejects.toThrow('UNAUTHORIZED');
  });
});
describe('serializable transactions', () => {
  it('rechaza una conexión sin URL antes de abrir el cliente', () => {
    expect(() => connectDatabase('')).toThrow('DATABASE_URL is required');
  });
  it('recupera la venta concurrente solo cuando coincide con la solicitud original', async () => {
    const { db } = fixture();
    const sales = new PrismaManualSales(db as never);
    const conflict = new Prisma.PrismaClientKnownRequestError('Duplicate', {
      code: 'P2002',
      clientVersion: 'test',
    });
    db.$transaction.mockRejectedValue(conflict);
    const request = {
      customerId: 'c',
      requestId: 'r',
      items: [{ productId: 'p', unitPrice: 200, quantity: 2 }],
    };
    const amounts = { discountKind: null, discountValue: null, discountAmount: 0 };
    db.sale.findUnique.mockResolvedValue({
      id: 'existing',
      ...amounts,
      stockSources: [],
      quotation: {
        customerId: 'c',
        lines: [{ productId: 'p', price: 200, quantity: 2, ...amounts }],
      },
    });
    await expect(sales.create(request)).resolves.toEqual({
      id: 'existing',
      subtotal: 400,
      total: 400,
      discountAmount: 0,
    });
    expect(db.sale.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { manualRequestId: 'r' } }),
    );
    await expect(sales.create({ ...request, customerId: 'other' })).rejects.toThrow(
      'SALE_REQUEST_CONFLICT',
    );
    db.sale.findUnique.mockResolvedValue(null);
    await expect(sales.create(request)).rejects.toBe(conflict);
    const offline = new Error('offline');
    db.$transaction.mockRejectedValue(offline);
    await expect(sales.create(request)).rejects.toBe(offline);
    expect(db.sale.findUnique).toHaveBeenCalledTimes(3);
  });
  const writeConflict = new Error('TransactionWriteConflict', {
    cause: { kind: 'TransactionWriteConflict' },
  });
  writeConflict.name = 'DriverAdapterError';

  it.each([
    writeConflict,
    new Prisma.PrismaClientKnownRequestError('Conflict', { code: 'P2034', clientVersion: 'test' }),
  ])('retries transaction conflicts reported by Prisma or its driver', async (error) => {
    const transaction = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce('result');
    await expect(serialTransaction({ $transaction: transaction } as never, vi.fn())).resolves.toBe(
      'result',
    );
    expect(transaction).toHaveBeenCalledTimes(2);
  });

  it.each([
    [writeConflict, 4],
    [new Error('Network error'), 1],
    [Object.assign(new Error('Other driver error'), { name: 'DriverAdapterError' }), 1],
    [
      new Prisma.PrismaClientKnownRequestError('Duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
      1,
    ],
    [null, 1],
  ])('preserves unrelated failures and bounds retry attempts', async (error, attempts) => {
    const transaction = vi.fn().mockRejectedValue(error);
    await expect(serialTransaction({ $transaction: transaction } as never, vi.fn())).rejects.toBe(
      error,
    );
    expect(transaction).toHaveBeenCalledTimes(attempts);
  });
});
describe('inventory', () => {
  it.each([
    [-2, 'INSUFFICIENT_STOCK'],
    [2_147_483_647, 'INVALID_INPUT'],
  ] as const)(
    'impide ajustar las existencias fuera de rango con un cambio de %i',
    async (quantity, message) => {
      const { tx } = fixture();
      await expect(moveUnits(tx as never, product.id, quantity)).rejects.toThrow(message);
      expect(tx.product.update).not.toHaveBeenCalled();
    },
  );
  it('requires a reason, rejects negative stock, and repeats adjustments idempotently', async () => {
    const { db, tx } = fixture();
    const stock = new PrismaStock(db as never);
    expect(() => stock.adjust('p', { requestId: 'r', quantity: 0, reason: 'R' })).toThrow(
      'INVALID_INPUT',
    );
    expect(() => stock.adjust('p', { requestId: 'r', quantity: 1, reason: ' ' })).toThrow(
      'INVALID_INPUT',
    );
    tx.stockAdjustment.findUnique.mockResolvedValue(null);
    tx.product.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      stock.adjust('p', { requestId: 'r', quantity: -2, reason: 'sale' }),
    ).rejects.toThrow('INSUFFICIENT_STOCK');
    await stock.adjust('p', { requestId: 'r', quantity: 2, reason: ' New stock ' });
    expect(tx.stockAdjustment.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ reason: 'New stock' }) }),
    );
    tx.stockAdjustment.findUnique.mockResolvedValue({ id: 'r' });
    await stock.adjust('p', { requestId: 'r', quantity: 2, reason: 'repeat' });
    expect(tx.stockAdjustment.create).toHaveBeenCalledTimes(1);
  });
  it('reactivates only replenished products with applicable active classifications', async () => {
    const { tx } = fixture();
    const cases = [
      { ...product, stock: 0 },
      { ...product, stock: 0, category: { active: false } },
      { ...product, stock: 0, active: false },
      { ...product, stock: 0, subcategories: [{ active: true, categories: [] }] },
      { ...product, stock: 0, subcategories: [{ active: true, categories: [{ id: 'c' }] }] },
      { ...product, stock: 0, subcategories: [{ active: false, categories: [] }] },
      { ...product, stock: 0, subcategories: [{ active: true, categories: [{ id: 'other' }] }] },
    ];
    for (const record of cases) {
      tx.product.findUniqueOrThrow.mockResolvedValue(record);
      await moveUnits(tx as never, 'p', 1);
      const updated = tx.product.update.mock.lastCall![0].data;
      expect(updated.inQuotation).toBe(false);
      expect(updated.active).toBe(
        record.active &&
          record.category.active &&
          record.subcategories.every(
            (s) => s.active && (!s.categories.length || s.categories.some((c) => c.id === 'c')),
          ),
      );
    }
  });
});
describe('commercial history and panels', () => {
  const quote = {
    id: 'q',
    createdAt: new Date('2026-11-27T10:00:00Z'),
    status: 'PENDING',
    customer: { name: 'Ana' },
    lines: [{ productId: 'p', name: 'P', quantity: 1, price: 100 }],
    sale: null,
  };
  it('adds only public previews to historical names and prices in customer orders', async () => {
    const { db } = fixture();
    const store = new PrismaQuotations(db as never);
    const current = { ...product, name: 'New name', price: 900 };
    const lines = [
      { ...quote.lines[0], product: current },
      { ...quote.lines[0], name: 'Archived', product: { ...current, active: false } },
    ];
    db.quotation.findMany.mockResolvedValue([{ ...quote, lines }]);
    const [order] = await store.list('a');
    expect(order?.createdAt).toBe('2026-11-27T10:00:00.000Z');
    expect(order?.lines).toEqual([
      { name: 'P', quantity: 1, price: 100, image: product.image, slug: product.slug },
      { name: 'Archived', quantity: 1, price: 100 },
    ]);
  });
  it('retains agreed prices and reuses a submitted quotation', async () => {
    const { db } = fixture();
    const store = new PrismaQuotations(db as never);
    db.product.findMany.mockResolvedValue([product]);
    db.quotation.findMany.mockResolvedValue([quote, { ...quote, sale: { cancelled: true } }]);
    expect((await store.review([{ productId: 'p', quantity: 1, expectedPrice: 100 }])).total).toBe(
      100,
    );
    expect((await store.list('a')).map((q) => q.status)).toEqual(['PENDING', 'CANCELLED']);
    db.quotation.findUnique.mockResolvedValue(quote);
    expect((await store.submit('a', [], 'r')).total).toBe(100);
    db.quotation.findUnique.mockResolvedValue(null);
    await expect(store.submit('a', [], 'new')).rejects.toThrow('CART_CHANGED');
    db.quotation.create.mockResolvedValue(quote);
    expect(
      (await store.submit('a', [{ productId: 'p', quantity: 1, expectedPrice: 100 }], 'new')).total,
    ).toBe(100);
    await store.reject('q');
    db.quotation.updateMany.mockResolvedValue({ count: 0 });
    await expect(store.reject('q')).rejects.toThrow('QUOTATION_CLOSED');
    const approved = new PrismaApproval(db as never);
    db.product.findUniqueOrThrow.mockResolvedValue({ ...product, stock: 0, lotLines: [] });
    await approved.transaction(async (tx) => {
      expect(await tx.claimPending('q')).toBe(false);
      expect(await tx.previouslyApproved('q')).toBe(true);
      await tx.lines('q');
      expect(await tx.takeAvailableUnits('p', 1)).toBe(true);
      await tx.createSale('q');
    });
    const service = new QuotationService(store);
    await service.review([]);
    await service.history('a');
    await service.pendingAndHistory();
    await expect(service.reject('q')).rejects.toThrow('QUOTATION_CLOSED');
    await expect(service.submit('a', [], 'r')).rejects.toThrow('CART_CHANGED');
    db.sale.findUniqueOrThrow.mockResolvedValue({
      quotation: { lines: quote.lines },
      cancelled: false,
      stockSources: [],
    });
    const sales = new PrismaSales(db as never);
    await sales.cancel('sale');
    expect(db.product.update).toHaveBeenCalled();
    db.sale.findUniqueOrThrow.mockResolvedValue({ cancelled: true });
    await sales.cancel('sale');
    expect(db.sale.update).toHaveBeenCalledTimes(1);
  });
  it('exposes private catalog fields only in the administrative panel', async () => {
    const { db } = fixture();
    const panel = new PrismaPanel(db as never);
    db.product.findMany.mockResolvedValue([{ ...product, subcategories: [{ id: 's' }] }]);
    expect((await panel.products())[0]?.cost).toBe(50);
    db.category.findMany.mockResolvedValue([
      { active: true, subcategories: [{ name: 'S' }] },
      { active: false, subcategories: [] },
    ]);
    expect((await panel.categories()).map((r) => r.state)).toEqual(['ACTIVE', 'INACTIVE']);
    db.subcategory.findMany.mockResolvedValue([
      { active: true, categories: [{ id: 'c', name: 'C' }] },
      { active: false, categories: [] },
    ]);
    expect((await panel.subcategories())[0]?.linkedIds).toEqual(['c']);
    db.account.findMany.mockResolvedValue([
      { enabled: true, phone: 'phone' },
      { enabled: false, email: 'email' },
      { enabled: false },
    ]);
    expect((await panel.accounts('ADMIN')).map((r) => r.detail)).toEqual(['phone', 'email', '']);
    const createdAt = new Date('2026-11-27T10:00:00Z');
    db.sale.findMany.mockResolvedValue([
      { id: 's', createdAt, quotation: quote, cancelled: true },
      { id: 's2', createdAt, quotation: quote, cancelled: false },
    ]);
    expect((await panel.sales()).map((r) => [r.state, r.amount])).toEqual([
      ['CANCELLED', 100],
      ['APPROVED', 100],
    ]);
  });
});
