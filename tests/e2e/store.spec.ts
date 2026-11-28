import { test, expect } from '@playwright/test';
import { randomInt, randomUUID } from 'node:crypto';
import { connectDatabase } from '../../apps/api/dist/infrastructure/database/client.js';
test('Spanish default, catalog filters, identical product and cart across languages', async ({
  page,
}) => {
  await page.goto('/products?category=ropa&q=abrigo');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/products\?category=ropa&q=abrigo/);
  await page.getByRole('heading', { name: 'Abrigo clásico' }).click();
  await expect(page.getByText('Availability: Available', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByRole('status')).toHaveText('Added to cart');
  await page.getByRole('link', { name: 'Español' }).click();
  await expect(page.getByRole('heading', { name: 'Abrigo clásico' })).toBeVisible();
  await page.getByRole('link', { name: 'Carrito', exact: true }).click();
  await expect(page.getByRole('heading', {name:'Mi carrito'})).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Abrigo clásico' })).toBeVisible();
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'My cart' })).toBeVisible();
  await expect(page.getByRole('spinbutton')).toHaveValue('1');
});
test('administration requires admin login and preserves the language', async ({
  page,
}) => {
  await page.goto('/products');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Administración' }).click();
  await expect(page).toHaveURL(/\/admin\/sign-in$/);
  await expect(page.getByRole('banner').getByRole('link', { name: 'Magenis Store Administración' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Carrito', exact: true })).toHaveCount(0);
  await expect(page.getByRole('contentinfo')).toHaveCount(0);
  await page.getByLabel('Correo electrónico').fill(process.env.TEST_ADMIN_EMAIL!);
  await page.getByLabel('Contraseña').fill(process.env.TEST_ADMIN_PASSWORD!);
  await page.getByRole('button', { name: 'Acceso administrativo' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/products');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Administración' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Productos' })).toBeVisible();
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/admin$/);
  await expect(page.getByRole('banner').getByRole('link', { name: 'Magenis Store Administration' })).toBeVisible();
  await expect(page.getByRole('contentinfo')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Products' })).toBeVisible();
  const sidebar = page.getByRole('complementary', { name: 'Administration' });
  const sections = sidebar.getByRole('navigation');
  await sidebar.getByRole('button', { name: 'Close menu' }).click();
  await expect(sidebar.getByRole('button', { name: 'Open menu' })).toBeVisible();
  await expect(sections.getByRole('link')).toHaveCount(12);
  await expect(sections.locator('svg')).toHaveCount(12);
  await expect(sections.getByRole('link', { name: 'Checkout', exact: true })).toBeVisible();
  await expect(sections.getByRole('link', { name: 'Lots', exact: true })).toBeVisible();
  await expect(sections.getByRole('link', { name: 'Reports', exact: true })).toBeVisible();
  const categories = sections.getByRole('link', { name: 'Categories', exact: true });
  await expect(categories).toHaveText('');
  await categories.click();
  await expect(categories).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Categories' })).toBeVisible();
  await expect(sidebar.getByRole('button', { name: 'Open menu' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 780 });
  await sidebar.getByRole('button', { name: 'Open menu' }).click();
  await expect(categories).toHaveText('Categories');
  await sections.getByRole('link', { name: 'Inventory' }).click();
  await expect(page.getByRole('heading', { name: 'Inventory' })).toBeVisible();
  await expect(sidebar.getByRole('button', { name: 'Open menu' })).toBeVisible();

});
test('a customer submits a quotation and the seller approves from the English panel', async ({
  page,
  browser,
}) => {
  const password = process.env.TEST_ADMIN_PASSWORD;
  const email = process.env.TEST_ADMIN_EMAIL;
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const db = connectDatabase();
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
    await page.goto('/products/' + slug);
    await page.getByRole('button', { name: 'Agregar al carrito' }).click();
    await page.getByRole('link', { name: 'Ver carrito' }).click();
    await page.getByRole('button', { name: 'Enviar cotización' }).click();
    await page.getByRole('link', { name: 'Registrarme' }).click();
    await expect(page.getByRole('heading',{name:'Crear cuenta'})).toBeVisible();
    await page.getByLabel('Número de celular').fill(phone);
    await page.getByLabel('Nombre', { exact: true }).fill('Test ' + phone);
    await page.getByLabel('Contraseña').fill('Test-password-' + phone);
    await page.getByRole('button', { name: 'Crear cuenta' }).click();
    await page.getByRole('button', { name: 'Enviar cotización' }).click();
    await expect(page.getByText(/Pendiente/)).toBeVisible();
    const admin = await browser.newContext({
      baseURL: process.env.TEST_WEB_ORIGIN ?? 'http://localhost:3000',
    });
    try {
      const panel = await admin.newPage();
      await panel.goto('/en/admin/sign-in');
      await panel.getByLabel('Email address').fill(email!);
      await panel.getByLabel('Password').fill(password!);
      await panel.getByRole('button', { name: 'Administrator sign-in' }).click();
      await expect(panel).toHaveURL(/\/en\/admin$/);
      await panel.getByRole('link', { name: 'Quotations', exact: true }).click();
      const quote = panel.getByRole('row').filter({ hasText: 'Test ' + phone });
      await quote.getByRole('button', { name: 'Approve quotation' }).click();
      await expect(quote).toContainText('Approved');
      const customer = await db.account.findUniqueOrThrow({ where: { phone: '+591' + phone } });
      await db.quotation.create({ data: {
        customerId: customer.id, requestId: randomUUID(),
        lines: { create: { productId: product.id, name: 'Rejection fixture', price: product.price, quantity: 1 } },
      } });
      await panel.getByRole('combobox', { name: /^Status/ }).selectOption('PENDING');
      const pending = panel.getByRole('row').filter({ hasText: 'Rejection fixture' });
      await pending.getByRole('button', { name: 'Reject quotation' }).click();
      await expect(pending).toHaveCount(0);
      await panel.getByRole('combobox', { name: /^Status/ }).selectOption('REJECTED');
      await expect(pending).toContainText('Rejected');
      await page.reload();
      await expect(page.getByText(/Aprobada/)).toBeVisible();
      await page.getByRole('contentinfo').getByRole('link', { name: 'Administración' }).click();
      await expect(page).toHaveURL(/\/admin\/sign-in$/);
    } finally {
      await admin.close();
    }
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
    await db.$disconnect();
  }
});

test('only multi-photo cards rotate on hover and allow manual navigation with reduced motion', async ({ page }) => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const db = connectDatabase();
  const slug = 'gallery-' + randomUUID();
  try {
    const category = await db.category.findUniqueOrThrow({ where: { name: 'Ropa' } });
    await db.product.create({ data: {
      name: slug, slug, categoryId: category.id, price: 1000, cost: 500,
      image: '/samples/coat.jpg', additionalImages: ['/samples/trousers.jpg'],
    } });
    await page.goto('/products#catalog-results');
    const card = page.locator('.product').filter({ has: page.getByRole('heading', { name: slug, exact: true }) });
    const photo = card.locator('.product-media img').first();
    await expect(card.locator('img')).toHaveCount(1);
    await expect(page.locator('.product').filter({hasText:'Abrigo clásico'}).getByRole('button',{name:/imagen/i})).toHaveCount(0);
    await card.hover();
    await expect(card.locator('.photo-progress')).toBeVisible();
    await expect(photo).toHaveAttribute('src', /trousers/, { timeout: 7000 });
    await expect(photo).toHaveAttribute('src', /coat/, { timeout: 7000 });
    await page.mouse.move(0, 0);
    await expect(card.locator('.photo-progress')).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await card.hover();
    await expect(card.locator('.photo-progress')).toHaveCount(0);
    await card.getByRole('button', {name: /Imagen anterior/}).click();
    await expect(photo).toHaveAttribute('src', /trousers/);
    await card.getByRole('button', {name: /Imagen siguiente/}).press('Enter');
    await expect(photo).toHaveAttribute('src', /coat/);
  } finally {
    await db.product.deleteMany({ where: { slug } });
    await db.$disconnect();
  }
});

test('infinite catalog loads 20 at a time, retries failures and resets after filtering', async ({
  page,
}) => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const db = connectDatabase();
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
    const secondPage = await page.request.get('/products?q=' + key + '&page=2');
    const html = await secondPage.text();
    expect(secondPage.status()).toBe(200);
    expect(html.match(/class="product"/g)).toHaveLength(20);
    expect(html).toContain('rel="canonical" href="http://localhost:3411/products?page=2"');
    await page.goto('/products?q=' + key + '#catalog-results');
    const cards = page.locator('.catalog-list .product');
    await expect(cards).toHaveCount(20);
    await expect(page.getByRole('link', { name: 'Cargar más productos' })).toHaveAttribute(
      'href',
      /page=2/,
    );
    await page.locator('.catalog-pagination').scrollIntoViewIfNeeded();
    await expect(cards).toHaveCount(40);
    await page.locator('.catalog-pagination').scrollIntoViewIfNeeded();
    await expect(page.locator('.catalog-pagination').getByRole('alert')).toContainText('No se pudieron cargar');
    await expect(cards).toHaveCount(40);
    failLastPage = false;
    await page.getByRole('link', { name: 'Volver a intentar' }).click();
    await expect(cards).toHaveCount(45);
    await expect(page.getByRole('link', { name: 'Cargar más productos' })).toHaveCount(0);
    await expect(page.getByRole('status')).toContainText('45 de 45');
    await page.getByRole('combobox', { name: 'Categoría', exact: true }).selectOption('maquillaje');
    await expect(cards).toHaveCount(0);
    await expect(page.getByText('No se encontraron productos.', { exact: true })).toBeVisible();
    await page.getByRole('combobox', { name: 'Categoría', exact: true }).selectOption('ropa');
    await expect(cards).toHaveCount(20);
    await expect(page).not.toHaveURL(/[?&]page=/);
  } finally {
    await db.product.deleteMany({ where: { slug: { startsWith: key } } });
    await db.$disconnect();
  }
});

test('administrator category filters search the whole catalog with selectable page sizes', async ({ page }) => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  const db = connectDatabase();
  const prefix = 'admin-page-' + randomUUID();
  try {
    await db.category.createMany({ data: Array.from({ length: 23 }, (_, index) => ({
      name: prefix + '-' + String(index).padStart(2, '0'),
      slug: prefix + '-' + index,
    })) });
    const category = await db.category.findUniqueOrThrow({ where: { slug: prefix + '-22' } });
    const subcategory = await db.subcategory.create({
      data: { name: prefix, categories: { connect: { id: category.id } } },
    });
    const product = await db.product.create({ data: {
      name: prefix, slug: prefix, image: '/samples/coat.jpg', price: 100, cost: 20,
      categoryId: category.id, subcategories: { connect: { id: subcategory.id } },
    } });
    await page.goto('/en/admin/sign-in');
    await page.getByLabel('Email address').fill(process.env.TEST_ADMIN_EMAIL!);
    await page.getByLabel('Password').fill(process.env.TEST_ADMIN_PASSWORD!);
    await page.getByRole('button', { name: 'Administrator sign-in' }).click();
    await page.getByRole('link', { name: 'Categories', exact: true }).click();
    const table = page.getByRole('table');
    await expect(table).toBeVisible();
    await page.getByRole('searchbox', { name: 'Filter by name' }).fill(prefix);
    await expect(table.getByRole('row').filter({ hasText: prefix })).toHaveCount(10);
    await expect(page.getByText('1–10 of 23')).toBeVisible();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText('11–20 of 23')).toBeVisible();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText('21–23 of 23')).toBeVisible();
    await expect(table.getByRole('row').filter({ hasText: prefix })).toHaveCount(3);
    await page.getByLabel('Rows per page').selectOption('25');
    await expect(page.getByText('1–23 of 23')).toBeVisible();
    await page.getByLabel('Filter by name').fill(prefix + '-22');
    await expect(page.getByText('1–1 of 1')).toBeVisible();
    await expect(table.getByRole('row').filter({ hasText: prefix })).toHaveCount(1);

    await page.getByRole('link', { name: 'Products', exact: true }).click();
    await expect(table).toBeVisible();
    await page.getByRole('searchbox', { name: 'Filter by name' }).fill(product.name);
    await page.getByRole('row').filter({ hasText: product.name }).getByRole('button', { name: 'Edit' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('select[name="category"]')).toHaveValue(category.id);
    await expect(dialog.locator('select[name="subcategories"]')).toHaveValues([subcategory.id]);
  } finally {
    await db.product.deleteMany({ where: { slug: prefix } });
    await db.subcategory.deleteMany({ where: { name: prefix } });
    await db.category.deleteMany({ where: { slug: { startsWith: prefix } } });
    await db.$disconnect();
  }
});
