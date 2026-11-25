import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { connectDatabase } from '../apps/api/dist/infrastructure/database/client.js';
import { ApproveQuotation } from '../apps/api/dist/modules/quotations/application/use-cases/approve-quotation.js';
import { PrismaApproval } from '../apps/api/dist/modules/quotations/adapters/out/prisma-approval.js';
import { PrismaQuotations } from '../apps/api/dist/modules/quotations/adapters/out/prisma-quotations.js';
import { PrismaSales } from '../apps/api/dist/modules/sales/adapters/out/prisma-sales.js';

test('concurrent approvals sell the last unit once, roll back all losing lines and preserve the customer history', async () => {
  if (!process.env.TEST_DATABASE_URL || process.env.TEST_DATABASE_URL === process.env.DATABASE_URL)
    throw Error('Set TEST_DATABASE_URL to a separate migrated test database.');
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const db = connectDatabase(),
    key = randomUUID();
  const category = await db.category.create({ data: { name: key, slug: key } });
  const customer = await db.account.create({
    data: { name: key, role: 'CUSTOMER', passwordHash: 'test-fixture' },
  });
  try {
    const data = {
      name: key,
      image: '/samples/coat.jpg',
      categoryId: category.id,
      price: 2000,
      cost: 1000,
    };
    const first = await db.product.create({ data: { ...data, slug: key + '-first', stock: 4 } });
    const last = await db.product.create({ data: { ...data, slug: key + '-last', stock: 1 } });
    const items = [first, last].map((p) => ({
      productId: p.id,
      expectedPrice: p.price,
      quantity: 1,
    }));
    const store = new PrismaQuotations(db),
      service = new ApproveQuotation(new PrismaApproval(db));
    const quotes = await Promise.all(
      [randomUUID(), randomUUID()].map((id) => store.submit(customer.id, items, id)),
    );
    const results = await Promise.allSettled(quotes.map((q) => service.execute(q.id)));
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(results.find((r) => r.status === 'rejected').reason.code, 'INSUFFICIENT_STOCK');
    const history = await store.list(customer.id);
    const approved = history.find((q) => q.status === 'APPROVED');
    assert.equal(history.find((q) => q.status === 'PENDING').total, 4000);
    assert.equal((await db.product.findUniqueOrThrow({ where: { id: first.id } })).stock, 3);
    assert.equal((await db.product.findUniqueOrThrow({ where: { id: last.id } })).stock, 0);
    await service.execute(approved.id);
    const sales = await db.sale.findMany({ where: { quotationId: approved.id } });
    assert.equal(sales.length, 1);
    const salesStore = new PrismaSales(db);
    await salesStore.cancel(sales[0].id);
    await salesStore.cancel(sales[0].id);
    assert.equal((await db.product.findUniqueOrThrow({ where: { id: last.id } })).stock, 1);
    assert.equal(
      (await store.list(customer.id)).find((q) => q.id === approved.id).status,
      'CANCELLED',
    );
  } finally {
    await db.sale.deleteMany({ where: { quotation: { customerId: customer.id } } });
    await db.quoteLine.deleteMany({ where: { quotation: { customerId: customer.id } } });
    await db.quotation.deleteMany({ where: { customerId: customer.id } });
    await db.account.delete({ where: { id: customer.id } });
    await db.product.deleteMany({ where: { categoryId: category.id } });
    await db.category.delete({ where: { id: category.id } });
    await db.$disconnect();
  }
});
