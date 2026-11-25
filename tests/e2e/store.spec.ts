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
  await expect(page.getByText('Available', { exact: false })).toBeVisible();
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
test('administration defaults to Spanish and keeps the section on language switch', async ({
  page,
}) => {
  await page.goto('/admin/products');
  await expect(page.getByRole('heading', { name: 'Productos' })).toBeVisible();
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/admin\/products$/);
  await expect(page.getByRole('heading', { name: 'Products' })).toBeVisible();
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
      await expect(panel).toHaveURL(/\/en\/admin\/products$/);
      await panel.getByRole('link', { name: 'Quotations', exact: true }).click();
      const quote = panel.locator('article').filter({ hasText: 'Test ' + phone });
      await quote.getByRole('button', { name: 'Approve quotation' }).click();
      await expect(quote).toContainText('Approved');
      await page.reload();
      await expect(page.getByText(/Aprobada/)).toBeVisible();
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
