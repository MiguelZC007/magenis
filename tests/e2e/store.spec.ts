import { randomInt, randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';

test('Cliente comprador: conserva los filtros, el producto y el carrito al cambiar de idioma', async ({
  db,
  page,
}) => {
  const { name } = await db.product.findFirstOrThrow({
    where: { category: { slug: 'ropa' }, active: true, stock: { gt: 0 }, inQuotation: false },
    orderBy: { slug: 'asc' },
    select: { name: true },
  });
  const product = page.getByRole('heading', { name, exact: true });
  const query = new URLSearchParams({ category: 'ropa', q: name });
  await test.step('El cliente abre el catálogo en español y mantiene los filtros al cambiar a inglés', async () => {
    await page.goto(`/products?${query}`);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await page.getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(`/en/products?${query}`);
  });

  await test.step('El cliente abre la ficha y comprueba que carga la foto del producto', async () => {
    await product.click();
    await expect
      .poll(() =>
        page.getByRole('img', { name }).evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0);
  });

  await test.step('El cliente comprueba la disponibilidad y agrega el producto al carrito', async () => {
    await expect(page.getByText('Availability: Available', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.getByRole('status')).toHaveText('Added to cart');
  });

  await test.step('El cliente vuelve a español y encuentra el mismo producto en el carrito', async () => {
    await page.getByRole('link', { name: 'Español' }).click();
    await expect(product).toBeVisible();
    await page.getByRole('link', { name: 'Carrito', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Mi carrito' })).toBeVisible();
    await expect(product).toBeVisible();
  });

  await test.step('El cliente cambia el carrito a inglés y conserva la cantidad', async () => {
    await page.getByRole('link', { name: 'English' }).click();
    await expect(page.getByRole('heading', { name: 'My cart' })).toBeVisible();
    await expect(page.getByRole('spinbutton')).toHaveValue('1');
  });
});

test('Administrador: inicia sesión y navega por el panel en inglés desde escritorio y celular', async ({
  page,
}) => {
  await test.step('El visitante abre Administración y ve el formulario de acceso sin el carrito de la tienda', async () => {
    await page.goto('/products');
    await page.getByRole('contentinfo').getByRole('link', { name: 'Administración' }).click();
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'Magenis Store Administración' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Carrito', exact: true })).toHaveCount(0);
    await expect(page.getByRole('contentinfo')).toHaveCount(0);
  });

  await test.step('El administrador ingresa con correo y contraseña', async () => {
    await page.getByLabel('Correo electrónico').fill(process.env.TEST_ADMIN_EMAIL!);
    await page.getByLabel('Contraseña').fill(process.env.TEST_ADMIN_PASSWORD!);
    await page.getByRole('button', { name: 'Ingresar al panel' }).click();
    await expect(page).toHaveURL(/\/admin$/);
  });

  await test.step('El administrador vuelve desde la tienda sin iniciar sesión otra vez', async () => {
    await page.goto('/products');
    await page.getByRole('contentinfo').getByRole('link', { name: 'Administración' }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('heading', { name: 'Inicio' })).toBeVisible();
  });

  await test.step('El administrador cambia el inicio del panel a inglés', async () => {
    await page.getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(/\/en\/admin$/);
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'Magenis Store Administration' }),
    ).toBeVisible();
    await expect(page.getByRole('contentinfo')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();
  });
  const sidebar = page.getByRole('complementary', { name: 'Administration' });
  const sections = sidebar.getByRole('navigation');
  const categories = sections.getByRole('link', { name: 'Categories', exact: true });
  await test.step('El administrador contrae el menú y conserva los accesos por icono', async () => {
    await sidebar.getByRole('button', { name: 'Close menu' }).click();
    await expect(sidebar.getByRole('button', { name: 'Open menu' })).toBeVisible();
    await expect(sections.getByRole('link')).toHaveCount(14);
    await expect(sections.locator('svg')).toHaveCount(14);
    await expect(sections.getByRole('link', { name: 'Discounts', exact: true })).toBeVisible();
    await expect(sections.getByRole('link', { name: 'Checkout', exact: true })).toBeVisible();
    await expect(sections.getByRole('link', { name: 'Lots', exact: true })).toBeVisible();
    await expect(sections.getByRole('link', { name: 'Reports', exact: true })).toBeVisible();
    await expect(categories).toHaveText('');
  });

  await test.step('El administrador abre Categorías desde el menú contraído', async () => {
    await categories.click();
    await expect(categories).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'Categories' })).toBeVisible();
    await expect(sidebar.getByRole('button', { name: 'Open menu' })).toBeVisible();
  });

  await test.step('El administrador abre Inventario en el celular y el menú se cierra', async () => {
    await page.setViewportSize({ width: 390, height: 780 });
    await sidebar.getByRole('button', { name: 'Open menu' }).click();
    await expect(categories).toHaveText('Categories');
    await sections.getByRole('link', { name: 'Inventory' }).click();
    await expect(page.getByRole('heading', { name: 'Inventory' })).toBeVisible();
    await expect(sidebar.getByRole('button', { name: 'Open menu' })).toBeVisible();
  });
});

