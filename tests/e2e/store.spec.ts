import { randomInt, randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';

test('Cliente comprador: conserva los filtros, el producto y el carrito al cambiar de idioma', async ({
  page,
}) => {
  await test.step('El cliente abre el catálogo en español y mantiene los filtros al cambiar a inglés', async () => {
    await page.goto('/products?category=ropa&q=abrigo');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await page.getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(/\/en\/products\?category=ropa&q=abrigo/);
  });

  await test.step('El cliente comprueba la disponibilidad del abrigo y lo agrega al carrito', async () => {
    await page.getByRole('heading', { name: 'Abrigo clásico' }).click();
    await expect(page.getByText('Availability: Available', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Add to cart' }).click();
    await expect(page.getByRole('status')).toHaveText('Added to cart');
  });

  await test.step('El cliente vuelve a español y encuentra el mismo abrigo en el carrito', async () => {
    await page.getByRole('link', { name: 'Español' }).click();
    await expect(page.getByRole('heading', { name: 'Abrigo clásico' })).toBeVisible();
    await page.getByRole('link', { name: 'Carrito', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Mi carrito' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Abrigo clásico' })).toBeVisible();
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
    await expect(sections.getByRole('link')).toHaveCount(13);
    await expect(sections.locator('svg')).toHaveCount(13);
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
  page,
  adminPage: panel,
}) => {
  const slug = 'e2e-' + randomUUID();
  const category = await db.category.findUniqueOrThrow({ where: { name: 'Ropa' } });
  const product = await db.product.create({
    data: {
      slug,
      categoryId: category.id,
      name: slug,
      image: '/samples/coat.jpg',
      stock: 1,
      price: 32000,
      cost: 16000,
    },
  });
  const phone = '7' + randomInt(1000000, 9999999);
  try {
    await test.step('El cliente agrega el producto al carrito e intenta cotizar sin una cuenta', async () => {
      await page.goto('/products/' + slug);
      await page.getByRole('button', { name: 'Agregar al carrito' }).click();
      await page.getByRole('link', { name: 'Ver carrito' }).click();
      await page.getByRole('button', { name: 'Enviar cotización' }).click();
    });

    await test.step('El cliente crea su cuenta con nombre, celular y contraseña', async () => {
      await page.getByRole('link', { name: 'Registrarme' }).click();
      await expect(page.getByRole('heading', { name: 'Crear cuenta' })).toBeVisible();
      await page.getByLabel('Número de celular').fill(phone);
      await page.getByLabel('Nombre', { exact: true }).fill('Test ' + phone);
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
      const quote = panel.getByRole('row').filter({ hasText: 'Test ' + phone });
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
      await expect(page.getByText(/Aprobada/)).toBeVisible();
    });

    await test.step('El cliente intenta abrir el panel y se le solicita acceso administrativo', async () => {
      await page.getByRole('contentinfo').getByRole('link', { name: 'Administración' }).click();
      await expect(page).toHaveURL(/\/admin\/sign-in$/);
    });
  } finally {
    const account = await db.account.findFirst({
      where: { phone: '+591' + phone, name: 'Test ' + phone },
    });
    if (account) {
      await db.sale.deleteMany({ where: { quotation: { customerId: account.id } } });
      await db.quoteLine.deleteMany({ where: { quotation: { customerId: account.id } } });
      await db.quotation.deleteMany({ where: { customerId: account.id } });
      await db.refreshSession.deleteMany({ where: { accountId: account.id } });
      await db.account.delete({ where: { id: account.id } });
    }
    await db.product.delete({ where: { id: product.id } });
  }
});

test('Visitante: ve rotar las fotos del catálogo y controla la galería con movimiento reducido', async ({
  db,
  page,
}) => {
  const slug = 'gallery-' + randomUUID();
  try {
    const category = await db.category.findUniqueOrThrow({ where: { name: 'Ropa' } });
    await db.product.create({
      data: {
        name: slug,
        slug,
        categoryId: category.id,
        price: 1000,
        cost: 500,
        image: '/samples/coat.jpg',
        additionalImages: ['/samples/trousers.jpg'],
      },
    });
    const card = page
      .locator('.product')
      .filter({ has: page.getByRole('heading', { name: slug, exact: true }) });
    const photo = card.locator('.product-media img').first();
    await test.step('El visitante compara una galería con un producto de una sola foto', async () => {
      await page.goto('/products#catalog-results');
      await expect(card.locator('img')).toHaveCount(1);
      await expect(
        page
          .locator('.product')
          .filter({ hasText: 'Abrigo clásico' })
          .getByRole('button', { name: /imagen/i }),
      ).toHaveCount(0);
    });

    await test.step('El visitante pasa el cursor sobre la galería y ve alternar las fotos', async () => {
      await card.hover();
      await expect(card.locator('.photo-progress')).toBeVisible();
      await expect(photo).toHaveAttribute('src', /trousers/, { timeout: 7000 });
      await expect(photo).toHaveAttribute('src', /coat/, { timeout: 7000 });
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
      await expect(photo).toHaveAttribute('src', /trousers/);
      await card.getByRole('button', { name: /Imagen siguiente/ }).press('Enter');
      await expect(photo).toHaveAttribute('src', /coat/);
    });
  } finally {
    await db.product.deleteMany({ where: { slug } });
  }
});

test('Visitante: carga el catálogo por bloques, recupera una página fallida y cambia de categoría', async ({
  db,
  page,
}) => {
  const key = 'pagination-' + randomUUID();
  let failLastPage = true;
  try {
    const category = await db.category.findUniqueOrThrow({ where: { name: 'Ropa' } });
    await db.product.createMany({
      data: Array.from({ length: 45 }, (_, i) => ({
        slug: key + '-' + i,
        name: key + '-' + String(i).padStart(2, '0'),
        categoryId: category.id,
        price: (i + 1) * 100,
        cost: 10,
        image: '/samples/coat.jpg',
      })),
    });
    // Los 45 productos ocupan tres páginas. Solo falla la última hasta el reintento.
    await page.route('**/api/products?*', async (route) => {
      const url = new URL(route.request().url());
      if (failLastPage && url.searchParams.get('page') === '3') {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ code: 'INTERNAL_ERROR' }),
        });
      } else await route.continue();
    });
    await test.step('La segunda página incluye 20 productos y su enlace canónico en el HTML inicial', async () => {
      const secondPage = await page.request.get('/products?q=' + key + '&page=2');
      const html = await secondPage.text();
      expect(secondPage.status()).toBe(200);
      expect(html.match(/class="product"/g)).toHaveLength(20);
      expect(html).toContain('rel="canonical" href="http://localhost:3411/products?page=2"');
    });
    const cards = page.locator('.catalog-list .product');
    await test.step('El visitante encuentra los primeros 20 productos y el enlace al siguiente bloque', async () => {
      await page.goto('/products?q=' + key + '#catalog-results');
      await expect(cards).toHaveCount(20);
      await expect(page.getByRole('link', { name: 'Cargar más productos' })).toHaveAttribute(
        'href',
        /page=2/,
      );
    });

    await test.step('El visitante se desplaza al final y carga otros 20 productos', async () => {
      await page.locator('.catalog-pagination').scrollIntoViewIfNeeded();
      await expect(cards).toHaveCount(40);
    });

    await test.step('El visitante conserva los 40 productos cuando falla la tercera página', async () => {
      await page.locator('.catalog-pagination').scrollIntoViewIfNeeded();
      await expect(page.locator('.catalog-pagination').getByRole('alert')).toContainText(
        'No se pudieron cargar',
      );
      await expect(cards).toHaveCount(40);
    });

    await test.step('El visitante reintenta la carga y completa los 45 resultados', async () => {
      failLastPage = false;
      await page.getByRole('link', { name: 'Volver a intentar' }).click();
      await expect(cards).toHaveCount(45);
      await expect(page.getByRole('link', { name: 'Cargar más productos' })).toHaveCount(0);
      await expect(page.getByRole('status')).toContainText('45 de 45');
    });

    await test.step('El visitante filtra por Maquillaje y ve que no hay coincidencias', async () => {
      await page
        .getByRole('combobox', { name: 'Categoría', exact: true })
        .selectOption('maquillaje');
      await expect(cards).toHaveCount(0);
      await expect(page.getByText('No se encontraron productos.', { exact: true })).toBeVisible();
    });

    await test.step('El visitante vuelve a Ropa y el catálogo empieza en la primera página', async () => {
      await page.getByRole('combobox', { name: 'Categoría', exact: true }).selectOption('ropa');
      await expect(cards).toHaveCount(20);
      await expect(page).not.toHaveURL(/[?&]page=/);
    });
  } finally {
    await db.product.deleteMany({ where: { slug: { startsWith: key } } });
  }
});

test('Administrador: filtra categorías de todo el catálogo y cambia las filas por página', async ({
  db,
  adminPage: page,
}) => {
  const prefix = 'admin-page-' + randomUUID();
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
        name: prefix,
        slug: prefix,
        image: '/samples/coat.jpg',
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
