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
  await expect(sections.getByRole('link')).toHaveCount(8);
  await expect(sections.locator('svg')).toHaveCount(8);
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
      const quote = panel.locator('article').filter({ hasText: 'Test ' + phone });
      await quote.getByRole('button', { name: 'Approve quotation' }).click();
      await expect(quote).toContainText('Approved');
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
