import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createApp } from '../../apps/api/dist/bootstrap.js';
import { connectDatabase } from '../../apps/api/dist/infrastructure/database/client.js';

const requireApi = createRequire(new URL('../../apps/api/package.json', import.meta.url));
const { S3Client, CreateBucketCommand, PutObjectCommand } = requireApi('@aws-sdk/client-s3');
const { hash } = requireApi('argon2');
const {
  DATABASE_URL,
  TEST_DATABASE_URL,
  SEED_ADMIN_EMAIL,
  SEED_ADMIN_PASSWORD,
  MINIO_ENDPOINT,
  MINIO_BUCKET,
  MINIO_ACCESS_KEY,
  MINIO_SECRET_KEY,
} = process.env;
if (
  !DATABASE_URL ||
  DATABASE_URL !== TEST_DATABASE_URL ||
  new URL(DATABASE_URL).host !== '127.0.0.1:54321' ||
  new URL(DATABASE_URL).pathname !== '/magenis_e2e' ||
  MINIO_ENDPOINT !== 'http://127.0.0.1:9012' ||
  MINIO_BUCKET !== 'magenis-e2e'
) {
  throw Error('La semilla solo se puede cargar en los servicios temporales de Playwright.');
}

const seed = JSON.parse(await readFile('.e2e-seed/snapshot.json', 'utf8'));
if (seed.version !== 1) throw Error('Versión de semilla E2E desconocida.');
const storage = new S3Client({
  endpoint: MINIO_ENDPOINT,
  region: 'us-east-1',
  forcePathStyle: true,
  credentials: { accessKeyId: MINIO_ACCESS_KEY, secretAccessKey: MINIO_SECRET_KEY },
});
try {
  await storage.send(new CreateBucketCommand({ Bucket: MINIO_BUCKET }));
  for (const key of seed.images) {
    if (!/^[a-f0-9-]{36}\.webp$/.test(key)) throw Error('Nombre de imagen E2E inválido.');
    await storage.send(
      new PutObjectCommand({
        Bucket: MINIO_BUCKET,
        Key: key,
        ContentType: 'image/webp',
        Body: await readFile(`.e2e-seed/media/${key}`),
      }),
    );
  }
} finally {
  storage.destroy();
}

const adminHash = await hash(SEED_ADMIN_PASSWORD);
const disabledHash = await hash(randomUUID());
const db = connectDatabase(DATABASE_URL);
try {
  await db.$transaction(
    async (tx) => {
      await tx.category.createMany({ data: seed.categories });
      for (const { categories, ...subcategory } of seed.subcategories) {
        await tx.subcategory.create({
          data: { ...subcategory, categories: { connect: categories } },
        });
      }
      await tx.uploadedImage.createMany({
        data: seed.images.map((key) => ({ key, contentType: 'image/webp' })),
      });
      for (const { subcategories, ...product } of seed.products) {
        await tx.product.create({
          data: { ...product, subcategories: { connect: subcategories } },
        });
      }
      await tx.account.createMany({
        data: [
          { name: 'Magenis', role: 'ADMIN', email: SEED_ADMIN_EMAIL, passwordHash: adminHash },
          ...seed.customers.map(({ id, name }) => ({
            id,
            name,
            role: 'CUSTOMER',
            enabled: false,
            passwordHash: disabledHash,
          })),
        ],
      });
      for (const { lines, sale, ...quotation } of seed.quotations) {
        await tx.quotation.create({
          data: {
            ...quotation,
            lines: { create: lines },
            sale: sale ? { create: sale } : undefined,
          },
        });
      }
    },
    { timeout: 30000 },
  );
  console.info(
    `Semilla E2E del ${seed.capturedAt}: ${seed.products.length} productos y ${seed.images.length} fotos.`,
  );
} finally {
  await db.$disconnect();
}

// El catálogo local y el historial de ventas solo deben estar disponibles en este equipo.
const app = await createApp();
app.enableShutdownHooks();
await app.listen(Number(process.env.API_PORT), '127.0.0.1');
