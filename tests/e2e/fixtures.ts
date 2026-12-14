import { randomInt, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { type BrowserContext, test as base, expect, type Page } from '@playwright/test';
import type { Product } from '../../apps/api/src/generated/prisma/client';
import { connectDatabase, type Database } from '../../apps/api/src/infrastructure/database/client';
import { API_ENDPOINTS, endpointPath } from '../../packages/api-contract/src/index';
import { testDatabaseUrl } from './environment';

const requireApi = createRequire(new URL('../../apps/api/package.json', import.meta.url));

type Credentials = { phone: string; password: string };
type Actors = {
  admin(): Promise<Page>;
  customer(credentials: Credentials): Promise<Page>;
};

type ProductOptions = Partial<Pick<Product, 'price' | 'cost' | 'stock' | 'additionalImages'>>;
type Scenario = {
  key: string;
  product(options?: ProductOptions): Promise<Product>;
  customer(label: string): Promise<Credentials & { id: string; name: string }>;
  lot(
    productId: string,
    quantity: number,
    purchaseDate: Date,
  ): Promise<{ id: string; number: number }>;
  trackUploads(page: Page): void;
  trackLot(id: string): void;
};

async function deleteScenario(db: Database, key: string, lotIds: string[]) {
  const name = { startsWith: key };
  const products = { name };
  const lots = { id: { in: lotIds } };
  const lotLines = { OR: [{ lot: lots }, { product: products }] };
  await db.$transaction(async (tx) => {
    const quotes = await tx.quotation.findMany({
      where: { OR: [{ customer: { name } }, { lines: { some: { product: products } } }] },
      select: { id: true },
    });
    const quotationId = { in: quotes.map(({ id }) => id) };
    await tx.sale.deleteMany({ where: { quotationId } });
    await tx.quoteLine.deleteMany({ where: { quotationId } });
    await tx.quotation.deleteMany({ where: { id: quotationId } });
    await tx.refreshSession.deleteMany({ where: { account: { name } } });
    await tx.account.deleteMany({ where: { name } });
    await tx.operatingExpense.deleteMany({ where: { OR: [{ lot: lots }, { concept: name }] } });
    await tx.stockReceiptChange.deleteMany({ where: { line: lotLines } });
    await tx.stockLotLine.deleteMany({ where: lotLines });
    await tx.stockLot.deleteMany({ where: lots });
    await tx.stockAdjustment.deleteMany({ where: { product: products } });
    await tx.product.deleteMany({ where: products });
    await tx.discount.deleteMany({ where: { name } });
    await tx.subcategory.deleteMany({ where: { name } });
    await tx.category.deleteMany({ where: { name } });
  });
}

async function deleteUploads(db: Database, keys: string[]) {
  if (!keys.length) return;
  const { S3Client, DeleteObjectCommand } = requireApi('@aws-sdk/client-s3');
  const { MINIO_ENDPOINT, MINIO_REGION, MINIO_BUCKET, MINIO_ACCESS_KEY, MINIO_SECRET_KEY } =
    process.env;
  const client = new S3Client({
    endpoint: MINIO_ENDPOINT,
    region: MINIO_REGION ?? 'us-east-1',
    forcePathStyle: true,
    credentials: { accessKeyId: MINIO_ACCESS_KEY, secretAccessKey: MINIO_SECRET_KEY },
  });
  try {
    for (const key of keys) {
      await client.send(new DeleteObjectCommand({ Bucket: MINIO_BUCKET, Key: key }));
      await db.uploadedImage.deleteMany({ where: { key } });
    }
  } finally {
    client.destroy();
  }
}

export const test = base.extend<{
  db: Database;
  actors: Actors;
  adminPage: Page;
  clothes: Product[];
  data: Scenario;
}>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured fixture parameter.
  db: async ({}, use) => {
    const db = connectDatabase(testDatabaseUrl());
    try {
      await use(db);
    } finally {
      await db.$disconnect();
    }
  },

  actors: async ({ browser, baseURL, locale }, use) => {
    const contexts: BrowserContext[] = [];
    async function signIn(path: string, credentials: Record<string, string>) {
      const context = await browser.newContext({ baseURL, locale });
      contexts.push(context);
      const response = await context.request.post(path, { data: credentials });
      await expect(response).toBeOK();
      await response.dispose();
      return context.newPage();
    }

    try {
      await use({
        admin: () =>
          signIn(endpointPath(API_ENDPOINTS.auth.adminSignIn), {
            email: process.env.TEST_ADMIN_EMAIL!,
            password: process.env.TEST_ADMIN_PASSWORD!,
          }),
        customer: ({ phone, password }) =>
          signIn(endpointPath(API_ENDPOINTS.auth.signIn), { phone, password }),
      });
    } finally {
      await Promise.all(
        contexts.map(async (context) => {
          try {
            await context.request.post(endpointPath(API_ENDPOINTS.auth.signOut));
          } finally {
            await context.close();
          }
        }),
      );
    }
  },

  adminPage: async ({ actors }, use) => {
    await use(await actors.admin());
  },

  clothes: async ({ db }, use) => {
    const products = await db.product.findMany({
      where: { active: true, category: { slug: 'ropa' } },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    if (products.length < 2) throw Error('La semilla necesita al menos dos productos de Ropa.');
    await use(products);
  },

  data: async ({ db, request, clothes }, use) => {
    const key = 'pw-' + randomUUID().slice(0, 8);
    let productIndex = 0;
    const lotIds: string[] = [];
    const uploads: Promise<string | Error | undefined>[] = [];
    let uploadError: Error | undefined;
    const uploadPath = endpointPath(API_ENDPOINTS.catalog.media.upload);
    const imagePath = endpointPath(API_ENDPOINTS.catalog.media.image, { key: 'file' }).slice(0, -4);

    try {
      await use({
        key,
        // Las ventas y los ajustes modifican copias, nunca el producto de la semilla.
        async product(options = {}) {
          const source = clothes[productIndex++]!;
          return db.product.create({
            data: {
              slug: key + '-' + randomUUID().slice(0, 8),
              name: key + ' ' + source.name,
              categoryId: source.categoryId,
              description: source.description,
              image: source.image,
              additionalImages: source.additionalImages,
              price: source.price,
              cost: source.cost,
              stock: source.stock,
              ...options,
            },
          });
        },
        async customer(label) {
          let phone: string;
          do {
            phone = '7' + randomInt(1_000_000, 10_000_000);
          } while (await db.account.findUnique({ where: { phone: '+591' + phone } }));
          const name = key + ' ' + label;
          const password = 'magenis-e2e-' + randomUUID();
          const response = await request.post(endpointPath(API_ENDPOINTS.auth.register), {
            data: { name, phone, password },
          });
          await expect(response).toBeOK();
          const body = (await response.json()) as { user: { id: string } };
          await response.dispose();
          return { id: body.user.id, name, phone, password };
        },
        lot(productId, quantity, purchaseDate) {
          const id = randomUUID();
          lotIds.push(id);
          return db.stockLot.create({
            data: {
              id,
              purchaseDate,
              cost: 2_000 * quantity,
              lines: { create: { productId, received: quantity, remaining: quantity } },
            },
            select: { id: true, number: true },
          });
        },
        trackLot(id) {
          lotIds.push(id);
        },
        trackUploads(page) {
          page.on('response', (response) => {
            if (
              response.url().endsWith(uploadPath) &&
              response.request().method() === 'POST' &&
              response.ok()
            ) {
              uploads.push(
                response
                  .json()
                  .then(({ image }: { image: string }) =>
                    image.startsWith(imagePath) ? image.slice(imagePath.length) : undefined,
                  )
                  .catch(
                    (cause: unknown) =>
                      new Error('Could not read the uploaded image key', { cause }),
                  ),
              );
            }
          });
        },
      });
    } finally {
      const results = await Promise.all(uploads);
      const keys = results.filter((result) => typeof result === 'string');
      try {
        await deleteScenario(db, key, lotIds);
      } finally {
        await deleteUploads(db, keys);
      }
      uploadError = results.find((result) => result instanceof Error);
    }
    if (uploadError) throw uploadError;
  },
});

export { expect };
