import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext } from '@playwright/test';
import { connectDatabase } from '../../apps/api/dist/infrastructure/database/client.js';

test('a storefront journey appears in the administrator statistics', async ({
  page,
  context,
  browser,
}) => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const db = connectDatabase();
  const slug = 'analytics-' + randomUUID();
  const category = await db.category.findUniqueOrThrow({ where: { name: 'Ropa' } });
  await db.product.create({
    data: {
      name: slug,
      slug,
      categoryId: category.id,
      image: '/samples/coat.jpg',
      price: 2000,
      cost: 1000,
    },
  });
  const admin = await browser.newContext();
  async function visitorId(from: BrowserContext) {
    return (await from.cookies()).find(({ name }) => name === 'magenis_visitor')?.value;
  }
  function nextView() {
    return page.waitForResponse(
      (response) => response.url().endsWith('/api/analytics/views') && response.ok(),
    );
  }
  try {
    await Promise.all([nextView(), page.goto('/products?q=' + slug)]);
    await Promise.all([nextView(), page.getByRole('heading', { name: slug }).click()]);
    await Promise.all([nextView(), page.reload()]);
    await Promise.all([
      nextView(),
      page.getByRole('link', { name: 'Carrito', exact: true }).click(),
    ]);
    const id = await visitorId(context);
    expect(id).toBeTruthy();
    const views = await db.analyticsView.findMany({
      where: { visitorId: id },
      orderBy: { viewedAt: 'asc' },
    });
    expect(views.map(({ page, reload }) => [page, reload])).toEqual([
      ['catalog', false],
      ['product', false],
      ['product', true],
      ['cart', false],
    ]);
    expect(new Set(views.map(({ journeyId }) => journeyId)).size).toBe(1);

    const seller = await admin.newPage();
    await seller.goto('/admin/sign-in');
    await seller.getByLabel('Correo electrónico').fill(process.env.TEST_ADMIN_EMAIL!);
    await seller.getByLabel('Contraseña').fill(process.env.TEST_ADMIN_PASSWORD!);
    await seller.getByRole('button', { name: 'Acceso administrativo' }).click();
    await seller.getByRole('link', { name: 'Estadísticas', exact: true }).click();
    await expect(seller.getByRole('heading', { name: 'Estadísticas', exact: true })).toBeVisible();
    const row = seller.getByRole('row').filter({ hasText: slug });
    await expect(row.getByRole('cell')).toHaveText(['1', '2'], { useInnerText: true });
    await expect(seller.getByRole('heading', { name: 'Mapa de recorridos' })).toBeVisible();
    const weekRequest = seller.waitForResponse(
      (response) =>
        response.url().includes('/api/admin/analytics/summary?period=7d&') && response.ok(),
    );
    await seller.getByRole('button', { name: '7 días' }).click();
    await expect(seller.getByRole('button', { name: '7 días' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(seller.getByText('Ver valores diarios')).toBeVisible();
    const { journeys } = await (await weekRequest).json();
    expect(journeys.length).toBeGreaterThan(0);
    await expect(
      seller.getByRole('region', { name: 'Mapa de recorridos' }).locator('ol > li'),
    ).toHaveCount(journeys.length);
    await expect(row.getByRole('cell')).toHaveText(['1', '2'], { useInnerText: true });
    expect(await visitorId(admin)).toBeUndefined();
    await seller.setViewportSize({ width: 390, height: 844 });
    await expect(seller.getByRole('heading', { name: 'Productos más visitados' })).toBeVisible();
    await expect
      .poll(() => seller.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(390);
    await seller.getByRole('link', { name: 'English' }).click();
    await expect(seller.getByRole('heading', { name: 'Statistics', exact: true })).toBeVisible();
    await expect(seller.getByRole('heading', { name: 'Most viewed products' })).toBeVisible();
  } finally {
    const id = await visitorId(context);
    if (id) {
      await page.close();
      await db.analyticsView.deleteMany({ where: { visitorId: id } });
      await db.analyticsVisitorDay.deleteMany({ where: { visitorId: id } });
      await db.analyticsTab.deleteMany({ where: { visitorId: id } });
    }
    await admin.close();
    await db.product.deleteMany({ where: { slug } });
    await db.$disconnect();
  }
});
