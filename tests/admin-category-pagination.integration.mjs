import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { beforeAll, test } from 'bun:test';
import { DATABASE } from '../apps/api/src/app.module.ts';
import { createApp } from '../apps/api/src/bootstrap.ts';
import { TokenService } from '../apps/api/src/modules/auth/adapters/out/token-service.ts';

beforeAll(() => {
  assert.ok(
    process.env.TEST_DATABASE_URL && process.env.TEST_DATABASE_URL !== process.env.DATABASE_URL,
  );
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
});

test('category list filters and paginates the complete result set', async () => {
  const app = await createApp();
  const db = app.get(DATABASE);
  const key = randomUUID();
  let account;
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    account = await db.account.create({
      data: { name: key, role: 'ADMIN', passwordHash: 'unused' },
      select: { id: true, name: true, role: true },
    });
    const session = await app.get(TokenService).issue(account);
    const headers = { authorization: 'Bearer ' + session.accessToken };
    await db.category.createMany({
      data: Array.from({ length: 23 }, (_, i) => ({
        name: key + String(i).padStart(2, '0'),
        slug: key + '-' + i,
        active: i < 12,
      })),
    });
    const matching = await db.category.findMany({
      where: { name: { startsWith: key } },
      orderBy: { name: 'asc' },
    });
    const sub = await db.subcategory.create({
      data: {
        name: key,
        categories: { connect: [{ id: matching[0].id }, { id: matching[22].id }] },
      },
    });
    const call = async (query, auth = headers) =>
      server.inject({
        method: 'GET',
        url: '/api/admin/categories/page?' + query,
        headers: auth,
      });
    assert.equal((await call('', {})).statusCode, 401);
    assert.equal((await call('page=0')).statusCode, 400);
    assert.equal((await call('pageSize=11')).statusCode, 400);
    const pages = await Promise.all(
      [1, 2, 3].map(async (page) => (await call('q=' + key + '&page=' + page)).json()),
    );
    assert.deepEqual(
      pages.map((page) => page.items.length),
      [10, 10, 3],
    );
    assert.equal(pages[0].total, 23);
    assert.equal(new Set(pages.flatMap((page) => page.items.map((item) => item.id))).size, 23);
    assert.equal((await call('q=' + key + '&state=active')).json().total, 12);
    assert.equal((await call('q=' + key + '&hasSubcategories=yes')).json().total, 2);
    assert.equal((await call('q=' + key + '&hasSubcategories=no')).json().total, 21);
    assert.equal((await call('q=' + key + '&pageSize=25')).json().items.length, 23);
    await db.subcategory.delete({ where: { id: sub.id } });
  } finally {
    await db.subcategory.deleteMany({ where: { name: key } });
    await db.category.deleteMany({ where: { name: { startsWith: key } } });
    if (account) {
      await db.refreshSession.deleteMany({ where: { accountId: account.id } });
      await db.account.delete({ where: { id: account.id } });
    }
    await app.close();
  }
});

