import { basename, resolve } from 'node:path';
import { expect, test } from './fixtures';

const photoFile = (path: string) =>
  resolve(
    path.startsWith('/api/media/') ? '.e2e-seed/media' : 'apps/web/public/samples',
    basename(path),
  );

test('Administrador: despliega las subcategorías de Ropa sin perder de vista el estado ni las acciones', async ({
  adminPage,
  db,
  data,
}) => {
  const ropa = await db.category.findUniqueOrThrow({
    where: { slug: 'ropa' },
    include: { subcategories: true },
  });
  // La semilla mínima de otros entornos no trae subcategorías.
  if (!ropa.subcategories.length) {
    await db.category.update({
      where: { id: ropa.id },
      data: {
        subcategories: {
          create: Array.from({ length: 20 }, (_, i) => ({ name: `${data.key} Prenda ${i}` })),
        },
      },
    });
  }
  const row = adminPage.getByRole('row').filter({
    has: adminPage.getByRole('rowheader', { name: 'Ropa', exact: true }),
  });
  const more = row.getByRole('button', { name: 'Ver más' });
  const less = row.getByRole('button', { name: 'Ver menos' });
  const edit = row.getByRole('button', { name: 'Editar' });
  const list = row.locator('[data-kind="detail"] .admin-cell-text');
  const widths = () => row.evaluate((tr) => Array.from(tr.children, (cell) => cell.clientWidth));

  await test.step('El administrador ve la lista resumida y puede editar la categoría', async () => {
    await adminPage.goto('/admin/categories');
    await expect(more).toBeVisible();
    await expect(row.getByText('Habilitado', { exact: true })).toBeInViewport();
    await expect(edit).toBeInViewport();
    expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  });

  const initialWidths = await widths();
  await test.step('El administrador despliega la lista completa sin cambiar el ancho de las columnas', async () => {
    await more.press('Enter');
    await expect(less).toBeFocused();
    expect(await list.evaluate((el) => el.scrollHeight === el.clientHeight)).toBe(true);
    expect(await widths()).toEqual(initialWidths);
  });

  await test.step('El administrador vuelve a resumir la lista con el teclado y conserva el foco', async () => {
    await less.press('Enter');
    await expect(more).toBeFocused();
    expect(await widths()).toEqual(initialWidths);
  });
});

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
  clothes,
  page,
  data,
}) => {
  const source = clothes[0]!;
  const name = `${data.key} ${source.name}`;
  const secondPhoto = source.additionalImages[0] ?? clothes[1]!.image;
  data.trackUploads(adminPage);
  const dialog = adminPage.getByRole('dialog');
  const row = adminPage.getByRole('row').filter({ hasText: name });
  await test.step('El administrador registra la prenda con su categoría, precio y costo', async () => {
    await adminPage.goto('/admin/products');
    await adminPage.getByRole('searchbox', { name: 'Filtrar por nombre' }).fill(name);
    await adminPage.getByRole('button', { name: 'Crear producto', exact: true }).click();
    await dialog.getByLabel('Nombre', { exact: true }).fill(name);
    await dialog.getByRole('combobox', { name: 'Categorías' }).selectOption({ label: 'Ropa' });
    await dialog.getByLabel('Precio de venta (Bs)').fill('125');
    await dialog.getByLabel('Costo de compra (Bs)').fill('45');
  });

  await test.step('El administrador sube dos fotos, publica la prenda y verifica el precio', async () => {
    await dialog.getByLabel('Foto de portada').setInputFiles(photoFile(source.image));
    await dialog.getByLabel('Fotos adicionales').setInputFiles(photoFile(secondPhoto));
    await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(row).toContainText('Bs 125,00');
  });

  const catalog = '/products?q=' + encodeURIComponent(name);
  const detail =
    await test.step('El visitante encuentra la prenda y comprueba que carga la portada', async () => {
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

  await test.step('El visitante ya no encuentra la prenda en el catálogo ni por su enlace directo', async () => {
    await page.goto(catalog);
    await expect(page.getByText('No se encontraron productos.')).toBeVisible();
    await page.goto(detail);
    await expect(page.getByRole('heading', { name: 'Página no encontrada' })).toBeVisible();
  });
});
