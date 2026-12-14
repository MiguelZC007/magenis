import { expect, test } from './fixtures';

const reportDay = new Intl.DateTimeFormat('en-CA', {
  dateStyle: 'short',
  timeZone: 'America/La_Paz',
});

test('Vendedor: reparte una venta entre dos lotes y devuelve las unidades a su origen al anularla', async ({
  adminPage: page,
  actors,
  data,
}) => {
  const product = await data.product({ stock: 6, price: 5_000 });
  const customer = await data.customer('Comprador');
  const day = new Date(reportDay.format(new Date()) + 'T00:00:00Z');
  const first = await data.lot(product.id, 3, day);
  const second = await data.lot(product.id, 3, day);
  await test.step('El vendedor busca al comprador por celular en Caja', async () => {
    await page.goto('/admin/checkout');
    await page
      .getByRole('combobox', { name: 'Buscar cliente por nombre o celular' })
      .fill(customer.phone);
    await page.getByRole('option').filter({ hasText: customer.name }).click();
    await expect(page.getByRole('region', { name: 'Cliente' })).toContainText(customer.name);
  });

  await test.step('El vendedor agrega tres unidades y abre la selección de lotes', async () => {
    await page.getByRole('combobox', { name: 'Buscar un producto' }).fill(product.name);
    await page.getByRole('option').filter({ hasText: product.name }).click();
    await page.getByLabel('Cantidad de ' + product.name).fill('3');
    await page.getByRole('button', { name: 'Confirmar venta', exact: true }).click();
  });
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'Confirmar y descontar' });
  await test.step('El vendedor asigna una unidad del primer lote y aún no puede confirmar', async () => {
    await dialog.getByLabel('Lote n.º ' + first.number + ' (3 disponibles)').fill('1');
    await expect(confirm).toBeDisabled();
  });

  await test.step('El vendedor asigna dos unidades al segundo lote y confirma la venta', async () => {
    await dialog.getByLabel('Lote n.º ' + second.number + ' (3 disponibles)').fill('2');
    await confirm.click();
    await expect(page.getByRole('region', { name: 'Venta registrada' })).toContainText('Bs 150,00');
  });

  async function expectLotStock(id: string, count: number) {
    await page.goto('/admin/lots/' + id);
    const row = page.getByRole('row').filter({ hasText: product.name });
    await expect(row.getByRole('cell').nth(1)).toHaveAccessibleName(String(count));
  }
  await test.step('El vendedor verifica cuántas unidades quedan en cada lote', async () => {
    await expectLotStock(first.id, 2);
    await expectLotStock(second.id, 1);
  });
  const lotReport = (number: number) =>
    page
      .getByRole('row')
      .filter({ has: page.getByRole('link', { name: 'Lote n.º ' + number, exact: true }) });
  await test.step('El vendedor comprueba que el reporte atribuye Bs 50 y Bs 100 a los lotes', async () => {
    await page.goto('/admin/reports');
    await expect(lotReport(first.number).getByRole('cell').first()).toHaveText('Bs 50,00');
    await expect(lotReport(second.number).getByRole('cell').first()).toHaveText('Bs 100,00');
  });

  await test.step('El vendedor busca la venta por cliente y confirma la anulación', async () => {
    await page.goto('/admin/sales');
    await page.getByRole('searchbox', { name: 'Cliente', exact: true }).fill(customer.name);
    const sale = page.getByRole('row').filter({ hasText: customer.name });
    await sale.getByRole('button', { name: 'Anular venta', exact: true }).click();
    await dialog.getByRole('button', { name: 'Anular venta', exact: true }).click();
    await expect(sale).toContainText('Anulada');
    await expect(sale.getByRole('cell', { name: 'Bs 150,00', exact: true })).toBeVisible();
  });

  await test.step('El vendedor comprueba que ambos lotes recuperan sus tres unidades', async () => {
    await expectLotStock(first.id, 3);
    await expectLotStock(second.id, 3);
  });

  await test.step('El vendedor verifica que la venta anulada deja de sumar en ambos lotes', async () => {
    await page.goto('/admin/reports');
    await expect(lotReport(first.number).getByRole('cell').first()).toHaveText('Bs 0,00');
    await expect(lotReport(second.number).getByRole('cell').first()).toHaveText('Bs 0,00');
  });

  await test.step('El cliente ve la venta anulada con su importe original en Mis pedidos', async () => {
    const customerPage = await actors.customer(customer);
    await customerPage.goto('/my-orders');
    const order = customerPage.getByRole('article').filter({ hasText: product.name });
    await expect(order).toContainText('Total Bs 150,00');
    await expect(order).toContainText('Anulada');
  });
});

test('Administrador: ajusta las existencias y no puede retirar más unidades de las disponibles', async ({
  adminPage: page,
  data,
}) => {
  const product = await data.product({ stock: 1 });
  await test.step('El administrador busca el producto en el inventario', async () => {
    await page.goto('/admin/inventory');
    await page.getByRole('searchbox', { name: 'Filtrar por nombre' }).fill(product.name);
  });
  const record = page.getByRole('row').filter({ hasText: product.name });
  const dialog = page.getByRole('dialog');
  async function adjust(quantity: number, reason: string) {
    await record.getByRole('button', { name: 'Ajustar inventario', exact: true }).click();
    await dialog.getByLabel('Tipo de ajuste').selectOption(quantity < 0 ? 'remove' : 'add');
    await dialog.getByLabel('Cantidad de unidades').fill(String(Math.abs(quantity)));
    await dialog.getByLabel('Motivo').fill(reason);
    await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  }
  await test.step('El administrador registra la entrada de dos unidades y verifica que hay tres', async () => {
    await adjust(2, 'Entrada por recuento');
    await expect(record.getByRole('cell', { name: '3', exact: true })).toBeVisible();
  });

  await test.step('El administrador retira las tres unidades y ve el producto como vendido', async () => {
    await adjust(-3, 'Retiro por recuento');
    await expect(record.getByRole('cell', { name: '0', exact: true })).toBeVisible();
    await expect(record.getByRole('cell', { name: 'Vendido', exact: true })).toBeVisible();
  });

  await test.step('El administrador intenta retirar otra unidad y el saldo sigue en cero', async () => {
    await adjust(-1, 'Intento de retiro sin existencias');
    await expect(dialog.getByRole('alert')).toHaveText('No hay suficientes unidades.');
    await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(record.getByRole('cell', { name: '0', exact: true })).toBeVisible();
  });

  await test.step('El administrador repone una unidad y el producto vuelve a estar disponible', async () => {
    await adjust(1, 'Reposición por recuento');
    await expect(record.getByRole('cell', { name: '1', exact: true })).toBeVisible();
    await expect(record.getByRole('cell', { name: 'Disponible', exact: true })).toBeVisible();
  });
});