test('administrative catalog, accounts, commerce and statistical ranking use filtered database pages', async () => {
  const app = await createApp();
  const db = app.get(DATABASE);
  const key = randomUUID();
  let admin;
  let customer;
  let category;
  const visitorId = randomUUID();
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    admin = await db.account.create({
      data: { name: key, email: key + '@test.invalid', role: 'ADMIN', passwordHash: 'unused' },
      select: { id: true, name: true, role: true },
    });
    customer = await db.account.create({
      data: {
        name: key,
        phone: '+591' + key.replaceAll(/[^0-9]/g, '').slice(0, 8),
        role: 'CUSTOMER',
        passwordHash: 'unused',
        enabled: false,
      },
    });
    const { accessToken } = await app.get(TokenService).issue(admin);
    const headers = { authorization: 'Bearer ' + accessToken };
    const page = async (route, query, statusCode = 200) => {
      const result = await server.inject({
        method: 'GET',
        url: '/api/admin/' + route + '?' + new URLSearchParams(query),
        headers,
      });
      assert.equal(result.statusCode, statusCode, result.body);
      return result.json();
    };
    category = await db.category.create({ data: { name: key, slug: key } });
    const linked = await db.subcategory.create({
      data: { name: key + '-linked', categories: { connect: { id: category.id } } },
    });
    await db.subcategory.create({ data: { name: key + '-general', active: false } });
    await db.product.createMany({
      data: Array.from({ length: 23 }, (_, index) => ({
        name: key + String(index).padStart(2, '0'),
        slug: key + '-' + index,
        categoryId: category.id,
        price: 100,
        cost: 10,
        stock: index === 0 ? 0 : index,
        image: '/samples/coat.jpg',
        active: index !== 0,
        inQuotation: index === 1,
      })),
    });
    const products = await db.product.findMany({
      where: { categoryId: category.id },
      orderBy: { name: 'asc' },
    });
    await db.product.update({
      where: { id: products[1].id },
      data: { subcategories: { connect: { id: linked.id } } },
    });
    const productIds = (
      await page('products/page', { q: key, category: category.id, page: '3' })
    ).items.map(({ id }) => id);
    assert.deepEqual(
      productIds,
      products.slice(20).map(({ id }) => id),
    );
    assert.equal(
      (await page('products/page', { q: key, availability: 'available', state: 'active' })).total,
      21,
    );
    assert.equal(
      (await page('products/page', { q: key, availability: 'sold', state: 'inactive' })).total,
      1,
    );
    assert.equal(
      (await page('products/page', { q: key, availability: 'quotation', subcategory: linked.id }))
        .total,
      1,
    );
    assert.equal(
      (await page('inventory/page', { category: category.id, stock: 'yes', pageSize: '50' })).items
        .length,
      22,
    );
    assert.equal((await page('inventory/page', { category: category.id, stock: 'no' })).total, 1);
    assert.equal(
      (await page('subcategories/page', { q: key, general: 'yes', state: 'inactive' })).total,
      1,
    );
    assert.equal(
      (await page('subcategories/page', { q: key, category: category.id, general: 'no' })).total,
      1,
    );
    assert.equal(
      (await page('subcategories/page', { q: key, category: category.id, general: 'yes' })).total,
      0,
    );
    const options = await page('catalog/options', {});
    assert.ok(options.categories.some(({ id }) => id === category.id));
    assert.ok(options.subcategories.some(({ id }) => id === linked.id));
    assert.equal(
      (await page('customers/page', { q: customer.phone, state: 'inactive' })).items[0].id,
      customer.id,
    );
    assert.equal(
      (await page('administrators/page', { q: key + '@', state: 'active' })).items[0].id,
      admin.id,
    );

    const quotes = await Promise.all(
      ['PENDING', 'REJECTED', 'APPROVED', 'APPROVED'].map((status, i) =>
        db.quotation.create({
          data: {
            customerId: customer.id,
            requestId: randomUUID(),
            status,
            createdAt: new Date(i === 0 ? '2026-11-27T03:59:59.999Z' : '2026-11-27T04:00:00Z'),
            lines: { create: { productId: products[0].id, name: key, price: 100, quantity: 2 } },
          },
        }),
      ),
    );
    for (const [i, quotation] of quotes.slice(2).entries()) {
      await db.sale.create({
        data: {
          quotationId: quotation.id,
          cancelled: i === 1,
          createdAt: new Date('2026-11-28T03:59:59.999Z'),
        },
      });
    }
    const dates = { q: key, from: '2026-11-27', to: '2026-11-27' };
    assert.equal((await page('quotations/page', dates)).total, 3);
    for (const status of ['APPROVED', 'REJECTED', 'CANCELLED']) {
      const result = await page('quotations/page', { ...dates, status });
      assert.equal(result.total, 1);
      assert.equal(result.items[0].status, status);
    }
    assert.equal(
      (await page('quotations/page', { q: key, status: 'PENDING' })).items[0].id,
      quotes[0].id,
    );
    assert.equal((await page('sales/page', dates)).total, 2);
    assert.equal(
      (await page('sales/page', { ...dates, status: 'CANCELLED' })).items[0].amount,
      200,
    );
    assert.equal((await page('sales/page', { ...dates, status: 'APPROVED' })).total, 1);
    assert.equal((await page('sales/page', { to: '2026-11-26', q: key })).total, 0);
    await page('sales/page', { from: '2026-11-30', to: '2026-11-27' }, 400);
    await page('sales/page', { status: 'PENDING' }, 400);
    await page('quotations/page', { from: '2026-02-30' }, 400);

    const journeyId = randomUUID();
    const viewedAt = new Date();
    const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(viewedAt);
    await db.analyticsVisitorDay.create({
      data: {
        day: new Date(day),
        visitorId,
        device: 'desktop',
        traffic: 'internal',
        lastSeen: viewedAt,
      },
    });
    await db.analyticsView.createMany({
      data: products.map(({ id }) => ({
        id: randomUUID(),
        visitorId,
        journeyId,
        page: 'product',
        productId: id,
        reload: false,
        viewedAt,
      })),
    });
    assert.equal((await page('analytics/products', { category: category.id })).total, 0);
    const ranking = await page('analytics/products', {
      category: category.id,
      page: '2',
      traffic: 'internal',
    });
    assert.equal(ranking.total, 23);
    assert.deepEqual(
      ranking.items.map(({ id }) => id),
      products.slice(10, 20).map(({ id }) => id),
    );
    assert.equal(
      (await page('analytics/products', { q: key + '00', period: '7d', traffic: 'all' })).items[0]
        .slug,
      null,
    );
    assert.equal(
      (await page('analytics/products', { q: key + 'missing', traffic: 'all' })).total,
      0,
    );
    assert.equal((await page('analytics/summary', { includeProducts: 'no' })).products.length, 0);
    await page('analytics/products', { period: 'invalid' }, 400);
  } finally {
    await db.analyticsVisitorDay.deleteMany({ where: { visitorId } });
    if (customer) {
      const where = { quotation: { customerId: customer.id } };
      await db.sale.deleteMany({ where });
      await db.quoteLine.deleteMany({ where });
      await db.quotation.deleteMany({ where: { customerId: customer.id } });
      await db.account.delete({ where: { id: customer.id } });
    }
    if (category) {
      const products = await db.product.findMany({
        where: { categoryId: category.id },
        select: { id: true },
      });
      await db.analyticsView.deleteMany({
        where: { productId: { in: products.map(({ id }) => id) } },
      });
      await db.product.deleteMany({ where: { categoryId: category.id } });
      await db.subcategory.deleteMany({ where: { name: { startsWith: key } } });
      await db.category.delete({ where: { id: category.id } });
    }
    if (admin) {
      await db.refreshSession.deleteMany({ where: { accountId: admin.id } });
      await db.account.delete({ where: { id: admin.id } });
    }
    await app.close();
  }
});