test('Cliente comprador: envía una cotización y ve la aprobación del vendedor en Mis pedidos', async ({
  db,
  data,
  page,
  adminPage: panel,
}) => {
  const product = await data.product({ stock: 1 });
  const phone = '7' + randomInt(1000000, 9999999);
  const customerName = `${data.key} Cliente`;
  await test.step('El cliente agrega el producto al carrito e intenta cotizar sin una cuenta', async () => {
    await page.goto('/products/' + product.slug);
    await page.getByRole('button', { name: 'Agregar al carrito' }).click();
    await page.getByRole('link', { name: 'Ver carrito' }).click();
    await page.getByRole('button', { name: 'Enviar cotización' }).click();
  });

  await test.step('El cliente crea su cuenta con nombre, celular y contraseña', async () => {
    await page.getByRole('link', { name: 'Registrarme' }).click();
    await expect(page.getByRole('heading', { name: 'Crear cuenta' })).toBeVisible();
    await page.getByLabel('Número de celular').fill(phone);
    await page.getByLabel('Nombre', { exact: true }).fill(customerName);
    await page.getByLabel('Contraseña').fill('Test-password-' + phone);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
  });

  await test.step('El cliente envía la cotización y la ve pendiente', async () => {
    await page.getByRole('button', { name: 'Enviar cotización' }).click();
    await expect(page.getByText(/Pendiente/)).toBeVisible();
  });

  await test.step('El vendedor localiza y aprueba la cotización desde el panel en inglés', async () => {
    await panel.goto('/en/admin');
    await panel.getByRole('link', { name: 'Quotations', exact: true }).click();
    const quote = panel.getByRole('row').filter({ hasText: customerName });
    await quote.getByRole('button', { name: 'Approve quotation' }).click();
    await expect(quote).toContainText('Approved');
  });

  // Una segunda cotización permite probar el rechazo sin modificar la venta aprobada.
  const customer = await db.account.findUniqueOrThrow({ where: { phone: '+591' + phone } });
  await db.quotation.create({
    data: {
      customerId: customer.id,
      requestId: randomUUID(),
      lines: {
        create: {
          productId: product.id,
          name: 'Rejection fixture',
          price: product.price,
          quantity: 1,
        },
      },
    },
  });
  const pending = panel.getByRole('row').filter({ hasText: 'Rejection fixture' });
  await test.step('El vendedor filtra las pendientes y rechaza la segunda cotización', async () => {
    await panel.getByRole('combobox', { name: /^Status/ }).selectOption('PENDING');
    await pending.getByRole('button', { name: 'Reject quotation' }).click();
    await panel.getByRole('dialog').getByRole('button', { name: 'Reject quotation' }).click();
    await expect(pending).toHaveCount(0);
  });

  await test.step('El vendedor encuentra la segunda cotización entre las rechazadas', async () => {
    await panel.getByRole('combobox', { name: /^Status/ }).selectOption('REJECTED');
    await expect(pending).toContainText('Rejected');
  });

  await test.step('El cliente actualiza Mis pedidos y ve la primera cotización aprobada', async () => {
    await page.reload();
    await expect(page.getByRole('article')).toHaveCount(2);
    await page.getByRole('button', { name: 'Aprobadas' }).click();
    const order = page.getByRole('article');
    await expect(order).toHaveCount(1);
    await expect(order.getByText('Aprobada')).toBeVisible();
    await expect(order.getByRole('img', { name: product.name })).toBeVisible();
  });

  await test.step('El cliente abre el recibo de la cotización aprobada y puede imprimirlo', async () => {
    await page.getByRole('button', { name: 'Ver detalle' }).click();
    const receipt = page.getByRole('dialog');
    await expect(receipt).toContainText(product.name);
    await expect(receipt).toContainText('¡Tu cotización fue aprobada!');
    await expect(receipt.getByRole('button', { name: 'Imprimir' })).toBeVisible();
    await receipt.getByRole('button', { name: 'Cerrar' }).click();
  });

  await test.step('El cliente intenta abrir el panel y se le solicita acceso administrativo', async () => {
    await page.getByRole('contentinfo').getByRole('link', { name: 'Administración' }).click();
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
  });
});

