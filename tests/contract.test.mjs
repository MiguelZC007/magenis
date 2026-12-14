import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { endpointPath, API_ENDPOINTS } from '../packages/api-contract/dist/index.js';
import { createApp } from '../apps/api/dist/bootstrap.js';
import { passwords } from '../apps/api/dist/modules/auth/adapters/out/passwords.js';

test('existing Argon2id accounts still sign in after the runtime migration', async () => {
  const legacy =
    '$argon2id$v=19$m=65536,t=3,p=4$9Rq45mwPSTGrrwJp2bQ7Xg$RxmeLz22c8P+OucKk6hYIyNtAeAUYKWlMahIOuFHok4';
  assert.equal(await passwords.verify(legacy, 'compatibility-fixture'), true);
  assert.equal(await passwords.verify(legacy, 'incorrect'), false);
});
function leaves(value, prefix = '') {
  return Object.entries(value)
    .flatMap(([key, item]) =>
      typeof item === 'string' ? [prefix + key] : leaves(item, prefix + key + '.'),
    )
    .sort();
}
test('Spanish and English have identical message keys', async () => {
  const read = async (lang) =>
    JSON.parse(
      await readFile(new URL('../apps/web/messages/' + lang + '.json', import.meta.url), 'utf8'),
    );
  assert.deepEqual(leaves(await read('es')), leaves(await read('en')));
});
test('all shared routes are registered by Fastify and dynamic parameters are encoded', async () => {
  process.env.JWT_SECRET ??= 'contract-test-only-key-at-least-32-characters';
  process.env.DATABASE_URL ??= 'postgresql://unused:unused@localhost:5432/unused';
  const app = await createApp();
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    await server.ready();
    function check(group) {
      for (const entry of Object.values(group)) {
        if (!entry.method) {
          check(entry);
          continue;
        }
        assert.ok(
          server.hasRoute({ method: entry.method, url: '/api' + entry.path }),
          entry.method + ' ' + entry.path,
        );
      }
    }
    check(API_ENDPOINTS);
    assert.equal(
      endpointPath(API_ENDPOINTS.catalog.products.bySlug, { slug: 'lápiz / rosa' }),
      '/api/products/l%C3%A1piz%20%2F%20rosa',
    );
    assert.throws(() => endpointPath(API_ENDPOINTS.quotations.approve));
  } finally {
    await app.close();
  }
});
