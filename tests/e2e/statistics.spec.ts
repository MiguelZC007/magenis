import type { BrowserContext } from '@playwright/test';
import { expect, test } from './fixtures';

test('Administrador: consulta en Estadísticas el recorrido de un visitante por la tienda', async ({
  db,
  data,
  page,
  context,
  adminPage: seller,
}) => {
  // Una copia aislada permite contar solo las visitas de este recorrido.
  const { name } = await data.product();
  async function visitorId(from: BrowserContext) {
    return (await from.cookies()).find(({ name }) => name === 'magenis_visitor')?.value;
  }
  function nextView() {
    return page.waitForResponse(
      (response) => response.url().endsWith('/api/analytics/views') && response.ok(),
    );
  }
  try {
    await test.step('El visitante busca el producto en el catálogo y abre su ficha', async () => {
      await Promise.all([nextView(), page.goto('/products?q=' + encodeURIComponent(name))]);
      await Promise.all([nextView(), page.getByRole('heading', { name, exact: true }).click()]);
    });

    await test.step('El visitante recarga la ficha y continúa al carrito', async () => {
      await Promise.all([nextView(), page.reload()]);
      await Promise.all([
        nextView(),
        page.getByRole('link', { name: 'Carrito', exact: true }).click(),
      ]);
    });

    await test.step('La tienda distingue la recarga sin dividir el recorrido del visitante', async () => {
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
    });

    const row = seller.getByRole('row').filter({ hasText: name });
    await test.step('El administrador comprueba que un visitante generó dos vistas del producto', async () => {
      await seller.goto('/admin/statistics');
      await expect(
        seller.getByRole('heading', { name: 'Estadísticas', exact: true }),
      ).toBeVisible();
      await expect(row.getByRole('cell').nth(0)).toHaveAccessibleName('1');
      await expect(row.getByRole('cell').nth(1)).toHaveAccessibleName('2');
      await expect(seller.getByRole('heading', { name: 'Mapa de recorridos' })).toBeVisible();
    });

    await test.step('El administrador filtra los últimos siete días y verifica el mapa de recorridos', async () => {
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
      await expect(row.getByRole('cell').nth(0)).toHaveAccessibleName('1');
      await expect(row.getByRole('cell').nth(1)).toHaveAccessibleName('2');
      // Las consultas del panel no deben contar como visitas a la tienda.
      expect(await visitorId(seller.context())).toBeUndefined();
    });

    await test.step('El administrador consulta los productos más visitados desde el celular', async () => {
      await seller.setViewportSize({ width: 390, height: 844 });
      await expect(seller.getByRole('heading', { name: 'Productos más visitados' })).toBeVisible();
      await expect
        .poll(() => seller.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(390);
      await row.getByRole('button', { name: 'Ver más' }).click();
      const detail = seller.getByRole('dialog', { name });
      await expect(detail.getByText('7 días')).toBeVisible();
      await expect(detail.getByText('Aperturas').locator('..')).toContainText('2');
      await detail.getByRole('button', { name: 'Cerrar' }).click();
    });

    await test.step('El administrador cambia a inglés y conserva el período de siete días', async () => {
      await seller.getByRole('link', { name: 'English' }).click();
      await expect(seller.getByRole('heading', { name: 'Statistics', exact: true })).toBeVisible();
      await expect(seller.getByRole('heading', { name: 'Most viewed products' })).toBeVisible();
      await expect(seller.getByRole('button', { name: '7 days' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
  } finally {
    const id = await visitorId(context);
    if (id) {
      await page.close();
      await db.analyticsView.deleteMany({ where: { visitorId: id } });
      await db.analyticsVisitorDay.deleteMany({ where: { visitorId: id } });
      await db.analyticsTab.deleteMany({ where: { visitorId: id } });
    }
  }
});
