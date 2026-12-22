import { basename, resolve } from 'node:path';
import { expect, test } from './fixtures';

const photoFile = (path: string) =>
  resolve(
    path.startsWith('/api/media/') ? '.e2e-seed/media' : 'apps/web/public/samples',
    basename(path),
  );

test('Administrador: consulta todas las subcategorías de Ropa y vuelve a la misma fila con el teclado', async ({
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
  const dialog = adminPage.getByRole('dialog', { name: 'Categoría · Ropa' });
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
  await test.step('El administrador consulta el estado y todas las subcategorías sin entrar a editar', async () => {
    const fullText = await list.textContent();
    await more.press('Enter');
    await expect(dialog.getByText(fullText!, { exact: true })).toBeVisible();
    await expect(dialog.getByText('Habilitado')).toBeVisible();
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
  });

  await test.step('El administrador cierra con Escape y conserva el foco y el ancho de las columnas', async () => {
    await adminPage.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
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
  await test.step('El administrador abre Subcategorías y filtra el listado', async () => {
    await adminPage.getByRole('link', { name: 'Subcategorías', exact: true }).click();
    await expect(adminPage.getByRole('heading', { name: 'Subcategorías', level: 1 })).toBeVisible();
    await adminPage.getByRole('searchbox', { name: 'Filtrar por nombre' }).fill(data.key);
    await expect(adminPage.getByText('No hay resultados para estos filtros.')).toBeVisible();
  });
  await test.step('El administrador crea la subcategoría Infantil para Ropa y Zapatos', async () => {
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
    await adminPage.getByRole('link', { name: 'Crear producto', exact: true }).click();
    await expect(adminPage.getByRole('heading', { name: 'Crear producto' })).toBeVisible();
    await adminPage.getByLabel('Nombre', { exact: true }).fill(name);
    await adminPage
      .getByRole('combobox', { name: 'Categoría', exact: true })
      .selectOption({ label: 'Ropa' });
    await adminPage.getByLabel('Precio de venta (Bs)').fill('125');
    await adminPage.getByLabel('Costo de compra (Bs)').fill('45');
  });

  await test.step('El administrador sube dos fotos y comprueba la vista previa sin el costo privado', async () => {
    await adminPage
      .locator('input[type=file][multiple]')
      .setInputFiles([photoFile(source.image), photoFile(secondPhoto)]);
    const preview = adminPage.locator('.product-live');
    await expect(preview.getByRole('heading', { name })).toBeVisible();
    await expect(preview).toContainText('Bs 125,00');
    await expect(preview).not.toContainText('Bs 45,00');
    await expect(preview.locator('img')).toBeVisible();
  });

  await test.step('El administrador cancela la salida para conservar los cambios sin guardar', async () => {
    const warning = adminPage.waitForEvent('dialog');
    const cancel = adminPage.getByRole('button', { name: 'Cancelar' }).click();
    const prompt = await warning;
    await prompt.dismiss();
    await cancel;
    expect(prompt.message()).toContain('cambios sin guardar');
    await expect(adminPage.getByLabel('Nombre', { exact: true })).toHaveValue(name);
    await expect(adminPage.locator('.product-gallery li')).toHaveCount(2);
  });

  await test.step('El administrador guarda la prenda y ve el nombre separado de las dos miniaturas', async () => {
    await adminPage.getByRole('button', { name: 'Guardar producto' }).click();
    await expect(row).toContainText('Bs 125,00');
    await expect(row.getByRole('rowheader', { name, exact: true })).toBeVisible();
    await expect(row.locator('td[data-kind=preview] img')).toHaveCount(2);
    await expect(row.locator('.more-photos')).toHaveCount(0);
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

  await test.step('El administrador consulta ambas fotos y el costo en el celular sin editar la prenda', async () => {
    await adminPage.setViewportSize({ width: 390, height: 844 });
    await row.getByRole('button', { name: 'Ver más' }).click();
    await expect(dialog.getByRole('img')).toHaveCount(2);
    await expect(dialog.getByText('Bs 45,00')).toBeVisible();
    await expect(dialog.getByText('Bs 125,00')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Guardar' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await expect(adminPage.getByRole('searchbox')).toHaveValue(name);
  });

  await test.step('El administrador abre la edición en el celular y comprueba que conserva la portada', async () => {
    const edit = row.getByRole('button', { name: 'Editar', exact: true });
    await expect(edit).toBeInViewport();
    await edit.click();
    await expect(adminPage).toHaveURL(/\/products\/[^/]+\/edit(\?|$)/);
    await adminPage.reload();
    const save = adminPage.getByRole('button', { name: 'Guardar producto' });
    await expect(save).toBeInViewport();
    await expect(adminPage.getByRole('img', { name: 'Portada', exact: true })).toBeVisible();
    await expect(adminPage.getByLabel('Nombre', { exact: true })).toHaveValue(name);
    await expect
      .poll(() => adminPage.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(390);
  });

  await test.step('El administrador cambia la portada, guarda y vuelve al listado filtrado', async () => {
    await adminPage.getByRole('button', { name: 'Usar foto 2 como portada' }).click();
    await adminPage
      .locator('input[type=file][multiple]')
      .setInputFiles([photoFile('/samples/coat.jpg'), photoFile('/samples/lipstick.jpg')]);
    await adminPage.getByRole('button', { name: 'Guardar producto' }).click();
    await expect(adminPage.getByRole('searchbox')).toHaveValue(name);
    await expect(row.getByRole('button', { name: 'Editar' })).toBeVisible();
  });

  await test.step('El administrador ve tres miniaturas y abre las cuatro fotos desde el signo más en modo oscuro', async () => {
    await adminPage.emulateMedia({ colorScheme: 'dark' });
    await expect(adminPage.locator('body')).toHaveCSS('background-color', 'rgb(28, 21, 33)');
    await adminPage.setViewportSize({ width: 1280, height: 720 });
    const grid = row.locator('.product-thumbnails');
    await expect(grid.locator('img')).toHaveCount(3);
    await expect(grid).toHaveCSS('width', '59px');
    await expect(grid).toHaveCSS('height', '59px');
    await expect(grid.locator('.more-photos')).toHaveText('+');
    await grid.locator('.more-photos').click();
    const gallery = dialog.locator('.record-photos');
    await gallery.scrollIntoViewIfNeeded();
    await expect(gallery.getByRole('img')).toHaveCount(4);
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await adminPage.setViewportSize({ width: 390, height: 844 });
  });

  await test.step('El administrador oculta el producto desde la tabla y conserva sus imágenes', async () => {
    await row.getByRole('button', { name: 'Ocultar ' + name }).click();
    await expect(row).toContainText('Oculto');
    await expect(row.locator('td[data-kind=preview] img')).toHaveCount(3);
    await adminPage.getByRole('button', { name: 'Deshacer' }).click();
    await expect(row).toContainText('Publicado');
    await row.getByRole('button', { name: 'Ocultar ' + name }).click();
    await expect(row).toContainText('Oculto');
  });

  await test.step('El visitante ya no encuentra la prenda en el catálogo ni por su enlace directo', async () => {
    await page.goto(catalog);
    await expect(page.getByText('No se encontraron productos.')).toBeVisible();
    await page.goto(detail);
    await expect(page.getByRole('heading', { name: 'Página no encontrada' })).toBeVisible();
  });

  await test.step('El administrador vuelve a publicar la prenda y el visitante recupera el acceso', async () => {
    await row.getByRole('button', { name: 'Publicar ' + name }).click();
    await expect(row).toContainText('Publicado');
    await page.goto(detail);
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  });
});
