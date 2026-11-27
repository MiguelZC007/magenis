import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApp } from '../apps/api/dist/bootstrap.js';
import { DATABASE } from '../apps/api/dist/app.module.js';
import { TokenService } from '../apps/api/dist/modules/auth/adapters/out/token-service.js';
import { PrismaAnalytics } from '../apps/api/dist/modules/analytics/adapters/out/prisma-analytics.js';

test('statistics preserves visitor identity, orders journeys, excludes reloads and protects aggregate results', async () => {
  assert.ok(
    process.env.TEST_DATABASE_URL && process.env.TEST_DATABASE_URL !== process.env.DATABASE_URL,
  );
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const app = await createApp();
  const db = app.get(DATABASE);
  const ids = [];
  const accounts = [];
  const key = randomUUID();
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const headers = {};
    async function call(method, url, payload, requestHeaders, status = 200) {
      const response = await server.inject({
        method,
        url: '/api' + url,
        payload,
        headers: requestHeaders,
      });
      assert.equal(response.statusCode, status, response.body);
      return response;
    }
    for (const role of ['ADMIN', 'CUSTOMER']) {
      const user = await db.account.create({
        data: { name: key, role, passwordHash: 'unused' },
        select: { id: true, name: true, role: true },
      });
      accounts.push(user.id);
      const session = await app.get(TokenService).issue(user);
      headers[role] = { authorization: 'Bearer ' + session.accessToken };
    }
    const summaryPath = '/admin/analytics/summary';
    await call('GET', summaryPath, undefined, {}, 401);
    await call('GET', summaryPath, undefined, headers.CUSTOMER, 403);
    await call('GET', summaryPath + '?period=90d', undefined, headers.ADMIN, 400);
    async function read(period = 'today') {
      return (
        await call('GET', summaryPath + '?period=' + period, undefined, headers.ADMIN)
      ).json();
    }
    const before = await read();
    const category = await db.category.create({ data: { name: key, slug: key } });
    const { id: productId } = await db.product.create({
      data: {
        name: key,
        slug: key,
        categoryId: category.id,
        image: '/samples/coat.jpg',
        price: 10,
        cost: 5,
      },
    });
    const tabId = randomUUID();
    const agent = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Mobile' };
    const viewPath = '/analytics/views';
    const first = await call(
      'POST',
      viewPath,
      { id: randomUUID(), tabId, page: 'catalog', reload: false },
      agent,
    );
    assert.match(first.headers['set-cookie'], /HttpOnly/);
    const cookie = first.headers['set-cookie'].split(';')[0];
    const visitorId = cookie.split('=')[1];
    ids.push(visitorId);
    const phone = { ...agent, cookie };
    const product = { id: randomUUID(), tabId, page: 'product', productId, reload: false };
    await Promise.all([
      call('POST', viewPath, product, phone),
      call('POST', viewPath, product, phone),
    ]);
    await call('POST', viewPath, { ...product, id: randomUUID(), reload: true }, phone);
    await call('POST', '/analytics/activity', { tabId: randomUUID() }, phone);
    const anonymousHeartbeat = await call('POST', '/analytics/activity', { tabId }, agent);
    assert.equal(anonymousHeartbeat.headers['set-cookie'], undefined);
    await call('POST', viewPath, { id: randomUUID(), tabId, page: 'cart', reload: false }, phone);
    await call(
      'POST',
      viewPath,
      { id: randomUUID(), tabId, page: 'product', reload: false },
      phone,
      400,
    );
    assert.equal(await db.analyticsView.count({ where: { visitorId } }), 4);
    const after = await read();
    assert.equal(after.visitors, before.visitors + 1);
    assert.equal(after.devices.mobile, before.devices.mobile + 1);
    assert.equal(after.active, before.active + 1);
    assert.equal(after.products.find(({ id }) => id === productId).views, 2);
    assert.equal(after.products.find(({ id }) => id === productId).visitors, 1);
    function edge(report, source, destination) {
      return (
        report.transitions.find(({ from, to }) => from === source && to === destination)?.count ?? 0
      );
    }
    assert.equal(edge(after, 'catalog', 'product'), edge(before, 'catalog', 'product') + 1);
    assert.equal(edge(after, 'product', 'cart'), edge(before, 'product', 'cart') + 1);
    assert.equal(edge(after, 'product', 'product'), edge(before, 'product', 'product'));
    assert.equal((await read('7d')).days.length, 7);
    assert.equal((await read('30d')).days.length, 30);

    const expired = new Date(Date.now() - 31 * 60_000);
    await db.analyticsVisitorDay.updateMany({ where: { visitorId }, data: { lastSeen: expired } });
    await db.analyticsTab.updateMany({ where: { visitorId, tabId }, data: { lastSeen: expired } });
    assert.equal((await read()).active <= before.active, true);
    await call(
      'POST',
      viewPath,
      { id: randomUUID(), tabId, page: 'category', reload: false },
      phone,
    );
    assert.equal(edge(await read(), 'cart', 'category'), edge(before, 'cart', 'category'));
    const anotherTab = randomUUID();
    await call(
      'POST',
      viewPath,
      { id: randomUUID(), tabId: anotherTab, page: 'cart', reload: false },
      phone,
    );
    assert.equal(edge(await read(), 'category', 'cart'), edge(before, 'category', 'cart'));

    // 04:00 UTC is midnight in Bolivia.
    const store = new PrismaAnalytics(db);
    const secondVisitor = randomUUID();
    ids.push(secondVisitor);
    for (const [day, time] of [
      ['2099-01-01', '2099-01-02T03:59:59Z'],
      ['2099-01-02', '2099-01-02T04:00:01Z'],
    ]) {
      const now = new Date(time);
      await store.record({
        visitorId: secondVisitor,
        tabId,
        now,
        day,
        device: 'tablet',
        journeyTimeout: new Date(now.getTime() - 30 * 60_000),
      });
    }
    const report = await store.report({
      from: '2099-01-01',
      today: '2099-01-02',
      now: new Date('2099-01-02T04:00:02Z'),
      activeSince: new Date('2099-01-02T03:55:02Z'),
    });
    assert.deepEqual(
      report.days.map(({ visitors }) => visitors),
      [1, 1],
    );
    assert.equal(report.visitors, 1);
    assert.equal(report.active, 1);
    assert.equal(report.devices.tablet, 1);
  } finally {
    await db.analyticsView.deleteMany({ where: { visitorId: { in: ids } } });
    await db.analyticsVisitorDay.deleteMany({ where: { visitorId: { in: ids } } });
    await db.analyticsTab.deleteMany({ where: { visitorId: { in: ids } } });
    await db.product.deleteMany({ where: { slug: key } });
    await db.category.deleteMany({ where: { slug: key } });
    await db.refreshSession.deleteMany({ where: { accountId: { in: accounts } } });
    await db.account.deleteMany({ where: { id: { in: accounts } } });
    await app.close();
  }
});