test('Visitante: ve rotar las fotos del catálogo y controla la galería con movimiento reducido', async ({
  clothes,
  data,
  page,
}) => {
  const firstPage = clothes.slice(0, 20);
  const single = firstPage.find((item) => !item.additionalImages.length);
  // La semilla mínima de CI solo incluye portadas.
  const gallery =
    firstPage.find((item) => item.additionalImages.length) ??
    (await data.product({ additionalImages: [clothes[1]!.image] }));
  if (!single) throw Error('Falta una prenda con foto única en la primera página.');
  const cardFor = (name: string) =>
    page.getByRole('article').filter({
      has: page.getByRole('heading', { name, exact: true }),
    });
  const card = cardFor(gallery.name);
  const photo = card.getByRole('img', { name: gallery.name, exact: true });
  const expectPhoto = (path: string) =>
    expect
      .poll(
        () =>
          photo.evaluate((img: HTMLImageElement) => {
            if (!img.naturalWidth) return null;
            const url = new URL(img.currentSrc);
            return url.searchParams.get('url') ?? url.pathname;
          }),
        { timeout: 7000 },
      )
      .toBe(path);

  await test.step('El visitante compara una galería con un producto de una sola foto', async () => {
    await page.goto('/categories/ropa#catalog-results');
    await expect(card.locator('img')).toHaveCount(1);
    await expectPhoto(gallery.image);
    const singleCard = cardFor(single.name);
    await expect(singleCard).toBeVisible();
    await expect(singleCard.getByRole('button', { name: /imagen/i })).toHaveCount(0);
  });

  await test.step('El visitante pasa el cursor sobre la galería y ve alternar las fotos', async () => {
    await card.hover();
    await expect(card.locator('.photo-progress')).toBeVisible();
    for (const path of gallery.additionalImages) await expectPhoto(path);
    await expectPhoto(gallery.image);
  });

  await test.step('El visitante retira el cursor y desaparece el indicador de rotación', async () => {
    await page.mouse.move(0, 0);
    await expect(card.locator('.photo-progress')).toHaveCount(0);
  });

  await test.step('Con movimiento reducido, el visitante cambia de foto con el ratón y el teclado', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await card.hover();
    await expect(card.locator('.photo-progress')).toHaveCount(0);
    await card.getByRole('button', { name: /Imagen anterior/ }).click();
    await expectPhoto(gallery.additionalImages.at(-1)!);
    await card.getByRole('button', { name: /Imagen siguiente/ }).press('Enter');
    await expectPhoto(gallery.image);
  });
});

test('Visitante: carga el catálogo por bloques, recupera una página fallida y cambia de categoría', async ({
  clothes,
  data,
  db,
  page,
  baseURL,
}) => {
  const total = clothes.length > 40 ? clothes.length : 45;
  let failLastPage = true;
  // Completar la tercera página solo si la semilla es pequeña.
  if (total > clothes.length) {
    const source = clothes[0]!;
    await db.product.createMany({
      data: Array.from({ length: total - clothes.length }, (_, i) => ({
        slug: `${data.key}-${i}`,
        name: `${data.key} ${source.name} ${i}`,
        categoryId: source.categoryId,
        price: source.price,
        cost: source.cost,
        image: source.image,
      })),
    });
  }
  const lastPage = Math.ceil(total / 20);
  const beforeRetry = (lastPage - 1) * 20;
  await page.route('**/api/products?*', async (route) => {
    const url = new URL(route.request().url());
    if (failLastPage && url.searchParams.get('page') === String(lastPage)) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'INTERNAL_ERROR' }),
      });
    } else await route.continue();
  });
  await test.step('La segunda página incluye 20 productos y su enlace canónico en el HTML inicial', async () => {
    const secondPage = await page.request.get('/products?category=ropa&page=2');
    const html = await secondPage.text();
    expect(secondPage.status()).toBe(200);
    expect(html.match(/class="product"/g)).toHaveLength(20);
    expect(html).toContain(`rel="canonical" href="${baseURL}/products?page=2"`);
  });
  const cards = page.locator('.catalog-list .product');
  await test.step('El visitante encuentra los primeros 20 productos y el enlace al siguiente bloque', async () => {
    await page.goto('/products?category=ropa#catalog-results');
    await expect(cards).toHaveCount(20);
    await expect(cards.first()).toContainText(clothes[0]!.name);
    await expect(page.getByRole('link', { name: 'Cargar más productos' })).toHaveAttribute(
      'href',
      /page=2/,
    );
  });

  await test.step('El visitante se desplaza al final y carga bloques de 20 productos', async () => {
    for (let count = 40; count <= beforeRetry; count += 20) {
      await page.locator('.catalog-pagination').scrollIntoViewIfNeeded();
      await expect(cards).toHaveCount(count);
    }
  });

  await test.step('El visitante conserva los productos cuando falla la última página', async () => {
    await page.locator('.catalog-pagination').scrollIntoViewIfNeeded();
    await expect(page.locator('.catalog-pagination').getByRole('alert')).toContainText(
      'No se pudieron cargar',
    );
    await expect(cards).toHaveCount(beforeRetry);
  });

  await test.step(`El visitante reintenta la carga y completa los ${total} resultados`, async () => {
    failLastPage = false;
    await page.getByRole('link', { name: 'Volver a intentar' }).click();
    await expect(cards).toHaveCount(total);
    await expect(page.getByRole('link', { name: 'Cargar más productos' })).toHaveCount(0);
    await expect(page.getByRole('status')).toContainText(`${total} de ${total}`);
  });

  await test.step('El visitante cambia a Maquillaje y ve productos de esa categoría', async () => {
    await page.getByRole('combobox', { name: 'Categoría', exact: true }).selectOption('maquillaje');
    await expect(cards.first()).toContainText('Maquillaje');
  });

  await test.step('El visitante vuelve a Ropa y el catálogo empieza en la primera página', async () => {
    await page.getByRole('combobox', { name: 'Categoría', exact: true }).selectOption('ropa');
    await expect(cards).toHaveCount(20);
    await expect(cards.first()).toContainText(clothes[0]!.name);
    await expect(page).not.toHaveURL(/[?&]page=/);
  });

  await test.step('El visitante ve el estado vacío al buscar una prenda inexistente', async () => {
    const search = page.getByRole('searchbox');
    await search.fill('Prenda inexistente');
    await search.press('Enter');
    await expect(cards).toHaveCount(0);
    await expect(page.getByText('No se encontraron productos.', { exact: true })).toBeVisible();
  });
});

