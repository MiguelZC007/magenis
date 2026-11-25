import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { connectDatabase } from '../apps/api/dist/infrastructure/database/client.js';
import { PrismaCatalogEditor } from '../apps/api/dist/modules/catalog/adapters/out/prisma-catalog-editor.js';
import { MinioImages } from '../apps/api/dist/modules/catalog/adapters/out/minio-images.js';
import { createRequire } from 'node:module';
const requireApi = createRequire(new URL('../apps/api/package.json', import.meta.url));
const { S3Client, DeleteObjectCommand } = requireApi('@aws-sdk/client-s3');

test('a published cover round-trips through the configured MinIO bucket', async () => {
  assert.ok(
    process.env.TEST_DATABASE_URL && process.env.TEST_DATABASE_URL !== process.env.DATABASE_URL,
  );
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const db = connectDatabase(),
    images = new MinioImages(db),
    slug = randomUUID();
  const s3 = new S3Client({
    endpoint: process.env.MINIO_ENDPOINT,
    region: process.env.MINIO_REGION,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.MINIO_ACCESS_KEY,
      secretAccessKey: process.env.MINIO_SECRET_KEY,
    },
  });
  const category = await db.category.create({ data: { slug, name: slug } });
  let key;
  try {
    const bytes = await readFile(
      new URL('../apps/web/public/samples/lipstick.jpg', import.meta.url),
    );
    const { image } = await images.upload(bytes);
    key = image.split('/').pop();
    await assert.rejects(images.read(key), { code: 'NOT_FOUND' });
    const product = await db.product.create({
      data: { slug, name: slug, image, categoryId: category.id, price: 100, cost: 50 },
    });
    assert.deepEqual((await images.read(key)).bytes, bytes);
    await db.product.update({ where: { id: product.id }, data: { image: '/samples/coat.jpg' } });
    const editor = new PrismaCatalogEditor(db);
    const command = {
      id: product.id,
      name: slug,
      active: true,
      categoryId: category.id,
      description: '',
      image: '/samples/coat.jpg',
      subcategoryIds: [],
      price: 100,
      cost: 50,
      inQuotation: false,
    };
    await editor.product({ ...command, additionalImages: [image] });
    assert.deepEqual((await images.read(key)).bytes, bytes);
    await editor.product(command);
    assert.deepEqual(
      (await db.product.findUniqueOrThrow({ where: { id: product.id } })).additionalImages,
      [image],
    );
    await assert.rejects(editor.product({ ...command, additionalImages: ['/invalid.jpg'] }), {
      code: 'INVALID_IMAGE',
    });
    await editor.product({ ...command, additionalImages: [] });
    await assert.rejects(images.read(key), { code: 'NOT_FOUND' });
  } finally {
    await db.product.deleteMany({ where: { slug } });
    await db.category.delete({ where: { id: category.id } });
    if (key) {
      await s3.send(new DeleteObjectCommand({ Bucket: process.env.MINIO_BUCKET, Key: key }));
      await db.uploadedImage.delete({ where: { key } });
    }
    s3.destroy();
    await db.$disconnect();
  }
});
