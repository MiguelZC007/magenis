import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../apps/api/dist/bootstrap.js';
import { DATABASE } from '../apps/api/dist/app.module.js';
import { TokenService } from '../apps/api/dist/modules/auth/adapters/out/token-service.js';

test('purchases track stock origins and reconcile investment, sold cost and expenses', async () => {
  assert.ok(
    process.env.TEST_DATABASE_URL && process.env.TEST_DATABASE_URL !== process.env.DATABASE_URL,
  );
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const app = await createApp();
  await app.init();
  const server = app.getHttpAdapter().getInstance();
  await server.ready();
  const db = app.get(DATABASE);
  const key = 'Lots ' + randomUUID();
  const [main, other, freight, rent, outside, coat, purse] = Array.from({ length: 7 }, randomUUID);
  const admin = await db.account.create({
    data: {
      name: key,
      role: 'ADMIN',
      passwordHash: 'fixture',
      email: randomUUID() + '@example.test',
    },
  });
  const customer = await db.account.create({
    data: { name: key, role: 'CUSTOMER', passwordHash: 'fixture' },
  });
  const token = (await app.get(TokenService).issue(admin)).accessToken;
  const customerToken = (await app.get(TokenService).issue(customer)).accessToken;
  const category = await db.category.create({ data: { name: key, slug: randomUUID() } });
  const lots = '/admin/lots';
  const inventory = '/admin/inventory/';
  const expenses = '/admin/reports/expenses';
  const sales = '/admin/sales';
  const range = '?from=2090-03-01&to=2090-03-01';
  const reportPath = '/admin/reports/profit';
  const lotDate = '2090-03-01';
  const saleDate = new Date('2090-03-02T03:00:00.000Z');

  async function call(method, url, expected, payload, bearer = token) {
    const res = await server.inject({
      method,
      url: '/api' + url,
      headers: bearer ? { authorization: 'Bearer ' + bearer } : {},
      payload,
    });
    assert.equal(res.statusCode, expected, method + ' ' + url + ' ' + res.body);
    return res.json();
  }
  const get = (url, code = 200) => call('GET', url, code);
  const post = (url, body, code = 201) => call('POST', url, code, body);
  const line = (lot, product, quantity, requestId = randomUUID()) =>
    post(lots + '/' + lot + '/products', { productId: product, quantity, requestId });
  const adjust = (product, quantity, origins, code = 201) =>
    post(
      inventory + product + '/adjust',
      { requestId: randomUUID(), quantity, origins, reason: 'Count' },
      code,
    );
  const sources = (product) => get(inventory + product + '/sources');
  const capacity = async (product) => {
    const result = await sources(product);
    const stock = await db.product.findUniqueOrThrow({ where: { id: product } });
    const leftByOrigin = new Map(result.map(({ lotId, quantity }) => [lotId, quantity]));
    assert.equal(
      stock.stock,
      [...leftByOrigin.values()].reduce((sum, amount) => sum + amount, 0),
    );
    return leftByOrigin;
  };
  const report = () => get(reportPath + range);

  try {
    const product = { name: key, image: '/samples/coat.jpg', categoryId: category.id };
    await db.product.createMany({
      data: [
        { ...product, id: coat, slug: coat, price: 10000, cost: 400, stock: 3 },
        { ...product, id: purse, slug: purse, price: 500, cost: 0, stock: 0 },
      ],
    });
    await call('GET', lots, 401, undefined, null);
    await call('GET', reportPath, 403, undefined, customerToken);
    await call('GET', inventory + coat + '/sources', 403, undefined, customerToken);
    await get(lots + '/' + randomUUID(), 404);
    await get(reportPath + '?from=2090-03-05&to=2090-03-03', 400);
    const purchase = { id: main, purchaseDate: lotDate, cost: 60000 };
    await post(lots, { ...purchase, purchaseDate: '2090-02-30' }, 400);
    await post(lots, { ...purchase, cost: -1 }, 400);
    const empty = await post(lots, purchase);
    assert.deepEqual(await post(lots, purchase), empty);
    assert.equal((await post(lots, { ...purchase, cost: 20 }, 409)).code, 'LOT_REQUEST_CONFLICT');
    const detail = await get(lots + '/' + main);
    assert.equal(detail.averageCost, null);
    assert.equal(detail.purchaseDate, lotDate);
    assert.equal((await report()).investment, 60000);
    assert.equal((await get(lots + '?q=' + detail.number)).total, 1);
    assert.equal((await get(lots + '?q=missing')).total, 0);
    assert.equal((await get(lots + '?q=2147483648')).total, 0);
    assert.deepEqual(await capacity(coat), new Map([[null, 3]]));

    await post(lots, { id: other, purchaseDate: '2090-02-20', cost: 3001 });
    const receive = randomUUID();
    await Promise.all([line(main, coat, 20, receive), line(main, coat, 20, receive)]);
    assert.equal(
      (
        await post(
          lots + '/' + main + '/products',
          { productId: coat, quantity: 21, requestId: receive },
          409,
        )
      ).code,
      'LOT_REQUEST_CONFLICT',
    );
    await line(main, purse, 40);
    await line(other, coat, 3);
    assert.equal((await get(lots + '/' + main)).averageCost, 1000);
    await post(
      lots + '/' + main + '/products',
      { productId: coat, quantity: 0, requestId: randomUUID() },
      400,
    );

    await post(expenses, {
      id: freight,
      date: lotDate,
      concept: ' Freight ',
      amount: 3000,
      lotId: main,
    });
    await post(expenses, { id: rent, date: lotDate, concept: 'Rent', amount: 2000, lotId: null });
    await post(expenses, { id: rent, date: lotDate, concept: 'Rent', amount: 1500, lotId: null });
    await post(expenses, {
      id: outside,
      date: '2090-04-01',
      concept: 'Packing',
      amount: 700,
      lotId: other,
    });
    await post(
      expenses,
      { id: randomUUID(), date: lotDate, concept: ' ', amount: 1, lotId: null },
      400,
    );
    await post(
      expenses,
      { id: randomUUID(), date: lotDate, concept: 'Unknown', amount: 1, lotId: randomUUID() },
      404,
    );
    assert.equal((await get(expenses + range + '&q=freight')).items[0].concept, 'Freight');

    const drafts = [
      { productId: coat, quantity: 3, unitPrice: 10000 },
      { productId: purse, quantity: 1, unitPrice: 500 },
    ];
    const sale = {
      requestId: randomUUID(),
      customerId: customer.id,
      items: drafts,
      discount: { kind: 'FIXED', value: 1000 },
    };
    assert.equal((await post(sales, sale, 409)).code, 'STOCK_ORIGINS_CHANGED');
    const origins = [main, other, null].map((lotId) => ({ lotId, quantity: 1 }));
    const chosen = (values) => ({ ...sale, items: [{ ...drafts[0], origins: values }, drafts[1]] });
    await post(sales, chosen([origins[0], origins[0], origins[2]]), 409);
    await post(sales, chosen([{ lotId: randomUUID(), quantity: 3 }]), 409);
    await post(sales, chosen([{ lotId: main, quantity: 0 }]), 400);
    assert.equal((await capacity(coat)).get(main), 20);

    const sold = await post(sales, chosen(origins));
    assert.equal(sold.total, 29500);
    assert.deepEqual(await post(sales, chosen([...origins].reverse())), sold);
    await post(sales, chosen([{ lotId: main, quantity: 3 }]), 409);
    await db.product.update({ where: { id: coat }, data: { cost: 900 } });
    assert.equal((await capacity(coat)).get(other), 2);
    await db.sale.update({ where: { id: sold.id }, data: { createdAt: saleDate } });
    await db.quotation.create({
      data: {
        customerId: customer.id,
        requestId: randomUUID(),
        status: 'APPROVED',
        lines: { create: { productId: purse, name: key, quantity: 1, price: 500 } },
        sale: { create: { createdAt: saleDate } },
      },
    });

    const read = await report();
    assert.deepEqual(Object.fromEntries(Object.entries(read).filter(([key]) => key !== 'lots')), {
      sales: 30000,
      investment: 60000,
      expenses: 4500,
      soldCost: 3400,
      salesWithUnknownCost: 500,
      unitsWithUnknownCost: 1,
      balance: -34500,
      profit: 21600,
    });
    const recovery = read.lots.find((lot) => lot.lotId === main);
    assert.equal(recovery.recovered, 10156);
    assert.equal(recovery.recoveryTarget, 63000);
    assert.equal(recovery.pending, 52844);
    assert.equal(read.lots.find((lot) => lot.lotId === other).recoveryTarget, 3701);

    const unlink = lots + '/' + main + '/products/' + purse + '/unlink';
    const reverse = { requestId: randomUUID() };
    await post(unlink, reverse);
    await post(unlink, reverse);
    await post(unlink, { requestId: randomUUID() }, 404);
    const revised = await get(lots + '/' + main);
    assert.equal(revised.received, 21);
    assert.equal(revised.lines.find((entry) => entry.productId === purse).linked, false);
    assert.equal((await report()).soldCost, 7114);
    await post(sales + '/' + sold.id + '/cancel');
    await post(sales + '/' + sold.id + '/cancel');
    assert.equal((await capacity(purse)).get(main), 1);
    assert.equal((await capacity(coat)).get(main), 20);
    assert.equal((await report()).sales, 500);
    await post(expenses + '/' + rent + '/void');
    await post(expenses + '/' + rent + '/void');
    await post(expenses, { id: rent, date: lotDate, concept: 'Rent', amount: 1, lotId: null }, 409);
    assert.equal((await report()).expenses, 3000);
    assert.ok((await get(reportPath)).investment >= 63001);

    const quote = await db.quotation.create({
      data: {
        customerId: customer.id,
        requestId: randomUUID(),
        lines: { create: { productId: coat, name: key, quantity: 2, price: 10000 } },
      },
    });
    const approve = '/quotations/' + quote.id + '/approve';
    const selection = { productId: coat, origins: [{ lotId: other, quantity: 2 }] };
    await post(approve, { lines: [{ ...selection, productId: purse }] }, 409);
    const candidates = await Promise.allSettled([
      post(approve, { lines: [selection] }),
      post(approve, { lines: [selection] }),
    ]);
    assert.ok(candidates.every((candidate) => candidate.status === 'fulfilled'));
    assert.equal((await capacity(coat)).get(other), 1);
    assert.equal(await db.sale.count({ where: { quotationId: quote.id } }), 1);

    await adjust(purse, -1, [{ lotId: main, quantity: 1 }]);
    assert.equal((await capacity(purse)).get(main), 0);
    await adjust(purse, 1, [{ lotId: main, quantity: 1 }]);
    await adjust(purse, 1, [{ lotId: main, quantity: 1 }], 409);
    await adjust(coat, 1, [], 409);
    await adjust(coat, 1, [{ lotId: randomUUID(), quantity: 1 }], 409);
    await adjust(coat, -1, undefined, 409);
    assert.equal((await capacity(purse)).get(main), 1);
  } finally {
    await db.sale.deleteMany({ where: { quotation: { customerId: customer.id } } });
    await db.quoteLine.deleteMany({ where: { quotation: { customerId: customer.id } } });
    await db.quotation.deleteMany({ where: { customerId: customer.id } });
    await db.operatingExpense.deleteMany({ where: { id: { in: [freight, rent, outside] } } });
    await db.stockReceiptChange.deleteMany({ where: { line: { lotId: { in: [main, other] } } } });
    await db.stockLotLine.deleteMany({ where: { lotId: { in: [main, other] } } });
    await db.stockLot.deleteMany({ where: { id: { in: [main, other] } } });
    await db.stockAdjustment.deleteMany({ where: { productId: { in: [coat, purse] } } });
    await db.product.deleteMany({ where: { categoryId: category.id } });
    await db.category.delete({ where: { id: category.id } });
    await db.refreshSession.deleteMany({ where: { accountId: { in: [admin.id, customer.id] } } });
    await db.account.deleteMany({ where: { id: { in: [admin.id, customer.id] } } });
    await app.close();
  }
});