test('Administrador: filtra categorías de todo el catálogo y cambia las filas por página', async ({
  db,
  data,
  clothes,
  adminPage: page,
}) => {
  const prefix = data.key;
  try {
    // El producto pertenece a la última categoría, fuera de las dos primeras páginas.
    await db.category.createMany({
      data: Array.from({ length: 23 }, (_, index) => ({
        name: prefix + '-' + String(index).padStart(2, '0'),
        slug: prefix + '-' + index,
      })),
    });
    const category = await db.category.findUniqueOrThrow({ where: { slug: prefix + '-22' } });
    const subcategory = await db.subcategory.create({
      data: { name: prefix, categories: { connect: { id: category.id } } },
    });
    const product = await db.product.create({
      data: {
        name: `${prefix} ${clothes[0]!.name}`,
        slug: prefix,
        image: clothes[0]!.image,
        price: 100,
        cost: 20,
        categoryId: category.id,
        subcategories: { connect: { id: subcategory.id } },
      },
    });
    const table = page.getByRole('table');
    await test.step('El administrador busca las 23 categorías y ve las primeras diez', async () => {
      await page.goto('/en/admin');
      await page.getByRole('link', { name: 'Categories', exact: true }).click();
      await expect(table).toBeVisible();
      await page.getByRole('searchbox', { name: 'Filter by name' }).fill(prefix);
      await expect(table.getByRole('row').filter({ hasText: prefix })).toHaveCount(10);
      await expect(page.getByText('1–10 of 23')).toBeVisible();
    });

    await test.step('El administrador avanza hasta la última página y encuentra tres categorías', async () => {
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(page.getByText('11–20 of 23')).toBeVisible();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(page.getByText('21–23 of 23')).toBeVisible();
      await expect(table.getByRole('row').filter({ hasText: prefix })).toHaveCount(3);
    });

    await test.step('El administrador elige 25 filas y ve todas las categorías en una página', async () => {
      await page.getByLabel('Rows per page').selectOption('25');
      await expect(page.getByText('1–23 of 23')).toBeVisible();
    });

    await test.step('El administrador busca la última categoría por su nombre completo', async () => {
      await page.getByLabel('Filter by name').fill(prefix + '-22');
      await expect(page.getByText('1–1 of 1')).toBeVisible();
      await expect(table.getByRole('row').filter({ hasText: prefix })).toHaveCount(1);
    });

    await test.step('El administrador abre el producto y verifica su categoría y subcategoría', async () => {
      await page.getByRole('link', { name: 'Products', exact: true }).click();
      await expect(table).toBeVisible();
      await page.getByRole('searchbox', { name: 'Filter by name' }).fill(product.name);
      await page
        .getByRole('row')
        .filter({ hasText: product.name })
        .getByRole('button', { name: 'Edit' })
        .click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.locator('select[name="category"]')).toHaveValue(category.id);
      await expect(dialog.locator('select[name="subcategories"]')).toHaveValues([subcategory.id]);
    });
  } finally {
    await db.product.deleteMany({ where: { slug: prefix } });
    await db.subcategory.deleteMany({ where: { name: prefix } });
    await db.category.deleteMany({ where: { slug: { startsWith: prefix } } });
  }
});
