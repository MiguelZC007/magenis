import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DATABASE } from '../apps/api/src/app.module.ts';
import { createApp } from '../apps/api/src/bootstrap.ts';
import { PrismaAnalytics } from '../apps/api/src/modules/analytics/adapters/out/prisma-analytics.ts';
import { TokenService } from '../apps/api/src/modules/auth/adapters/out/token-service.ts';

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
    await call('GET', summaryPath + '?period=custom', undefined, headers.ADMIN, 400);
    await call('GET', summaryPath + '?traffic=invalid', undefined, headers.ADMIN, 400);
    await call('GET', summaryPath + '?country=Argentina', undefined, headers.ADMIN, 400);
    await call('GET', summaryPath + '?tab=invalid', undefined, headers.ADMIN, 400);
    await call('POST', '/admin/analytics/device', { excluded: true }, headers.CUSTOMER, 403);
    await call(
      'POST',
      '/admin/analytics/review',
      { day: '2026-12-11', decision: 'external' },
      {},
      401,
    );
    async function read(period = 'today') {
      return (
        await call('GET', summaryPath + '?period=' + period, undefined, headers.ADMIN)
      ).json();
    }
    const before = await read();
    await call(
      'POST',
      '/admin/analytics/review',
      { day: '2099-01-01', decision: 'external' },
      headers.ADMIN,
      400,
    );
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
    const previousTrust = process.env.ANALYTICS_TRUST_PROXY;
    let first;
    try {
      process.env.ANALYTICS_TRUST_PROXY = '1';
      first = await call(
        'POST',
        viewPath,
        { id: randomUUID(), tabId, page: 'catalog', reload: false, source: 'instagram' },
        { ...agent, 'x-forwarded-for': '190.129.0.1, 200.1.113.1' },
      );
    } finally {
      if (previousTrust === undefined) delete process.env.ANALYTICS_TRUST_PROXY;
      else process.env.ANALYTICS_TRUST_PROXY = previousTrust;
    }
    assert.match(first.headers['set-cookie'], /HttpOnly/);
    const cookie = first.headers['set-cookie'].split(';')[0];
    const visitorId = cookie.split('=')[1];
    ids.push(visitorId);
    const phone = { ...agent, cookie };
    const product = { id: randomUUID(), tabId, page: 'product', productId, reload: false };
    const missing = { ...product, id: randomUUID(), productId: randomUUID() };
    await call('POST', viewPath, missing, phone);
    assert.equal(await db.analyticsView.count({ where: { productId: missing.productId } }), 0);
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
    assert.equal(after.geography.total, after.visitors);
    assert.equal(after.geography.abroad, before.geography.abroad + 1);
    const argentina = await read('today&country=AR');
    assert.equal(
      argentina.geography.cities.some(({ city }) => city === 'Buenos Aires'),
      true,
    );
    assert.equal(argentina.products.find((item) => item.id === productId).views, 2);
    assert.equal(JSON.stringify(argentina).includes('200.1.113.1'), false);
    const panels = {
      overview: ['days', 'hours', 'sessions'],
      traffic: ['devices', 'sources', 'traffic'],
      locations: ['geography'],
      products: [],
      journeys: ['pages', 'funnel', 'journeys', 'transitions'],
    };
    for (const [tab, fields] of Object.entries(panels)) {
      const panel = await read(`today&country=AR&tab=${tab}`);
      assert.equal(panel.tab, tab);
      assert.ok(panel.countries.includes('AR'));
      assert.equal('products' in panel, false);
      for (const field of Object.values(panels).flat()) {
        if (fields.includes(field)) assert.deepEqual(panel[field], argentina[field]);
        else assert.equal(field in panel, false, `${field} should not be in ${tab}`);
      }
    }
    for (const country of ['BO', 'unknown']) {
      const local = await read(`today&country=${country}`);
      assert.equal(
        local.products.some((item) => item.id === productId),
        false,
      );
    }
    assert.equal(after.devices.mobile, before.devices.mobile + 1);
    assert.equal(after.active, before.active + 1);
    assert.equal(after.sources.instagram, before.sources.instagram + 1);
    assert.equal(after.views, before.views + 4);
    assert.equal(after.sessions, before.sessions + 1);
    assert.equal(after.funnel.cart, before.funnel.cart + 1);
    await call(
      'POST',
      viewPath,
      { id: randomUUID(), tabId, page: 'quotation', reload: false },
      phone,
    );
    const submitted = await read();
    assert.equal(submitted.funnel.quotation, before.funnel.quotation + 1);
    assert.equal(submitted.views, after.views);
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

    const marked = await call('POST', '/admin/analytics/device', { excluded: true }, headers.ADMIN);
    const testingCookie = marked.headers['set-cookie'].split(';')[0];
    const unmarked = await call(
      'POST',
      '/admin/analytics/device',
      { excluded: false },
      {
        ...headers.ADMIN,
        cookie: testingCookie,
      },
    );
    assert.deepEqual(unmarked.json(), { excludedDevice: false });
    assert.match(unmarked.headers['set-cookie'], /^magenis_testing=;/);
    await call(
      'POST',
      '/analytics/activity',
      { tabId },
      { ...phone, cookie: `${cookie}; ${testingCookie}` },
    );
    assert.equal((await read()).visitors, before.visitors);
    assert.equal((await read()).geography.abroad, before.geography.abroad);
    assert.equal(
      (await read('today&traffic=internal')).products.find((p) => p.id === productId).views,
      2,
    );
    assert.equal(
      (await read()).products.some((p) => p.id === productId),
      false,
    );
    const bot = await call(
      'POST',
      viewPath,
      { ...product, id: randomUUID() },
      { 'user-agent': 'Googlebot/2.1' },
    );
    ids.push(bot.headers['set-cookie'].split(';')[0].split('=')[1]);
    assert.equal(
      (await read('today&traffic=bot')).products.find((p) => p.id === productId).views,
      1,
    );
    assert.equal(
      (await read('today&traffic=all')).products.find((p) => p.id === productId).visitors,
      2,
    );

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
        traffic: 'external',
        location: { country: day === '2099-01-01' ? 'AR' : 'BO', region: null, city: null },
        journeyTimeout: new Date(now.getTime() - 30 * 60_000),
      });
    }
    const report = await store.report({
      from: '2099-01-01',
      to: '2099-01-02',
      traffic: 'clean',
      oldestDay: '2098-01-03',
      previousFrom: '2098-12-30',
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
    assert.deepEqual(report.geography, {
      total: 1,
      abroad: 1,
      countries: [
        { country: 'AR', visitors: 1 },
        { country: 'BO', visitors: 1 },
      ],
      cities: [{ country: 'BO', region: null, city: null, visitors: 1 }],
    });

    // Reproduce isolated visitors at regular intervals plus three unrelated, unclassified visits.
    const day = '2099-01-03';
    const sample = Array.from({ length: 56 }, (_, i) => ({
      visitorId: randomUUID(),
      day: new Date(day),
      device: i < 49 ? 'unknown' : 'desktop',
      country: i === 0 || i === 53 ? 'AR' : i === 54 ? 'BO' : null,
      lastSeen: new Date(
        Date.parse(`${day}T07:20:00Z`) +
          (i < 53 ? Math.floor(i / 2) * 195_000 + i * 10 : (i - 49) * 3_600_000),
      ),
    }));
    ids.push(...sample.map((v) => v.visitorId));
    await db.analyticsVisitorDay.createMany({ data: sample });
    await db.analyticsView.createMany({
      data: sample.map(({ visitorId, lastSeen }) => ({
        id: randomUUID(),
        visitorId,
        journeyId: randomUUID(),
        viewedAt: lastSeen,
        page: 'product',
        productId,
        reload: false,
      })),
    });
    const window = {
      from: day,
      to: day,
      today: day,
      previousFrom: '2099-01-02',
      oldestDay: '2098-01-04',
      now: new Date('2099-01-04T03:00:00Z'),
      activeSince: new Date('2099-01-04T02:55:00Z'),
      traffic: 'clean',
    };
    const clean = await store.report(window);
    const trafficPanel = await store.panel({ ...window, from: '2099-01-02' }, 'traffic');
    assert.deepEqual(trafficPanel.flaggedDays, [{ date: day, flagged: 53 }]);
    assert.deepEqual(clean.days, [{ date: day, visitors: 3, excluded: 53, flagged: 53 }]);
    assert.equal(clean.traffic.suspicious, 53);
    assert.equal(clean.traffic.unknown, 3);
    assert.equal(clean.pattern.review, 'auto');
    assert.equal(clean.products[0].visitors, 3);
    assert.equal(
      clean.hours.reduce((sum, h) => sum + h.excluded, 0),
      53,
    );
    assert.equal(clean.previousVisitors, 1);
    const abroad = await store.report({ ...window, country: 'abroad' });
    assert.equal(abroad.visitors, 1);
    assert.equal(abroad.traffic.suspicious, 1);
    assert.equal(abroad.pattern, null);
    assert.equal(abroad.products[0].visitors, 1);
    assert.equal(abroad.previousVisitors, 0);
    assert.equal(abroad.geography.total, 3);
    assert.equal((await store.report({ ...window, country: 'unknown' })).visitors, 1);
    const suspicious = await store.report({ ...window, traffic: 'suspicious' });
    assert.equal(suspicious.views, 53);
    assert.equal(suspicious.products[0].visitors, 53);
    assert.equal(await store.review(day, 'external'), 53);
    assert.equal((await store.report(window)).visitors, 56);
    assert.equal(await store.review(day, 'internal'), 53);
    assert.equal((await store.report(window)).traffic.internal, 53);
    assert.equal(await store.review(day, 'auto'), 53);
    assert.deepEqual((await store.report(window)).days, clean.days);
    assert.equal((await store.report({ ...window, traffic: 'all' })).visitors, 56);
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
