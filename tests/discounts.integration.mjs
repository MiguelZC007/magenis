import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { connectDatabase } from '../apps/api/dist/infrastructure/database/client.js';
import { PrismaCatalog } from '../apps/api/dist/modules/catalog/adapters/out/prisma-catalog.js';
import { PrismaDiscounts } from '../apps/api/dist/modules/catalog/adapters/out/prisma-discounts.js';
import { PrismaQuotations } from '../apps/api/dist/modules/quotations/adapters/out/prisma-quotations.js';
import { PrismaManualSales } from '../apps/api/dist/modules/sales/adapters/out/prisma-manual-sales.js';

test('Las promociones son exclusivas, incluso al competir, y el precio vigente se aplica antes de paginar', async () => {
  const { TEST_DATABASE_URL, DATABASE_URL } = process.env;
  assert.ok(TEST_DATABASE_URL && TEST_DATABASE_URL !== DATABASE_URL);
  const db = connectDatabase(TEST_DATABASE_URL);
  const discounts = new PrismaDiscounts(db);
  const catalog = new PrismaCatalog(db);
  const cart = new PrismaQuotations(db);
  const sales = new PrismaManualSales(db);
  const key = randomUUID();
  const category = await db.category.create({ data: { name: key, slug: key } });
  const customer = await db.account.create({
    data: { name: key, role: 'CUSTOMER', passwordHash: 'fixture' },
  });
  try {
    const product = (price, slug) =>
      db.product.create({
        data: {
          name: key + slug,
          slug: key + slug,
          categoryId: category.id,
          price,
          stock: 4,
          cost: 500,
          image: '/samples/coat.jpg',
        },
      });
    const first = await product(10000, 'a');
    const second = await product(9000, 'b');
    const input = {
      name: key,
      kind: 'FIXED',
      value: 2000,
      active: true,
      startsAt: null,
      endsAt: null,
    };
    const a = await discounts.save(input);
    const b = await discounts.save({ ...input, name: key + 'b' });
    const results = await Promise.allSettled(
      [a, b].map(({ id }) => discounts.assign({ id, revision: 1, productIds: [first.id] })),
    );
    const winner = results.find((result) => result.status === 'fulfilled').value;
    const other = winner.id === a.id ? b : a;
    assert.equal(
      results.find((result) => result.status === 'rejected').reason.code,
      'DISCOUNT_OCCUPIED',
    );
    const page = await catalog.list(key, undefined, 'price-asc', 1, 1);
    assert.equal(page.items[0].id, first.id);
    assert.equal(page.items[0].price, 8000);
    assert.equal(page.items[0].originalPrice, 10000);
    assert.equal((await catalog.list(key, undefined, 'price-desc', 1, 1)).items[0].id, second.id);
    assert.equal((await catalog.list(key, key, 'name', 1, 20, true)).total, 1);
    const item = { productId: first.id, quantity: 2, expectedPrice: 8000 };
    const quote = await cart.submit(customer.id, [item], randomUUID());
    assert.equal(quote.total, 16000);
    const request = {
      customerId: customer.id,
      requestId: randomUUID(),
      items: [{ productId: first.id, quantity: 1, unitPrice: 8000, originalPrice: 10000 }],
    };
    await assert.rejects(sales.create({ ...request, discount: { kind: 'FIXED', value: 100 } }), {
      code: 'OFFER_CHANGED',
    });
    assert.equal((await sales.create(request)).total, 8000);
    await assert.rejects(discounts.save({ ...input, ...winner, revision: 2, value: 10000 }), {
      code: 'INVALID_OFFER_PRICE',
    });
    await discounts.save({ ...input, ...winner, revision: 2, active: false });
    await assert.rejects(discounts.assign({ ...winner, revision: 2, productIds: [] }), {
      code: 'DISCOUNT_CHANGED',
    });
    await assert.rejects(
      discounts.assign({ ...other, revision: 1, productIds: [second.id, first.id] }),
      { code: 'DISCOUNT_OCCUPIED' },
    );
    assert.equal((await catalog.detail(second.slug)).price, 9000);
    assert.equal((await cart.review([item])).lines[0].issue, 'PRICE_CHANGED');
    await assert.rejects(cart.submit(customer.id, [item], randomUUID()), { code: 'CART_CHANGED' });
    await assert.rejects(sales.create({ ...request, requestId: randomUUID() }), {
      code: 'OFFER_CHANGED',
    });
    await discounts.assign({ ...winner, revision: 3, productIds: [] });
    await discounts.assign({ ...other, revision: 1, productIds: [second.id, first.id] });
    await discounts.save({ ...input, ...other, revision: 2, kind: 'PERCENT', value: 2500 });
    assert.equal((await catalog.detail(first.slug)).price, 7500);
    assert.equal((await catalog.detail(second.slug)).price, 6750);
    await discounts.save({ ...input, ...other, revision: 3, startsAt: '2099-01-01T00:00:00Z' });
    assert.equal((await catalog.list(key, key, 'name', 1, 20, true)).total, 0);
    await discounts.save({ ...input, ...other, revision: 4, endsAt: '2020-01-01T00:00:00Z' });
    assert.equal((await catalog.detail(first.slug)).price, 10000);
    await discounts.remove({ ...other, revision: 5 });
    assert.equal(
      await db.product.count({ where: { categoryId: category.id, discountId: null } }),
      2,
    );
    const history = await cart.list(customer.id);
    assert.equal(history.length, 2);
    for (const entry of history) {
      assert.equal(entry.lines[0].price, 8000);
      assert.equal(entry.lines[0].originalPrice, 10000);
    }
  } finally {
    await db.sale.deleteMany({ where: { quotation: { customerId: customer.id } } });
    await db.quoteLine.deleteMany({ where: { quotation: { customerId: customer.id } } });
    await db.quotation.deleteMany({ where: { customerId: customer.id } });
    await db.account.delete({ where: { id: customer.id } });
    await db.product.deleteMany({ where: { categoryId: category.id } });
    await db.discount.deleteMany({ where: { name: { startsWith: key } } });
    await db.category.delete({ where: { id: category.id } });
    await db.$disconnect();
  }
});
