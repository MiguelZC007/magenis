import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';

test('records general expenses and updates lot recovery when editing or voiding expenses', async ({
  adminPage: page,
  db,
  data,
}) => {
  const day = '2026-01-15';
  const date = new Date(day);
  const product = await data.product('Lote con flete', { stock: 2 });
  const lot = await data.lot(product.id, 2, date);
  const freight = data.key + ' Flete';
  const rent = data.key + ' Alquiler';
  await db.operatingExpense.create({
    data: { id: randomUUID(), lotId: lot.id, concept: freight, date, amount: 2_000 },
  });

  await page.goto('/admin/reports');
  const from = page.getByLabel('Desde', { exact: true });
  const to = page.getByLabel('Hasta', { exact: true });
  await from.fill(day);
  await to.fill(day);
  const freightRow = page.getByRole('row').filter({ hasText: freight });
  const rentRow = page.getByRole('row').filter({ hasText: rent });
  const lotRow = page.getByRole('row').filter({
    has: page.getByRole('link', { name: 'Lote n.º ' + lot.number, exact: true }),
  });
  await expect(lotRow.getByRole('cell').last()).toHaveText('Bs 60,00');

  await page.getByRole('button', { name: 'Registrar gasto', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Fecha', { exact: true }).fill(day);
  await dialog.getByLabel('Concepto').fill(rent);
  await dialog.getByLabel('Importe (Bs)').fill('100');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(rentRow).toContainText('General');
  await expect(rentRow).toContainText('Bs 100,00');

  await freightRow.getByRole('button', { name: 'Editar', exact: true }).click();
  await dialog.getByLabel('Importe (Bs)').fill('35');
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(freightRow).toContainText('Bs 35,00');
  await expect(lotRow.getByRole('cell').last()).toHaveText('Bs 75,00');

  await to.fill('2026-01-16');
  await from.fill('2026-01-16');
  await expect(
    page.getByText('No hay compras, ventas o gastos asociados a lotes en este período.'),
  ).toBeVisible();
  await expect(freightRow).toHaveCount(0);
  await expect(rentRow).toHaveCount(0);
  await from.fill(day);
  await to.fill(day);
  await freightRow.getByRole('button', { name: 'Anular gasto', exact: true }).click();
  await dialog.getByRole('button', { name: 'Anular gasto', exact: true }).click();
  await expect(freightRow).toHaveCount(0);
  await expect(rentRow).toContainText('Bs 100,00');
  await expect(lotRow.getByRole('cell').last()).toHaveText('Bs 40,00');
});
