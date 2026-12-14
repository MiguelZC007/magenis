import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { DATABASE } from '../apps/api/dist/app.module.js';
import { createApp } from '../apps/api/dist/bootstrap.js';

const requireApi = createRequire(new URL('../apps/api/package.json', import.meta.url));
const { hash } = requireApi('argon2');
const { S3Client, DeleteObjectCommand } = requireApi('@aws-sdk/client-s3');

test('HTTP authentication, permissions, catalog management and quotation lifecycle', async () => {
  assert.ok(
    process.env.TEST_DATABASE_URL && process.env.TEST_DATABASE_URL !== process.env.DATABASE_URL,
  );
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const app = await createApp();
  await app.init();
  const server = app.getHttpAdapter().getInstance();
  await server.ready();
  const db = app.get(DATABASE);
  const key = randomUUID(),
    email = key + '@example.test',
    password = 'fixture-password';
  const accounts = [],
    categories = [],
    keys = [];
  const administrator = await db.account.create({
    data: { name: key, role: 'ADMIN', email, passwordHash: await hash(password) },
  });
  accounts.push(administrator.id);
  async function call(method, url, payload, token, status = 200) {
    const headers = token ? { authorization: 'Bearer ' + token } : {};
    const response = await server.inject({ method, url: '/api' + url, payload, headers });
    assert.equal(response.statusCode, status, url + ' ' + response.body);
    return response;
  }
  try {
    const adminLogin = await call(
      'POST',
      '/auth/admin/sign-in',
      { email, password },
      undefined,
      201,
    );
    const admin = adminLogin.json().accessToken;
    const phone = '+5917' + randomInt(1000000, 9999999);
    const registration = await call(
      'POST',
      '/auth/register',
      { name: key, phone, password },
      undefined,
      201,
    );
    const customer = registration.json().accessToken,
      customerId = registration.json().user.id;
    accounts.push(customerId);
    await call('POST', '/auth/sign-in', { phone, password }, undefined, 201);
    await call('POST', '/auth/sign-in', { phone, password: 'incorrect' }, undefined, 401);
    await call('POST', '/auth/register', { name: key, phone, password }, undefined, 409);
    await call('POST', '/auth/register', { name: key, phone: 'invalid', password }, undefined, 400);
    await call(
      'POST',
      '/auth/register',
      { name: key, phone, password, extra: true },
      undefined,
      400,
    );
    assert.equal((await call('GET', '/auth/me', undefined, customer)).json().id, customerId);
    await call('GET', '/auth/me', undefined, 'invalid', 401);
    await call('GET', '/auth/me', undefined, undefined, 401);
    await call('GET', '/admin/products', undefined, customer, 403);
    await call('GET', '/admin/discounts', undefined, customer, 403);
    const setCookie = registration.headers['set-cookie'];
    const cookie = (Array.isArray(setCookie) ? setCookie[0] : setCookie).split(';')[0];
    const renewed = await server.inject({
      method: 'POST',
      url: '/api/auth/refresh',
      headers: { cookie },
    });
    assert.equal(renewed.statusCode, 201);
    await call('POST', '/auth/refresh', {}, undefined, 401);
    await call('POST', '/auth/sign-out', {}, undefined, 201);
    const signedOut = await server.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: { cookie },
    });
    assert.equal(signedOut.statusCode, 201);
    const category = (
      await call('POST', '/admin/categories', { name: key, active: true }, admin, 201)
    ).json();
    categories.push(category.id);
    const sub = (
      await call(
        'POST',
        '/admin/subcategories',
        { name: key, active: true, categoryIds: [category.id] },
        admin,
        201,
      )
    ).json();
    const bytes = await readFile(
      new URL('../apps/web/public/samples/lipstick.jpg', import.meta.url),
    );
    const boundary = 'fixture-boundary-' + key;
    const upload = await server.inject({
      method: 'POST',
      url: '/api/admin/media',
      headers: {
        authorization: 'Bearer ' + admin,
        'content-type': 'multipart/form-data; boundary=' + boundary,
      },
      payload: Buffer.concat([
        Buffer.from(
          '--' +
            boundary +
            '\r\nContent-Disposition: form-data; name="image"; filename="image.jpg"\r\nContent-Type: image/jpeg\r\n\r\n',
        ),
        bytes,
        Buffer.from('\r\n--' + boundary + '--\r\n'),
      ]),
    });
    assert.equal(upload.statusCode, 201, upload.body);
    const image = upload.json().image;
    keys.push(image.split('/').pop());
    const p = (
      await call(
        'POST',
        '/admin/products',
        {
          name: key,
          active: true,
          image,
          additionalImages: [],
          description: 'Fixture',
          price: 100,
          cost: 50,
          categoryId: category.id,
          subcategoryIds: [sub.id],
          inQuotation: false,
        },
        admin,
        201,
      )
    ).json();
    const promotion = { name: key, kind: 'PERCENT', value: 2000, active: false };
    await call('POST', '/admin/discounts', promotion, customer, 403);
    await call('POST', '/admin/discounts', { ...promotion, value: 10000 }, admin, 400);
    const { id } = (await call('POST', '/admin/discounts', promotion, admin, 201)).json();
    const assignment = { id, revision: 1, productIds: [p.id] };
    await call('POST', '/admin/discounts/assign', assignment, customer, 403);
    await call(
      'POST',
      '/admin/discounts/assign',
      { ...assignment, productIds: [p.id, p.id] },
      admin,
      400,
    );
    await call('POST', '/admin/discounts/assign', assignment, admin, 201);
    const selected = (await call('GET', '/admin/discounts', undefined, admin))
      .json()
      .find((row) => row.id === id);
    assert.deepEqual(selected.productIds, [p.id]);
    await call(
      'POST',
      '/admin/discounts/remove',
      { id, revision: selected.revision },
      customer,
      403,
    );
    await call('POST', '/admin/discounts/remove', { id, revision: selected.revision }, admin, 201);
    const photo = await server.inject({ method: 'GET', url: image });
    assert.equal(photo.statusCode, 200);
    assert.equal(photo.headers['content-type'], 'image/jpeg');
    await call('GET', '/media/missing', undefined, undefined, 404);
    const badUpload = await server.inject({
      method: 'POST',
      url: '/api/admin/media',
      headers: {
        authorization: 'Bearer ' + admin,
        'content-type': 'multipart/form-data; boundary=' + boundary,
      },
      payload: Buffer.from('--' + boundary + '--\r\n'),
    });
    assert.equal(badUpload.statusCode, 400);
    await call('GET', '/products?q=' + key);
    await call('GET', '/products/' + p.slug);
    await call('GET', '/products/missing-product', undefined, undefined, 404);
    await call('GET', '/categories');
    await call('GET', '/categories/previews');
    for (const list of [
      'products',
      'categories',
      'subcategories',
      'customers',
      'administrators',
      'inventory',
      'sales',
      'quotations',
    ])
      await call('GET', '/admin/' + list, undefined, admin);
    await call(
      'POST',
      '/admin/customers/' + customerId + '/name',
      { name: key + '-renamed' },
      admin,
      201,
    );
    await call(
      'POST',
      '/admin/administrators',
      { id: administrator.id, name: key, email, enabled: true },
      admin,
      201,
    );
    await call(
      'POST',
      '/admin/inventory/' + p.id + '/adjust',
      { requestId: randomUUID(), quantity: 1, reason: 'fixture' },
      admin,
      201,
    );
    const items = [{ productId: p.id, quantity: 1, expectedPrice: 100 }];
    assert.equal((await call('POST', '/cart/review', { items }, undefined, 201)).json().total, 100);
    const quote = (
      await call('POST', '/quotations', { items, requestId: randomUUID() }, customer, 201)
    ).json();
    await call('GET', '/quotations/mine', undefined, customer);
    await call('POST', '/quotations/' + quote.id + '/approve', {}, admin, 201);
    const sale = await db.sale.findUniqueOrThrow({ where: { quotationId: quote.id } });
    await call('POST', '/admin/sales/' + sale.id + '/cancel', {}, admin, 201);
    const rejected = (
      await call('POST', '/quotations', { items, requestId: randomUUID() }, customer, 201)
    ).json();
    await call('POST', '/quotations/' + rejected.id + '/reject', {}, admin, 201);
    const denied = await server.inject({
      method: 'POST',
      url: '/api/quotations/' + rejected.id + '/approve',
      headers: { authorization: 'Bearer ' + admin },
      payload: {},
    });
    assert.equal(denied.statusCode, 409);
  } finally {
    await db.sale.deleteMany({ where: { quotation: { customerId: { in: accounts } } } });
    await db.quoteLine.deleteMany({ where: { quotation: { customerId: { in: accounts } } } });
    await db.quotation.deleteMany({ where: { customerId: { in: accounts } } });
    await db.stockAdjustment.deleteMany({ where: { product: { categoryId: { in: categories } } } });
    await db.product.deleteMany({ where: { categoryId: { in: categories } } });
    await db.discount.deleteMany({ where: { name: key } });
    await db.subcategory.deleteMany({ where: { name: key } });
    await db.category.deleteMany({ where: { id: { in: categories } } });
    await db.refreshSession.deleteMany({ where: { accountId: { in: accounts } } });
    await db.account.deleteMany({ where: { id: { in: accounts } } });
    const s3 = new S3Client({
      endpoint: process.env.MINIO_ENDPOINT,
      region: process.env.MINIO_REGION,
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.MINIO_ACCESS_KEY,
        secretAccessKey: process.env.MINIO_SECRET_KEY,
      },
    });
    try {
      await Promise.all(
        keys.map((key) =>
          s3.send(new DeleteObjectCommand({ Bucket: process.env.MINIO_BUCKET, Key: key })),
        ),
      );
      await db.uploadedImage.deleteMany({ where: { key: { in: keys } } });
    } finally {
      s3.destroy();
      await app.close();
    }
  }
});
