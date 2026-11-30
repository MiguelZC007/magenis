import { fileURLToPath } from 'node:url';
import { expect, test } from './fixtures';

const sample = (name: string) =>
  fileURLToPath(new URL('../../apps/web/public/samples/' + name, import.meta.url));

test('creates categories and edits a reusable subcategory association', async ({
  adminPage,
  data,
}) => {
  const clothes = data.key + ' Ropa';
  const shoes = data.key + ' Zapatos';
  const subcategory = data.key + ' Infantil';
  await adminPage.goto('/admin/categories');
  await adminPage.getByRole('searchbox', { name: 'Filtrar por nombre' }).fill(data.key);
  const dialog = adminPage.getByRole('dialog');
  for (const name of [clothes, shoes]) {
    await adminPage.getByRole('button', { name: 'Crear', exact: true }).click();
    await dialog.getByLabel('Nombre', { exact: true }).fill(name);
    await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(adminPage.getByRole('cell', { name, exact: true })).toBeVisible();
  }
  await adminPage.getByRole('link', { name: 'Subcategorías', exact: true }).click();
  await adminPage.getByRole('searchbox', { name: 'Filtrar por nombre' }).fill(data.key);
  await adminPage.getByRole('button', { name: 'Crear', exact: true }).click();
  await dialog.getByLabel('Nombre', { exact: true }).fill(subcategory);
  await dialog
    .getByLabel('Categorías asociadas')
    .selectOption([{ label: clothes }, { label: shoes }]);
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  const subcategoryRow = adminPage.getByRole('row').filter({ hasText: subcategory });
  await expect(subcategoryRow).toContainText(clothes);
  await expect(subcategoryRow).toContainText(shoes);
  await subcategoryRow.getByRole('button', { name: 'Editar', exact: true }).click();
  await dialog.getByLabel('Categorías asociadas').selectOption({ label: shoes });
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(subcategoryRow).toContainText(shoes);
  await expect(subcategoryRow).not.toContainText(clothes);
});

test('publishes and unpublishes a product with gallery images uploaded to MinIO', async ({
  adminPage,
  page,
  data,
}) => {
  const name = data.key + ' Abrigo publicado';
  data.trackUploads(adminPage);
  await adminPage.goto('/admin/products');
  await adminPage.getByRole('searchbox', { name: 'Filtrar por nombre' }).fill(name);
  await adminPage.getByRole('button', { name: 'Crear', exact: true }).click();
  const dialog = adminPage.getByRole('dialog');
  await dialog.getByLabel('Nombre', { exact: true }).fill(name);
  await dialog.getByRole('combobox', { name: 'Categorías' }).selectOption({ label: 'Ropa' });
  await dialog.getByLabel('Precio de venta (Bs)').fill('125');
  await dialog.getByLabel('Costo de compra (Bs)').fill('45');
  await dialog.getByLabel('Foto de portada').setInputFiles(sample('coat.jpg'));
  await dialog.getByLabel('Fotos adicionales').setInputFiles(sample('trousers.jpg'));
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  const row = adminPage.getByRole('row').filter({ hasText: name });
  await expect(row).toContainText('Bs 125,00');

  const catalog = '/products?q=' + encodeURIComponent(name);
  await page.goto(catalog);
  await page.getByRole('heading', { name, exact: true }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await expect(page.getByText('Bs 125,00', { exact: true })).toBeVisible();
  const cover = page.getByRole('img', { name: name + ', foto 1 de 2' });
  await expect
    .poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  await page.getByRole('button', { name: name + ', foto 2 de 2' }).click();
  const second = page.getByRole('img', { name: name + ', foto 2 de 2' });
  await expect(second).toBeVisible();
  await expect
    .poll(() => second.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  const detail = page.url();

  await row.getByRole('button', { name: 'Editar', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Habilitado', exact: true }).uncheck();
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.goto(catalog);
  await expect(page.getByText('No se encontraron productos.')).toBeVisible();
  await page.goto(detail);
  await expect(page.getByRole('heading', { name: 'Página no encontrada' })).toBeVisible();
});
