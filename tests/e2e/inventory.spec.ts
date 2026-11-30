import { expect, test } from './fixtures';

const reportDay = new Intl.DateTimeFormat('en-CA', {
  dateStyle: 'short',
  timeZone: 'America/La_Paz',
});

test('splits a cash sale between lots and restores each origin when the sale is cancelled', async ({
  adminPage: page,
  actors,
  data,
}) => {
  const product = await data.product('Abrigo con dos lotes', { stock: 6 });
  const customer = await data.customer('Comprador');
  const day = new Date(reportDay.format(new Date()) + 'T00:00:00Z');
  const first = await data.lot(product.id, 3, day);
  const second = await data.lot(product.id, 3, day);
  await page.goto('/admin/checkout');
  await page.getByLabel('Número de celular').fill(customer.phone);
  await page.getByRole('button', { name: 'Buscar cliente' }).click();
  await expect(page.getByRole('region', { name: 'Cliente' })).toContainText(customer.name);
  await page.getByRole('searchbox', { name: 'Buscar un producto' }).fill(product.name);
  await page.getByRole('button', { name: 'Agregar ' + product.name, exact: true }).click();
  await page.getByLabel('Cantidad de ' + product.name).fill('3');
  await page.getByRole('button', { name: 'Confirmar venta', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'Confirmar y descontar' });
  await dialog.getByLabel('Lote n.º ' + first.number + ' (3 disponibles)').fill('1');
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel('Lote n.º ' + second.number + ' (3 disponibles)').fill('2');
  await confirm.click();
  await expect(page.getByRole('region', { name: 'Venta registrada' })).toContainText('Bs 150,00');

  async function expectLotStock(id: string, count: number) {
    await page.goto('/admin/lots/' + id);
    const row = page.getByRole('row').filter({ hasText: product.name });
    await expect(row.getByRole('cell').nth(1)).toHaveText(String(count));
  }
  await expectLotStock(first.id, 2);
  await expectLotStock(second.id, 1);
  await page.goto('/admin/reports');
  const lotReport = (number: number) =>
    page
      .getByRole('row')
      .filter({ has: page.getByRole('link', { name: 'Lote n.º ' + number, exact: true }) });
  await expect(lotReport(first.number).getByRole('cell').first()).toHaveText('Bs 50,00');
  await expect(lotReport(second.number).getByRole('cell').first()).toHaveText('Bs 100,00');

  await page.goto('/admin/sales');
  await page.getByRole('searchbox', { name: 'Cliente', exact: true }).fill(customer.name);
  const sale = page.getByRole('row').filter({ hasText: customer.name });
  await sale.getByRole('button', { name: 'Anular venta', exact: true }).click();
  await dialog.getByRole('button', { name: 'Anular venta', exact: true }).click();
  await expect(sale).toContainText('Anulada');
  await expect(sale.getByRole('cell', { name: 'Bs 150,00', exact: true })).toBeVisible();
  await expectLotStock(first.id, 3);
  await expectLotStock(second.id, 3);
  await page.goto('/admin/reports');
  await expect(lotReport(first.number).getByRole('cell').first()).toHaveText('Bs 0,00');
  await expect(lotReport(second.number).getByRole('cell').first()).toHaveText('Bs 0,00');
  const customerPage = await actors.customer(customer);
  await customerPage.goto('/my-orders');
  await expect(customerPage.getByRole('article').filter({ hasText: product.name })).toContainText(
    'Bs 150,00 · Anulada',
  );
});

test('records signed inventory adjustments and rejects an overdraw without changing stock', async ({
  adminPage: page,
  data,
}) => {
  const product = await data.product('Ajuste firmado', { stock: 1 });
  await page.goto('/admin/inventory');
  await page.getByRole('searchbox', { name: 'Filtrar por nombre' }).fill(product.name);
  const record = page.getByRole('row').filter({ hasText: product.name });
  const dialog = page.getByRole('dialog');
  async function adjust(quantity: number, reason: string) {
    await record.getByRole('button', { name: 'Ajustar inventario', exact: true }).click();
    await dialog.getByLabel('Cantidad a agregar o retirar (con signo)').fill(String(quantity));
    await dialog.getByLabel('Motivo').fill(reason);
    await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  }
  await adjust(2, 'Entrada por recuento');
  await expect(record).toContainText('Unidades disponibles: 3');
  await adjust(-3, 'Retiro por recuento');
  await expect(record).toContainText('Unidades disponibles: 0');
  await expect(record.getByRole('cell', { name: 'Vendido', exact: true })).toBeVisible();
  await adjust(-1, 'Intento de retiro sin existencias');
  await expect(dialog.getByRole('alert')).toHaveText('No hay suficientes unidades.');
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(record).toContainText('Unidades disponibles: 0');
  await adjust(1, 'Reposición por recuento');
  await expect(record).toContainText('Unidades disponibles: 1');
  await expect(record.getByRole('cell', { name: 'Disponible', exact: true })).toBeVisible();
});
