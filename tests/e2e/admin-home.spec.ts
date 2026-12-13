import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';

test('Administrador: consulta las ventas de hoy y abre las tareas pendientes desde el celular', async ({
  adminPage,
  data,
  db,
}) => {
  // El inicio debe distinguir la venta completada de la cotización aún pendiente.
  const customer = await data.customer('Cliente del inicio');
  const missing = await data.product({ stock: 0, price: 4500 });
  const completed = await db.quotation.create({
    data: {
      customerId: customer.id,
      requestId: randomUUID(),
      status: 'APPROVED',
      lines: {
        create: { productId: missing.id, name: missing.name, quantity: 1, price: missing.price },
      },
    },
  });
  await db.sale.create({ data: { quotationId: completed.id } });
  await db.quotation.create({
    data: {
      customerId: customer.id,
      requestId: randomUUID(),
      lines: {
        create: { productId: missing.id, name: missing.name, quantity: 1, price: missing.price },
      },
    },
  });
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date());

  const reportLink = adminPage.getByRole('link', { name: 'Ver reporte de hoy' });
  const netSales =
    await test.step('El administrador consulta la venta reciente y el total neto de hoy', async () => {
      await adminPage.setViewportSize({ width: 390, height: 844 });
      await adminPage.goto('/admin');
      await expect(adminPage.getByRole('heading', { name: 'Inicio', level: 1 })).toBeVisible();
      await expect(adminPage.getByText(customer.name, { exact: true })).toBeVisible();
      await expect(reportLink).toHaveAttribute('href', `/admin/reports?from=${day}&to=${day}`);
      return adminPage
        .getByRole('heading', { name: 'Ventas netas' })
        .locator('..')
        .getByText(/^Bs /)
        .textContent();
    });

  await test.step('El administrador abre el reporte y comprueba que coinciden la fecha y el total', async () => {
    await reportLink.click();
    await expect(adminPage.getByLabel('Desde', { exact: true })).toHaveValue(day);
    await expect(adminPage.getByLabel('Hasta', { exact: true })).toHaveValue(day);
    await expect(
      adminPage
        .getByRole('term')
        .filter({ hasText: 'Ventas netas' })
        .locator('..')
        .getByRole('definition'),
    ).toHaveText(netSales!);
  });

  await test.step('El administrador consulta los artículos de la cotización pendiente sin aprobarla', async () => {
    await adminPage.goto('/admin');
    await adminPage.getByRole('link', { name: /Cotizaciones pendientes/ }).click();
    await expect(adminPage).toHaveURL(/\/admin\/quotations\?status=PENDING$/);
    const pending = adminPage.getByRole('row').filter({ hasText: customer.name });
    await expect(pending.getByRole('button', { name: 'Aprobar cotización' })).toBeInViewport();
    await pending.getByRole('button', { name: 'Ver más' }).click();
    const detail = adminPage.getByRole('dialog');
    await expect(detail.getByRole('heading', { name: 'Cotización' })).toBeVisible();
    await expect(detail).toContainText('Tu cotización está pendiente de aprobación.');
    await expect(detail).toContainText(missing.name);
    await expect(detail).toContainText('1 × Bs 45,00');
    await detail.getByRole('button', { name: 'Cerrar' }).click();
    await expect(pending).toContainText('Pendiente');
  });

  await test.step('El administrador ve el precio histórico de la venta aunque cambie el precio de catálogo', async () => {
    await db.product.update({ where: { id: missing.id }, data: { price: 5200 } });
    await adminPage.goto('/admin/sales');
    const sale = adminPage.getByRole('row').filter({ hasText: customer.name });
    await sale.getByRole('button', { name: 'Ver más' }).click();
    const detail = adminPage.getByRole('dialog');
    await expect(detail.getByRole('heading', { name: 'Recibo de venta' })).toBeVisible();
    await expect(detail).toContainText('1 × Bs 45,00');
    await detail.getByRole('button', { name: 'Cerrar' }).click();
  });

  const stockRow = adminPage.getByRole('row').filter({ hasText: missing.name });
  await test.step('El administrador busca un producto agotado y localiza el ajuste de inventario', async () => {
    await adminPage.goto('/admin');
    await adminPage.getByRole('link', { name: /Productos sin existencias/ }).click();
    await expect(adminPage).toHaveURL(/\/admin\/inventory\?stock=no$/);
    await adminPage.getByRole('searchbox', { name: 'Filtrar por nombre' }).fill(missing.name);
    await expect(stockRow.getByRole('button', { name: 'Ajustar inventario' })).toBeInViewport();
  });

  await test.step('El administrador cambia a inglés y conserva la búsqueda y el filtro de existencias', async () => {
    await adminPage.getByRole('link', { name: 'English' }).click();
    await expect(adminPage).toHaveURL(/\/en\/admin\/inventory\?/);
    await expect(adminPage.getByRole('searchbox', { name: 'Filter by name' })).toHaveValue(
      missing.name,
    );
    await adminPage.getByRole('button', { name: 'Filters (1)' }).click();
    await expect(adminPage.getByRole('combobox', { name: 'Stock', exact: true })).toHaveValue('no');
    await expect(stockRow.getByRole('button', { name: 'Adjust inventory' })).toBeVisible();
    await stockRow.getByRole('button', { name: 'Show more' }).click();
    const detail = adminPage.getByRole('dialog');
    await expect(detail).toContainText('Sold');
    await detail.getByRole('button', { name: 'Close' }).click();
  });
});

test('Administrador: puede iniciar una venta y recuperar el conteo de cotizaciones desde Inicio', async ({
  adminPage,
}) => {
  // Simular un día sin ventas y un único fallo al consultar las cotizaciones.
  await adminPage.route('**/api/admin/sales/page?*', (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 10, hasMore: false } }),
  );
  await adminPage.route('**/api/admin/reports/profit?*', (route) =>
    route.fulfill({ json: { sales: 0 } }),
  );
  await adminPage.route(
    '**/api/admin/quotations/page?*',
    async (route) => {
      await route.fulfill({ status: 503, json: { code: 'INTERNAL_ERROR' } });
    },
    { times: 1 },
  );
  await test.step('El administrador ve las ventas en cero y mantiene el acceso a Nueva venta', async () => {
    await adminPage.goto('/admin');
    await expect(adminPage.getByText('Aún no hay ventas completadas hoy.')).toBeVisible();
    await expect(adminPage.getByText('Bs 0,00')).toBeVisible();
    await expect(adminPage.getByRole('link', { name: 'Nueva venta' })).toBeVisible();
  });

  await test.step('El administrador reintenta la consulta y recupera el número de cotizaciones pendientes', async () => {
    const retry = adminPage.getByRole('button', { name: 'Volver a intentar' });
    await expect(retry).toBeVisible();
    await retry.click();
    await expect(retry).toBeHidden();
    await expect(
      adminPage.getByRole('link', { name: /Cotizaciones pendientes \d+/ }),
    ).toBeVisible();
  });
});
