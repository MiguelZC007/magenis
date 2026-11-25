import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { connectDatabase } from '../apps/api/dist/infrastructure/database/client.js';
import { PrismaCatalog } from '../apps/api/dist/modules/catalog/adapters/out/prisma-catalog.js';

test('related products prioritize shared subcategories and fill four slots with visible products of the same category', async () => {
  if (!process.env.TEST_DATABASE_URL || process.env.TEST_DATABASE_URL === process.env.DATABASE_URL)
    throw Error('Set TEST_DATABASE_URL to a separate migrated test database.');
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const db = connectDatabase();
  const catalog = new PrismaCatalog(db);
  const key = randomUUID();
  async function category(suffix) {
    const name = key + suffix;
    return db.category.create({ data: { slug: name, name } });
  }
  try {
    const local = await category('-local');
    const other = await category('-other');
    const sub = await db.subcategory.create({ data: { name: key } });
    async function product(name, categoryId, shared = false, overrides = {}) {
      return db.product.create({
        data: {
          slug: key + name,
          name,
          categoryId,
          image: '/samples/coat.jpg',
          price: 1000,
          cost: 500,
          ...(shared && { subcategories: { connect: { id: sub.id } } }),
          ...overrides,
        },
      });
    }
    const current = await product('current', local.id, true);
    await product('unrelated', other.id);
    assert.deepEqual((await catalog.detail(current.slug)).related, []);
    await product('hidden', local.id, true, { active: false });
    await product('A', local.id);
    await product('B', local.id);
    await product('C', local.id);
    await product('Z-cross', other.id, true, { stock: 0 });
    await product('Y-both', local.id, true);
    const { related } = await catalog.detail(current.slug);
    assert.deepEqual(
      related.map(({ name }) => name),
      ['Y-both', 'Z-cross', 'A', 'B'],
    );
    assert.equal(related[1].state, 'SOLD');
    assert.ok(related.every((entry) => !('cost' in entry)));
  } finally {
    await db.product.deleteMany({ where: { slug: { startsWith: key } } });
    await db.subcategory.deleteMany({ where: { name: key } });
    await db.category.deleteMany({ where: { slug: { startsWith: key } } });
    await db.$disconnect();
  }
});
