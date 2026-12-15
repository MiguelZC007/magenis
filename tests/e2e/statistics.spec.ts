import { randomUUID } from 'node:crypto';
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
    const tab = (name: string) => seller.getByRole('tab', { name, exact: true });
    await test.step('El administrador incluye la navegación automatizada y comprueba las dos vistas del producto', async () => {
      await seller.goto('/admin/statistics');
      await expect(
        seller.getByRole('heading', { name: 'Estadísticas', exact: true }),
      ).toBeVisible();
      const traffic = seller.getByRole('combobox', { name: 'Tráfico', exact: true });
      await expect(traffic).toHaveValue('clean');
      await expect(seller.getByRole('heading', { name: 'Visitantes por hora' })).toBeVisible();
      await expect(tab('Resumen')).toHaveAttribute('aria-selected', 'true');
      await expect(seller.getByRole('heading', { name: 'Productos más visitados' })).toHaveCount(0);
      await traffic.selectOption('all');
      await tab('Productos').click();
      await expect(row.getByRole('cell').nth(0)).toHaveAccessibleName('1');
      await expect(row.getByRole('cell').nth(1)).toHaveAccessibleName('2');
    });

    await test.step('El administrador filtra los últimos siete días y verifica el mapa de recorridos', async () => {
      await tab('Recorridos').click();
      await expect(seller.getByRole('heading', { name: 'Mapa de recorridos' })).toBeVisible();
      const weekRequest = seller.waitForResponse(
        (response) =>
          response.url().includes('/api/admin/analytics/summary?period=7d&tab=journeys') &&
          response.ok(),
      );
      await seller.getByRole('button', { name: '7 días' }).click();
      await expect(seller.getByRole('button', { name: '7 días' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      const { journeys } = await (await weekRequest).json();
      expect(journeys.length).toBeGreaterThan(0);
      await expect(
        seller.getByRole('region', { name: 'Mapa de recorridos' }).locator('ol > li'),
      ).toHaveCount(journeys.length);
      await expect(row).toHaveCount(0);
      // Las consultas del panel no deben contar como visitas a la tienda.
      expect(await visitorId(seller.context())).toBeUndefined();
    });

    await test.step('El administrador revisa el último día y vuelve al período con el filtro activo', async () => {
      await tab('Resumen').click();
      const trend = seller.getByRole('region', { name: 'Visitantes por día' });
      await trend
        .getByRole('button', { name: /Visitantes únicos:/ })
        .last()
        .click();
      await expect(seller.getByRole('heading', { name: 'Visitantes por hora' })).toBeVisible();
      await tab('Productos').click();
      await expect(row.getByRole('cell').nth(1)).toHaveAccessibleName('2');
      await seller.getByRole('button', { name: /Volver al período/ }).click();
      await tab('Resumen').click();
      await expect(trend).toBeVisible();
      await expect(seller.getByRole('combobox', { name: 'Tráfico', exact: true })).toHaveValue(
        'all',
      );
    });

    await test.step('El administrador conserva el país y la pestaña al recargar y consultar el tráfico', async () => {
      await tab('Ubicaciones').click();
      await expect(seller.getByRole('heading', { name: 'Navegadores por país' })).toBeVisible();
      const country = seller.getByRole('combobox', { name: 'País' });
      await country.selectOption('unknown');
      await expect(seller.getByRole('heading', { name: 'Ciudades · Sin ubicación' })).toBeVisible();
      await seller.reload();
      await expect(tab('Ubicaciones')).toHaveAttribute('aria-selected', 'true');
      await tab('Tráfico').click();
      await expect(seller.getByRole('heading', { name: 'Calidad del tráfico' })).toBeVisible();
      await expect(country).toHaveValue('unknown');
      await country.selectOption('');
    });

    await test.step('El administrador excluye este navegador para pruebas y retira la exclusión', async () => {
      await seller.getByRole('button', { name: 'Excluir este dispositivo' }).click();
      await expect(seller.getByText('Dispositivo excluido', { exact: true })).toBeVisible();
      await seller.reload();
      await seller.getByRole('button', { name: 'Quitar exclusión' }).click();
      await expect(seller.getByRole('button', { name: 'Excluir este dispositivo' })).toBeVisible();
    });

    await test.step('El administrador consulta los productos más visitados desde el celular', async () => {
      await seller.setViewportSize({ width: 390, height: 844 });
      await tab('Productos').click();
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
      await expect(tab('Products')).toHaveAttribute('aria-selected', 'true');
      await expect(seller.getByRole('heading', { name: 'Most viewed products' })).toBeVisible();
      await expect(seller.getByRole('button', { name: '7 days' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    await test.step('La tienda marca como interna la visita del administrador desde una campaña', async () => {
      await Promise.all([
        seller.waitForResponse(
          (response) => response.url().endsWith('/api/analytics/views') && response.ok(),
        ),
        seller.goto('/?utm_source=ig'),
      ]);
      const id = await visitorId(seller.context());
      expect(id).toBeTruthy();
      const visit = await db.analyticsVisitorDay.findFirstOrThrow({ where: { visitorId: id } });
      expect(visit.traffic).toBe('internal');
      expect(visit.source).toBe('instagram');
    });
  } finally {
    for (const browserPage of [page, seller]) {
      const id = await visitorId(browserPage.context());
      if (!id) continue;
      await browserPage.close();
      await db.analyticsView.deleteMany({ where: { visitorId: id } });
      await db.analyticsVisitorDay.deleteMany({ where: { visitorId: id } });
      await db.analyticsTab.deleteMany({ where: { visitorId: id } });
    }
  }
});

test('Administrador: revisa un pico de tráfico repetitivo y restablece la clasificación automática', async ({
  adminPage: seller,
  db,
  data,
}) => {
  const product = await data.product();
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date());
  const group = Array.from({ length: 53 }, (_, i) => ({
    day: new Date(date),
    visitorId: randomUUID(),
    device: i < 49 ? 'unknown' : 'desktop',
    lastSeen: new Date(Date.parse(`${date}T03:20:00-04:00`) + Math.floor(i / 2) * 194_000 + i * 10),
  }));
  const visitorId = { in: group.map((v) => v.visitorId) };
  try {
    await test.step('La tienda registra vistas aisladas a intervalos regulares', async () => {
      await db.analyticsVisitorDay.createMany({ data: group });
      await db.analyticsView.createMany({
        data: group.map((v) => ({
          id: randomUUID(),
          visitorId: v.visitorId,
          journeyId: randomUUID(),
          page: 'product',
          productId: product.id,
          reload: false,
          viewedAt: v.lastSeen,
        })),
      });
    });
    await test.step('El administrador abre el pico desde la tendencia de 30 días y revisa sus señales', async () => {
      await seller.goto(`/admin/statistics?period=30d&q=${encodeURIComponent(product.name)}`);
      const investigate = seller.getByRole('button', { name: /Revisar .*53 navegadores/ });
      await expect(investigate).toBeVisible();
      await investigate.click();
      await expect(seller.getByText(/53 navegadores de una sola vista/)).toBeVisible();
      await seller.getByRole('tab', { name: 'Productos' }).click();
      await expect(seller.getByText('No hay resultados para estos filtros.')).toBeVisible();
      await seller.setViewportSize({ width: 390, height: 844 });
      await expect
        .poll(() => seller.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(390);
    });
    const review = seller.getByRole('combobox', { name: 'Clasificación de este grupo' });
    const save = seller.getByRole('button', { name: 'Guardar clasificación' });
    const row = seller.getByRole('row').filter({ hasText: product.name });
    await test.step('El administrador incluye el grupo y ve sus aperturas en el ranking', async () => {
      await seller.getByRole('tab', { name: 'Tráfico' }).click();
      await review.selectOption('external');
      await save.click();
      await expect(seller.getByText('Clasificación actualizada.')).toBeVisible();
      await seller.getByRole('tab', { name: 'Productos' }).click();
      await expect(row.getByRole('cell').nth(1)).toHaveAccessibleName('53');
    });
    await test.step('El administrador restaura la clasificación y comprueba que se conservaron las vistas', async () => {
      await seller.getByRole('tab', { name: 'Tráfico' }).click();
      await review.selectOption('auto');
      await save.click();
      await expect(seller.getByText('Clasificación actualizada.')).toBeVisible();
      await seller.getByRole('tab', { name: 'Productos' }).click();
      await expect(seller.getByText('No hay resultados para estos filtros.')).toBeVisible();
      await seller
        .getByRole('combobox', { name: 'Tráfico', exact: true })
        .selectOption('suspicious');
      await expect(row.getByRole('cell').nth(1)).toHaveAccessibleName('53');
    });
  } finally {
    await db.analyticsView.deleteMany({ where: { visitorId } });
    await db.analyticsVisitorDay.deleteMany({ where: { visitorId } });
  }
});
