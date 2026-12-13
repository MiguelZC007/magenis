import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';

test('Administrador: registra un gasto general y verifica cómo el flete afecta la recuperación del lote', async ({
  adminPage: page,
  db,
  data,
}) => {
  const day = '2026-01-15';
  const date = new Date(day);
  const product = await data.product({ stock: 2 });
  const lot = await data.lot(product.id, 2, date);
  const freight = data.key + ' Flete';
  const rent = data.key + ' Alquiler';
  await db.operatingExpense.create({
    data: { id: randomUUID(), lotId: lot.id, concept: freight, date, amount: 2_000 },
  });

  // El lote cuesta Bs 40 y el flete inicial suma Bs 20 al importe por recuperar.
  const from = page.getByLabel('Desde', { exact: true });
  const to = page.getByLabel('Hasta', { exact: true });
  const freightRow = page.getByRole('row').filter({ hasText: freight });
  const rentRow = page.getByRole('row').filter({ hasText: rent });
  const lotRow = page.getByRole('row').filter({
    has: page.getByRole('link', { name: 'Lote n.º ' + lot.number, exact: true }),
  });
  const dialog = page.getByRole('dialog');
  await test.step('El administrador filtra el reporte por fecha y comprueba el saldo inicial del lote', async () => {
    await page.goto('/admin/reports');
    await from.fill(day);
    await to.fill(day);
    await lotRow.getByRole('button', { name: 'Ver más' }).click();
    await expect(dialog.getByText('Por recuperar').locator('..')).toContainText('Bs 60,00');
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
  });

  await test.step('El administrador registra el alquiler como gasto general sin asociarlo al lote', async () => {
    await page.getByRole('button', { name: 'Registrar gasto', exact: true }).click();
    await dialog.getByLabel('Fecha', { exact: true }).fill(day);
    await dialog.getByLabel('Concepto').fill(rent);
    await dialog.getByLabel('Importe (Bs)').fill('100');
    await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(rentRow).toContainText('General');
    await expect(rentRow).toContainText('Bs 100,00');
  });

  await test.step('El administrador sube el flete a Bs 35 y comprueba que faltan Bs 75 por recuperar', async () => {
    await freightRow.getByRole('button', { name: 'Editar', exact: true }).click();
    await dialog.getByLabel('Importe (Bs)').fill('35');
    await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(freightRow).toContainText('Bs 35,00');
    await lotRow.getByRole('button', { name: 'Ver más' }).click();
    await expect(dialog.getByText('Por recuperar').locator('..')).toContainText('Bs 75,00');
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
  });

  await test.step('El administrador selecciona otro día y deja de ver los gastos anteriores', async () => {
    await to.fill('2026-01-16');
    await from.fill('2026-01-16');
    await expect(
      page.getByText('No hay compras, ventas o gastos asociados a lotes en este período.'),
    ).toBeVisible();
    await expect(freightRow).toHaveCount(0);
    await expect(rentRow).toHaveCount(0);
  });

  await test.step('El administrador vuelve al día original y anula solo el flete', async () => {
    await from.fill(day);
    await to.fill(day);
    await freightRow.getByRole('button', { name: 'Anular gasto', exact: true }).click();
    await dialog.getByRole('button', { name: 'Anular gasto', exact: true }).click();
    await expect(freightRow).toHaveCount(0);
    await expect(rentRow).toContainText('Bs 100,00');
    await lotRow.getByRole('button', { name: 'Ver más' }).click();
    await expect(dialog.getByText('Por recuperar').locator('..')).toContainText('Bs 40,00');
  });
});
