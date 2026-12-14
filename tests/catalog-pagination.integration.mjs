import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { DATABASE } from '../apps/api/dist/app.module.js';
import { createApp } from '../apps/api/dist/bootstrap.js';

test('catalog returns real pages, preserves filters and ordering, validates limits and keeps the sitemap complete', async () => {
  assert.ok(
    process.env.TEST_DATABASE_URL && process.env.TEST_DATABASE_URL !== process.env.DATABASE_URL,
  );
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const app = await createApp();
  const db = app.get(DATABASE);
  const key = randomUUID();
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    const category = await db.category.create({ data: { name: key, slug: key } });
    await db.product.createMany({
      data: Array.from({ length: 46 }, (_, i) => ({
        slug: key + '-' + i,
        name: key + '-' + String(i).padStart(2, '0'),
        categoryId: category.id,
        image: '/samples/coat.jpg',
        price: (i + 1) * 100,
        cost: 10,
        stock: 1,
        active: i < 45,
      })),
    });
    async function read(query = '') {
      const response = await server.inject({
        method: 'GET',
        url: '/api/products?q=' + key + query,
      });
      assert.equal(response.statusCode, 200, response.body);
      return response.json();
    }
    const first = await read();
    const second = await read('&page=2');
    const last = await read('&page=3');
    assert.deepEqual([first.items.length, second.items.length, last.items.length], [20, 20, 5]);
    assert.equal(first.pageSize, 20);
    assert.equal(first.total, 45);
    assert.equal(first.page, 1);
    assert.equal(first.hasMore, true);
    assert.equal(second.hasMore, true);
    assert.equal(last.hasMore, false);
    const all = [...first.items, ...second.items, ...last.items];
    assert.equal(new Set(all.map((p) => p.id)).size, 45);
    assert.deepEqual(
      all.map((p) => p.name),
      Array.from({ length: 45 }, (_, i) => key + '-' + String(i).padStart(2, '0')),
    );
    assert.ok(all.every((p) => !('cost' in p)));
    const sorted = await read('&category=' + key + '&sort=price-desc&page=2');
    assert.equal(sorted.total, 45);
    assert.deepEqual(
      sorted.items.map((p) => p.price),
      Array.from({ length: 20 }, (_, i) => (25 - i) * 100),
    );
    const custom = await read('&page=2&pageSize=7');
    assert.equal(custom.items.length, 7);
    assert.equal(custom.items[0].name, key + '-07');
    assert.equal((await read('&page=4')).items.length, 0);
    // Los extremos del rango de precios se agotan; la última página solo tiene vendidos.
    await db.product.updateMany({
      where: { categoryId: category.id, OR: [{ price: { lte: 500 } }, { price: 4500 }] },
      data: { stock: 0 },
    });
    await db.product.update({ where: { slug: key + '-5' }, data: { inQuotation: true } });
    await db.product.update({ where: { slug: key + '-6' }, data: { stock: 12 } });
    for (const sort of ['name', 'price-asc', 'price-desc']) {
      const pages = [];
      for (const page of [1, 2, 3]) {
        const result = await read(`&category=${key}&sort=${sort}&page=${page}`);
        assert.equal(result.total, 45);
        pages.push(...result.items);
      }
      const available = Array.from({ length: 39 }, (_, i) => (i + 6) * 100);
      const sold = [100, 200, 300, 400, 500, 4500];
      if (sort === 'price-desc') {
        available.reverse();
        sold.reverse();
      }
      assert.deepEqual(
        pages.map(({ price }) => price),
        [...available, ...sold],
      );
      assert.equal(pages.find(({ price }) => price === 600).state, 'IN_QUOTATION');
      assert.ok(pages.slice(39).every((p) => p.state === 'SOLD' && !p.canAdd));
    }
    const empty = await read('&category=missing-' + key);
    assert.equal(empty.total, 0);
    assert.equal(empty.hasMore, false);
    const defaults = (await server.inject({ method: 'GET', url: '/api/products' })).json();
    assert.equal(defaults.items.length, 20);
    for (const query of [
      'page=0',
      'page=-1',
      'page=1.5',
      'page=nope',
      'pageSize=0',
      'pageSize=101',
    ]) {
      assert.equal(
        (await server.inject({ method: 'GET', url: '/api/products?' + query })).statusCode,
        400,
        query,
      );
    }
    const index = (
      await server.inject({ method: 'GET', url: '/api/catalog/product-index' })
    ).json();
    const own = index.filter((p) => p.slug.startsWith(key));
    assert.equal(own.length, 45);
    assert.ok(own.every((p) => Object.keys(p).length === 1 && 'slug' in p));
  } finally {
    await db.product.deleteMany({ where: { slug: { startsWith: key } } });
    await db.category.deleteMany({ where: { slug: key } });
    await app.close();
  }
});
