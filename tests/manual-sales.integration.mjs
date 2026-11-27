import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../apps/api/dist/bootstrap.js';
import { DATABASE } from '../apps/api/dist/app.module.js';
import { TokenService } from '../apps/api/dist/modules/auth/adapters/out/token-service.js';

test('manual sales preserve customer identity, agreed prices, discounts and available stock', async () => {
  assert.ok(
    process.env.TEST_DATABASE_URL && process.env.TEST_DATABASE_URL !== process.env.DATABASE_URL,
  );
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const app = await createApp();
  await app.init();
  const server = app.getHttpAdapter().getInstance();
  await server.ready();
  const db = app.get(DATABASE);
  const name = 'Caja ' + randomUUID();
  const phone = '7' + randomInt(1000000, 9999999);
  const password = 'checkout-fixture-password';
  const admin = await db.account.create({
    data: { name, role: 'ADMIN', passwordHash: 'fixture', email: randomUUID() + '@example.test' },
  });
  const category = await db.category.create({ data: { name, slug: 'manual-' + randomUUID() } });
  const { accessToken } = await app.get(TokenService).issue(admin);
  let customerId;

  async function call(method, url, token, payload) {
    return server.inject({
      method,
      url: '/api' + url,
      headers: token ? { authorization: 'Bearer ' + token } : {},
      payload,
    });
  }

  async function check(method, url, token, status, payload) {
    const response = await call(method, url, token, payload);
    assert.equal(response.statusCode, status, method + ' ' + url + ' ' + response.body);
    return response;
  }

  const customerRoute = '/admin/customers';
  const salesRoute = '/admin/sales';
  const lookup = (number) => customerRoute + '/lookup?' + new URLSearchParams({ phone: number });

  try {
    const registration = { name, phone, password };
    await check('GET', lookup(phone), undefined, 401);
    await check('GET', lookup('123'), accessToken, 400);
    assert.deepEqual((await check('GET', lookup(phone), accessToken, 200)).json(), {
      customer: null,
    });
    const created = await check('POST', customerRoute, accessToken, 201, registration);
    assert.equal(created.headers['set-cookie'], undefined);
    const customer = created.json();
    customerId = customer.id;
    assert.deepEqual(customer, { id: customerId, name, phone: '+591' + phone });
    const duplicate = { ...registration, phone: '+591 ' + phone, name: 'Other Name' };
    await check('POST', customerRoute, accessToken, 409, duplicate);
    assert.deepEqual((await check('GET', lookup(duplicate.phone), accessToken, 200)).json(), {
      customer,
    });
    const { accessToken: customerToken } = (
      await check('POST', '/auth/sign-in', undefined, 201, { phone, password })
    ).json();
    await check('GET', lookup(phone), customerToken, 403);
    await check('POST', customerRoute, customerToken, 403, registration);

    const [firstId, lastId] = [randomUUID(), randomUUID()].sort();
    const product = {
      name,
      categoryId: category.id,
      image: '/samples/coat.jpg',
      price: 6_000,
      cost: 1_000,
    };
    const lastProduct = { ...product, id: lastId, slug: lastId, stock: 1 };
    await db.product.createMany({
      data: [{ ...product, id: firstId, slug: firstId, stock: 10 }, lastProduct],
    });
    const items = [
      {
        productId: firstId,
        quantity: 3,
        unitPrice: 5_000,
        discount: { kind: 'FIXED', value: 1_000 },
      },
      {
        productId: lastId,
        quantity: 1,
        unitPrice: 101,
        discount: { kind: 'PERCENT', value: 5_000 },
      },
    ];
    const request = { requestId: randomUUID(), customerId, items };
    const stock = async () =>
      (
        await db.product.findMany({
          where: { categoryId: category.id },
          orderBy: { id: 'asc' },
          select: { stock: true },
        })
      ).map((row) => row.stock);

    await check('POST', salesRoute, customerToken, 403, request);
    await check('POST', salesRoute, accessToken, 404, { ...request, customerId: admin.id });
    await check('POST', salesRoute, accessToken, 400, { ...request, items: [] });
    await check('POST', salesRoute, accessToken, 400, { ...request, items: [items[0], items[0]] });
    await check('POST', salesRoute, accessToken, 409, {
      ...request,
      items: [{ ...items[0], productId: randomUUID() }],
    });
    const excessive = { ...items[0], discount: { kind: 'FIXED', value: 15_001 } };
    await check('POST', salesRoute, accessToken, 400, { ...request, items: [excessive] });
    const excessivePercent = { ...items[1], discount: { kind: 'PERCENT', value: 10_001 } };
    await check('POST', salesRoute, accessToken, 400, { ...request, items: [excessivePercent] });
    const mixed = { ...request, discount: { kind: 'PERCENT', value: 1_000 } };
    assert.equal(
      (await check('POST', salesRoute, accessToken, 400, mixed)).json().code,
      'INVALID_SALE',
    );
    assert.deepEqual(await stock(), [10, 1]);

    const [recorded, repeated] = await Promise.all([
      check('POST', salesRoute, accessToken, 201, request),
      check('POST', salesRoute, accessToken, 201, { ...request, items: [...items].reverse() }),
    ]);
    const sale = recorded.json();
    assert.deepEqual(sale, { id: sale.id, subtotal: 15_101, discountAmount: 1_051, total: 14_050 });
    assert.deepEqual(repeated.json(), sale);
    assert.deepEqual(await stock(), [7, 0]);
    const changed = { ...request, items: [{ ...items[0], unitPrice: 6_000 }, items[1]] };
    assert.equal(
      (await check('POST', salesRoute, accessToken, 409, changed)).json().code,
      'SALE_REQUEST_CONFLICT',
    );

    await db.product.update({ where: { id: firstId }, data: { price: 8_000 } });
    const [order] = (await check('GET', '/quotations/mine', customerToken, 200)).json();
    assert.equal(order.status, 'APPROVED');
    assert.equal(order.total, sale.total);
    assert.deepEqual(order.manualSale.lines[0], {
      productId: firstId,
      name,
      quantity: 3,
      unitPrice: 5_000,
      subtotal: 15_000,
      discountAmount: 1_000,
      total: 14_000,
    });
    const list = (
      await check('GET', salesRoute + '/page?' + new URLSearchParams({ q: name }), accessToken, 200)
    ).json();
    assert.equal(list.total, 1);
    assert.equal(list.items[0].amount, sale.total);
    assert.deepEqual(list.items[0].manualSale, order.manualSale);
    const quotes = (
      await check(
        'GET',
        '/admin/quotations/page?' + new URLSearchParams({ q: name }),
        accessToken,
        200,
      )
    ).json();
    assert.equal(quotes.total, 0);
    await check('POST', '/quotations/' + order.id + '/approve', accessToken, 409);

    const cancel = salesRoute + '/' + sale.id + '/cancel';
    await check('POST', cancel, accessToken, 201);
    await check('POST', cancel, accessToken, 201);
    assert.deepEqual(await stock(), [10, 1]);
    const [cancelled] = (await check('GET', '/quotations/mine', customerToken, 200)).json();
    assert.equal(cancelled.status, 'CANCELLED');
    assert.equal(cancelled.total, sale.total);

    const discount = { kind: 'PERCENT', value: 10_000 };
    const newSale = () =>
      call('POST', salesRoute, accessToken, {
        ...request,
        requestId: randomUUID(),
        items: items.map(({ discount: _, ...item }) => item),
        discount,
      });
    const competing = await Promise.all([newSale(), newSale()]);
    assert.deepEqual(competing.map((response) => response.statusCode).sort(), [201, 409]);
    assert.equal(competing.find((response) => response.statusCode === 201).json().total, 0);
    assert.equal(
      competing.find((response) => response.statusCode === 409).json().code,
      'INSUFFICIENT_STOCK',
    );
    assert.deepEqual(await stock(), [7, 0]);
  } finally {
    if (customerId) {
      await db.sale.deleteMany({ where: { quotation: { customerId } } });
      await db.quoteLine.deleteMany({ where: { quotation: { customerId } } });
      await db.quotation.deleteMany({ where: { customerId } });
    }
    const ids = [admin.id, ...(customerId ? [customerId] : [])];
    await db.refreshSession.deleteMany({ where: { accountId: { in: ids } } });
    await db.account.deleteMany({ where: { id: { in: ids } } });
    await db.product.deleteMany({ where: { categoryId: category.id } });
    await db.category.delete({ where: { id: category.id } });
    await app.close();
  }
});
