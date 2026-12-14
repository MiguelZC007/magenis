import { randomInt } from 'node:crypto';
import { expect, test } from './fixtures';

test('Administrador: recibe un lote mixto y consulta su recuperación tras una venta y un gasto', async ({
  db,
  data,
  adminPage: page,
}, info) => {
  const customerName = `${data.key} Comprador`;
  const phone = '7' + randomInt(1000000, 9999999);
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/La_Paz',
    dateStyle: 'short',
  }).format(new Date());
  // La primera prenda ya tiene una unidad fuera del lote: hay que elegir de dónde descontar.
  const first = await data.product({ stock: 1, price: 10_000, cost: 0 });
  const second = await data.product({ stock: 0, price: 500, cost: 0 });
  let lotId: string | undefined;
  let number: number | undefined;

  const dialog = page.getByRole('dialog');
  await test.step('El administrador crea un lote con fecha de hoy y costo de Bs 600', async () => {
    await page.setViewportSize({ width: 1440, height: 1050 });
    await page.goto('/admin');
    await page.getByRole('link', { name: 'Lotes', exact: true }).click();
    await page.getByRole('button', { name: 'Crear lote' }).click();
    await dialog.getByLabel('Fecha de compra').fill(date);
    await dialog.getByLabel('Costo total de compra (Bs)').fill('600');
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(page).toHaveURL(/\/admin\/lots\/[a-f0-9-]+$/);
    lotId = page.url().split('/').at(-1)!;
    data.trackLot(lotId);
    number = (await db.stockLot.findUniqueOrThrow({ where: { id: lotId } })).number;
    await expect(page.getByRole('heading', { name: 'Lote n.º ' + number })).toBeVisible();
  });

  for (const [product, received] of [
    [first, 20],
    [second, 40],
  ] as const) {
    await test.step(`El administrador vincula ${received} unidades de ${product.name} al lote`, async () => {
      await page.getByRole('button', { name: 'Vincular producto', exact: true }).click();
      await dialog.getByRole('searchbox').fill(product.name);
      await dialog.getByRole('combobox', { name: 'Productos' }).selectOption(product.id);
      await dialog.getByLabel('Unidades recibidas').fill(String(received));
      await dialog.getByRole('button', { name: 'Vincular producto', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole('row').filter({ hasText: product.name })).toContainText(
        String(received),
      );
    });
  }
  await test.step('El administrador comprueba el costo promedio de Bs 10 por unidad', async () => {
    await expect(page.getByText('Bs 10,00', { exact: true })).toBeVisible();
  });

  await test.step('El vendedor abre Caja y registra al comprador por celular', async () => {
    await page.getByRole('link', { name: 'Caja', exact: true }).click();
    const buyer = page.getByRole('region', { name: 'Cliente' });
    await buyer.getByRole('button', { name: 'Nuevo cliente' }).click();
    await dialog.getByLabel('Número de celular').fill(phone);
    await dialog.getByLabel('Nombre', { exact: true }).fill(customerName);
    await dialog.getByLabel('Contraseña', { exact: true }).fill('clave-comprador-prueba-' + phone);
    await dialog.getByRole('button', { name: 'Crear cliente' }).click();
    await expect(buyer.getByText(customerName)).toBeVisible();
  });

  await test.step('El vendedor agrega las dos prendas a la venta', async () => {
    for (const product of [first, second]) {
      await page.getByRole('combobox', { name: 'Buscar un producto' }).fill(product.name);
      await page.getByRole('option').filter({ hasText: product.name }).click();
    }
  });

  await test.step('El vendedor elige el lote de la primera prenda y confirma la venta por Bs 105', async () => {
    await page.getByRole('button', { name: 'Confirmar venta' }).click();
    await dialog.getByLabel('Lote n.º ' + number + ' (20 disponibles)').fill('1');
    await dialog.getByRole('button', { name: 'Confirmar y descontar' }).click();
    await expect(page.getByRole('region', { name: 'Venta registrada' })).toContainText('Bs 105,00');
  });

  const firstRow = page.getByRole('row').filter({ hasText: first.name });
  await test.step('El administrador comprueba que quedan 19 unidades de la primera prenda', async () => {
    await page.goto('/admin/lots/' + lotId);
    await expect(firstRow.getByRole('cell', { name: '19', exact: true })).toBeVisible();
    const lotsScreenshot = info.outputPath('purchase-lot.png');
    await page.screenshot({ path: lotsScreenshot, fullPage: true });
    await info.attach('Lote con stock restante', {
      path: lotsScreenshot,
      contentType: 'image/png',
    });
  });

  await test.step('El administrador consulta los productos y las unidades restantes desde la lista de lotes', async () => {
    await page.goto('/admin/lots?q=' + number);
    const lot = page
      .getByRole('row')
      .filter({ has: page.getByRole('link', { name: 'Lote n.º ' + number, exact: true }) });
    await lot.getByRole('button', { name: 'Ver más' }).click();
    await expect(dialog.getByRole('listitem').filter({ hasText: first.name })).toContainText(
      'Unidades restantes: 19',
    );
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
  });

  await test.step('El administrador registra un flete de Bs 30 asociado al lote', async () => {
    await page.getByRole('link', { name: 'Reportes', exact: true }).click();
    await page.getByRole('button', { name: 'Registrar gasto' }).click();
    await dialog.getByLabel('Fecha', { exact: true }).fill(date);
    await dialog.getByLabel('Concepto').fill('Flete');
    await dialog.getByLabel('Importe (Bs)').fill('30');
    await dialog.getByLabel('Número de lote (opcional)').fill(String(number));
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(dialog).toBeHidden();
  });

  await test.step('El administrador verifica la recuperación, la ganancia y el flete en el reporte', async () => {
    const lotReport = page
      .getByRole('row', { name: /Lote n.º/ })
      .filter({ hasText: 'Lote n.º ' + number });
    await expect(lotReport.getByRole('cell', { name: 'Bs 525,00' })).toBeVisible();
    await expect(lotReport.getByRole('cell', { name: 'Bs 55,00' })).toBeVisible();
    const freight = page.getByRole('row', { name: /Flete/ });
    await expect(freight.getByRole('cell', { name: 'Bs 30,00' })).toBeVisible();
    const reportScreenshot = info.outputPath('profit-report.png');
    await page.screenshot({ path: reportScreenshot, fullPage: true });
    await info.attach('Reporte de ganancias y recuperación', {
      path: reportScreenshot,
      contentType: 'image/png',
    });
  });

  await test.step('El administrador consulta el reporte en el celular sin desbordar la pantalla', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole('heading', { name: 'Reportes', exact: true })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(390);
  });

  await test.step('El administrador desvincula la primera prenda y verifica que no quedan unidades en el lote', async () => {
    await page.goto('/admin/lots/' + lotId);
    await firstRow.getByRole('button', { name: 'Desvincular producto' }).click();
    await expect(dialog).toContainText('19 unidades disponibles');
    await dialog.getByRole('button', { name: 'Desvincular producto' }).click();
    await expect(firstRow).toContainText('Desvinculado');
    await expect(firstRow.getByRole('cell', { name: '0', exact: true })).toBeVisible();
  });
});
