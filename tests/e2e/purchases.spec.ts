import { expect, test } from '@playwright/test';
import { randomInt, randomUUID } from 'node:crypto';
import { connectDatabase } from '../../apps/api/dist/infrastructure/database/client.js';

test('receives a mixed lot, allocates a sale and reports recovery and expenses', async ({
  page,
}, info) => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const db = connectDatabase();
  const ids = [randomUUID(), randomUUID()];
  const names = ['Abrigo de lana', 'Bolso de lona'];
  const customerName = 'Comprador de prueba';
  const phone = '7' + randomInt(1000000, 9999999);
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/La_Paz',
    dateStyle: 'short',
  }).format(new Date());
  const category = await db.category.findUniqueOrThrow({ where: { name: 'Ropa' } });
  const [coat, purse] = await Promise.all(
    ids.map((id, index) =>
      db.product.create({
        data: {
          id,
          slug: id,
          name: names[index]!,
          categoryId: category.id,
          image: '/samples/coat.jpg',
          stock: index === 0 ? 1 : 0,
          price: index === 0 ? 10000 : 500,
          cost: 0,
        },
      }),
    ),
  );
  let lotId: string | undefined;
  let number: number | undefined;

  try {
    await page.setViewportSize({ width: 1440, height: 1050 });
    await page.goto('/admin/sign-in');
    await page.getByLabel('Correo electrónico').fill(process.env.TEST_ADMIN_EMAIL!);
    await page.getByLabel('Contraseña').fill(process.env.TEST_ADMIN_PASSWORD!);
    await page.getByRole('button', { name: 'Acceso administrativo' }).click();
    await page.getByRole('link', { name: 'Lotes', exact: true }).click();
    await page.getByRole('button', { name: 'Crear lote' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Fecha de compra').fill(date);
    await dialog.getByLabel('Precio de compra (Bs)').fill('600');
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(page).toHaveURL(/\/admin\/lots\/[a-f0-9-]+$/);
    lotId = page.url().split('/').at(-1);
    number = (await db.stockLot.findUniqueOrThrow({ where: { id: lotId } })).number;
    await expect(page.getByRole('heading', { name: 'Lote n.º ' + number })).toBeVisible();

    for (const [product, received] of [
      [coat, 20],
      [purse, 40],
    ] as const) {
      await page.getByRole('button', { name: 'Vincular producto', exact: true }).click();
      await dialog.getByRole('searchbox').fill(product.name);
      await dialog.getByRole('combobox', { name: 'Productos' }).selectOption(product.id);
      await dialog.getByLabel('Unidades recibidas').fill(String(received));
      await dialog.getByRole('button', { name: 'Vincular producto', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole('row', { name: new RegExp(product.name) })).toContainText(
        String(received),
      );
    }
    await expect(page.getByText('Bs 10,00', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Caja', exact: true }).click();
    const buyer = page.getByRole('region', { name: 'Cliente' });
    await buyer.getByLabel('Número de celular').fill(phone);
    await buyer.getByRole('button', { name: 'Buscar cliente' }).click();
    await buyer.getByLabel('Nombre', { exact: true }).fill(customerName);
    await buyer.getByLabel('Contraseña').fill('clave-comprador-prueba-' + phone);
    await buyer.getByRole('button', { name: 'Crear cliente' }).click();
    await expect(buyer.getByText(customerName)).toBeVisible();
    for (const product of [coat, purse]) {
      await page.getByRole('searchbox', { name: 'Buscar un producto' }).fill(product.name);
      await page.getByRole('button', { name: 'Agregar ' + product.name }).click();
    }
    await page.getByRole('button', { name: 'Confirmar venta' }).click();
    await dialog.getByLabel('Lote n.º ' + number + ' (20 disponibles)').fill('1');
    await dialog.getByRole('button', { name: 'Confirmar y descontar' }).click();
    await expect(page.getByRole('region', { name: 'Venta registrada' })).toContainText('Bs 105,00');

    await page.goto('/admin/lots/' + lotId);
    const coatRow = page.getByRole('row', { name: /Abrigo de lana/ });
    await expect(coatRow.getByRole('cell', { name: '19', exact: true })).toBeVisible();
    const lotsScreenshot = info.outputPath('purchase-lot.png');
    await page.screenshot({ path: lotsScreenshot, fullPage: true });
    await info.attach('Lote con stock restante', {
      path: lotsScreenshot,
      contentType: 'image/png',
    });

    await page.getByRole('link', { name: 'Reportes', exact: true }).click();
    await page.getByRole('button', { name: 'Registrar gasto' }).click();
    await dialog.getByLabel('Fecha', { exact: true }).fill(date);
    await dialog.getByLabel('Concepto').fill('Flete');
    await dialog.getByLabel('Importe (Bs)').fill('30');
    await dialog.getByLabel('Número de lote (opcional)').fill(String(number));
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(dialog).toBeHidden();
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

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole('heading', { name: 'Reportes', exact: true })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(390);

    await page.goto('/admin/lots/' + lotId);
    await coatRow.getByRole('button', { name: 'Desvincular producto' }).click();
    await expect(dialog).toContainText('19 unidades disponibles');
    await dialog.getByRole('button', { name: 'Desvincular producto' }).click();
    await expect(coatRow).toContainText('Desvinculado');
    await expect(coatRow.getByRole('cell', { name: '0', exact: true })).toBeVisible();
  } finally {
    const buyer = await db.account.findUnique({ where: { phone: '+591' + phone } });
    if (buyer) {
      const filter = { customerId: buyer.id };
      await db.sale.deleteMany({ where: { quotation: filter } });
      await db.quoteLine.deleteMany({ where: { quotation: filter } });
      await db.quotation.deleteMany({ where: filter });
      await db.refreshSession.deleteMany({ where: { accountId: buyer.id } });
      await db.account.delete({ where: { id: buyer.id } });
    }
    if (lotId) {
      await db.operatingExpense.deleteMany({ where: { lotId } });
      await db.stockReceiptChange.deleteMany({ where: { line: { lotId } } });
      await db.stockLotLine.deleteMany({ where: { lotId } });
      await db.stockLot.delete({ where: { id: lotId } });
    }
    await db.product.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
});
