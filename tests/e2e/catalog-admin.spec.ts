import { fileURLToPath } from 'node:url';
import { expect, test } from './fixtures';

const sample = (name: string) =>
  fileURLToPath(new URL('../../apps/web/public/samples/' + name, import.meta.url));

test('Administrador: comparte una subcategoría entre dos categorías y modifica su asociación', async ({
  adminPage,
  data,
}) => {
  const clothes = data.key + ' Ropa';
  const shoes = data.key + ' Zapatos';
  const subcategory = data.key + ' Infantil';
  await test.step('El administrador filtra las categorías para seguir las que va a crear', async () => {
    await adminPage.goto('/admin/categories');
    await adminPage.getByRole('searchbox', { name: 'Filtrar por nombre' }).fill(data.key);
  });
  const dialog = adminPage.getByRole('dialog');
  for (const [name, label] of [
    [clothes, 'Ropa'],
    [shoes, 'Zapatos'],
  ] as const) {
    await test.step(`El administrador crea la categoría ${label} y la encuentra en el listado`, async () => {
      await adminPage.getByRole('button', { name: 'Crear categoría', exact: true }).click();
      await dialog.getByLabel('Nombre', { exact: true }).fill(name);
      await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
      await expect(adminPage.getByRole('rowheader', { name, exact: true })).toBeVisible();
    });
  }
  const subcategoryRow = adminPage.getByRole('row').filter({ hasText: subcategory });
  await test.step('El administrador crea la subcategoría Infantil para Ropa y Zapatos', async () => {
    await adminPage.getByRole('link', { name: 'Subcategorías', exact: true }).click();
    await adminPage.getByRole('searchbox', { name: 'Filtrar por nombre' }).fill(data.key);
    await adminPage.getByRole('button', { name: 'Crear subcategoría', exact: true }).click();
    await dialog.getByLabel('Nombre', { exact: true }).fill(subcategory);
    await dialog
      .getByLabel('Categorías asociadas')
      .selectOption([{ label: clothes }, { label: shoes }]);
    await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(subcategoryRow).toContainText(clothes);
    await expect(subcategoryRow).toContainText(shoes);
  });

  await test.step('El administrador deja Infantil únicamente en Zapatos', async () => {
    await subcategoryRow.getByRole('button', { name: 'Editar', exact: true }).click();
    await dialog.getByLabel('Categorías asociadas').selectOption({ label: shoes });
    await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(subcategoryRow).toContainText(shoes);
    await expect(subcategoryRow).not.toContainText(clothes);
  });
});

test('Administrador: publica un producto con galería y lo retira de la tienda desde el celular', async ({
  adminPage,
  page,
  data,
}) => {
  const name = data.key + ' Abrigo publicado';
  data.trackUploads(adminPage);
  const dialog = adminPage.getByRole('dialog');
  const row = adminPage.getByRole('row').filter({ hasText: name });
  await test.step('El administrador registra el abrigo con su categoría, precio y costo', async () => {
    await adminPage.goto('/admin/products');
    await adminPage.getByRole('searchbox', { name: 'Filtrar por nombre' }).fill(name);
    await adminPage.getByRole('button', { name: 'Crear producto', exact: true }).click();
    await dialog.getByLabel('Nombre', { exact: true }).fill(name);
    await dialog.getByRole('combobox', { name: 'Categorías' }).selectOption({ label: 'Ropa' });
    await dialog.getByLabel('Precio de venta (Bs)').fill('125');
    await dialog.getByLabel('Costo de compra (Bs)').fill('45');
  });

  await test.step('El administrador sube dos fotos, publica el abrigo y verifica el precio', async () => {
    await dialog.getByLabel('Foto de portada').setInputFiles(sample('coat.jpg'));
    await dialog.getByLabel('Fotos adicionales').setInputFiles(sample('trousers.jpg'));
    await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(row).toContainText('Bs 125,00');
  });

  const catalog = '/products?q=' + encodeURIComponent(name);
  const detail =
    await test.step('El visitante encuentra el abrigo y comprueba que carga la portada', async () => {
      await page.goto(catalog);
      await page.getByRole('heading', { name, exact: true }).click();
      await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
      await expect(page.getByText('Bs 125,00', { exact: true })).toBeVisible();
      const cover = page.getByRole('img', { name: name + ', foto 1 de 2' });
      await expect
        .poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);
      return page.url();
    });

  await test.step('El visitante abre la segunda foto de la galería', async () => {
    await page.getByRole('button', { name: name + ', foto 2 de 2' }).click();
    const second = page.getByRole('img', { name: name + ', foto 2 de 2' });
    await expect(second).toBeVisible();
    await expect
      .poll(() => second.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
  });

  await test.step('El administrador abre la ficha en el celular y comprueba que conserva la portada', async () => {
    await adminPage.setViewportSize({ width: 390, height: 844 });
    const edit = row.getByRole('button', { name: 'Editar', exact: true });
    await expect(edit).toBeInViewport();
    await edit.click();
    const save = dialog.getByRole('button', { name: 'Guardar', exact: true });
    await expect(save).toBeInViewport();
    await expect(dialog.getByRole('img', { name: 'Foto de portada' })).toBeAttached();
  });

  await test.step('El administrador desmarca Publicada y guarda el cambio', async () => {
    await dialog.getByRole('checkbox', { name: 'Publicada', exact: true }).uncheck();
    await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(dialog).toBeHidden();
  });

  await test.step('El visitante ya no encuentra el abrigo en el catálogo ni por su enlace directo', async () => {
    await page.goto(catalog);
    await expect(page.getByText('No se encontraron productos.')).toBeVisible();
    await page.goto(detail);
    await expect(page.getByRole('heading', { name: 'Página no encontrada' })).toBeVisible();
  });
});
