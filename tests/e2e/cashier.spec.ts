import { expect, test } from '@playwright/test';
import { randomInt, randomUUID } from 'node:crypto';
import { connectDatabase } from '../../apps/api/dist/infrastructure/database/client.js';

for (const mobile of [false, true]) {
  test(`an administrator records a manual sale on ${mobile ? 'mobile' : 'desktop'}`, async ({
    page,
    browser,
  }) => {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    const db = connectDatabase();
    const slug = 'caja-' + randomUUID();
    const name = 'Producto ' + slug;
    const phone = '7' + randomInt(1000000, 9999999);
    const customerName = 'Cliente ' + slug;
    const password = 'clave-de-prueba-' + phone;
    const category = await db.category.findUniqueOrThrow({ where: { name: 'Ropa' } });
    const product = await db.product.create({
      data: {
        slug,
        name,
        categoryId: category.id,
        image: '/samples/coat.jpg',
        stock: 6,
        price: 5_555,
        cost: 1_000,
      },
    });

    try {
      if (mobile) await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/admin/sign-in');
      await page.getByLabel('Correo electrónico').fill(process.env.TEST_ADMIN_EMAIL!);
      await page.getByLabel('Contraseña').fill(process.env.TEST_ADMIN_PASSWORD!);
      await page.getByRole('button', { name: 'Acceso administrativo' }).click();
      await expect(page).toHaveURL(/\/admin$/);

      if (mobile) {
        await page.getByRole('button', { name: 'Abrir menú' }).click();
        await page.getByRole('link', { name: 'Caja', exact: true }).click();
      } else {
        await page.getByRole('link', { name: 'Ventas', exact: true }).click();
        await page.getByRole('link', { name: 'Nueva venta' }).click();
      }
      await expect(page.getByRole('heading', { name: 'Caja' })).toBeVisible();
      const customer = page.getByRole('region', { name: 'Cliente' });
      const confirm = page.getByRole('button', { name: 'Confirmar venta' });
      await expect(confirm).toBeDisabled();
      await customer.getByLabel('Número de celular').fill(phone);
      await customer.getByRole('button', { name: 'Buscar cliente' }).click();
      await customer.getByLabel('Nombre', { exact: true }).fill(customerName);
      await customer.getByLabel('Contraseña').fill(password);
      await customer.getByRole('button', { name: 'Crear cliente' }).click();
      await expect(customer.getByText(customerName)).toBeVisible();
      await customer.getByRole('button', { name: 'Cambiar cliente' }).click();
      await customer.getByLabel('Número de celular').fill('+591 ' + phone);
      await customer.getByRole('button', { name: 'Buscar cliente' }).click();
      await expect(customer.getByText(customerName)).toBeVisible();

      await page.getByRole('searchbox', { name: 'Buscar un producto' }).fill(slug);
      await page.getByRole('button', { name: 'Agregar ' + name }).click();
      const quantity = page.getByRole('spinbutton', { name: 'Cantidad de ' + name });
      const price = page.getByLabel(`Precio unitario de ${name} (Bs)`);
      await expect(price).toHaveValue('55,55');
      await quantity.fill('3');
      await price.fill('50,00');

      const summary = page.getByRole('complementary', { name: 'Resumen de venta' });
      const mode = summary.getByRole('combobox', { name: 'Aplicar descuento' });
      const productDiscount = 'Descuento de ' + name;
      const lineDiscount = page.getByLabel(productDiscount, { exact: true });
      await mode.selectOption('PRODUCT');
      await lineDiscount.fill('10');
      await expect(summary.getByText('Bs 140,00', { exact: true })).toBeVisible();
      await expect(mode).toBeDisabled();
      await page
        .getByRole('combobox', { name: 'Unidad para ' + productDiscount })
        .selectOption('PERCENT');
      await lineDiscount.fill('25,50');
      await expect(summary.getByText('Bs 111,75', { exact: true })).toBeVisible();
      await summary.getByRole('button', { name: 'Quitar descuentos' }).click();
      await mode.selectOption('SALE');
      await summary.getByLabel('Descuento sobre el total', { exact: true }).fill('12,34');
      await expect(summary.getByText('Bs 137,66', { exact: true })).toBeVisible();
      await summary
        .getByRole('combobox', { name: 'Unidad para Descuento sobre el total' })
        .selectOption('PERCENT');
      await summary.getByLabel('Descuento sobre el total', { exact: true }).fill('20');
      await expect(summary.getByText('Bs 120,00', { exact: true })).toBeVisible();

      if (!mobile) {
        await summary.getByRole('button', { name: 'Quitar descuentos' }).click();
        await mode.selectOption('PRODUCT');
        await lineDiscount.fill('10');
        await page.route(
          '**/api/admin/sales',
          async (route) => {
            const response = await route.fetch();
            expect(response.status()).toBe(201);
            await route.abort('failed');
          },
          { times: 1 },
        );
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        page.viewportSize()!.width,
      );
      if (mobile) {
        await db.product.update({ where: { id: product.id }, data: { stock: 2 } });
        await confirm.click();
        await expect(summary.getByRole('alert')).toHaveText('No hay suficientes unidades.');
        await expect(quantity).toHaveValue('3');
        await expect(price).toHaveValue('50,00');
        await expect(summary.getByText('Bs 120,00', { exact: true })).toBeVisible();
        await db.product.update({ where: { id: product.id }, data: { stock: 6 } });
      }
      await confirm.click();
      if (!mobile) {
        const retry = page.getByRole('button', { name: 'Reintentar confirmación' });
        await expect(retry).toBeEnabled();
        await expect(quantity).toBeDisabled();
        await retry.click();
      }

      const amount = mobile ? 'Bs 120,00' : 'Bs 140,00';
      const receipt = page.getByRole('region', { name: 'Venta registrada' });
      await expect(receipt.getByText(amount, { exact: true })).toBeVisible();
      expect(await db.product.findUniqueOrThrow({ where: { id: product.id } })).toMatchObject({
        stock: 3,
        price: 5_555,
      });
      await db.product.update({ where: { id: product.id }, data: { price: 6_900 } });
      await receipt.getByRole('link', { name: 'Ver ventas' }).click();
      const record = page.getByRole('row').filter({ hasText: customerName });
      await expect(record).toHaveCount(1);
      await expect(record).toContainText(amount);
      await record.getByText('Ver importes', { exact: true }).click();
      await expect(record.getByText(/3 × Bs 50,00/)).toBeVisible();

      if (!mobile) {
        const customerContext = await browser.newContext({ baseURL: process.env.TEST_WEB_ORIGIN });
        try {
          const orders = await customerContext.newPage();
          await orders.goto('/sign-in');
          await orders.getByLabel('Número de celular').fill(phone);
          await orders.getByLabel('Contraseña').fill(password);
          await orders.getByRole('button', { name: 'Iniciar sesión' }).click();
          const order = orders.getByRole('article').filter({ hasText: name });
          await expect(order.getByText(/^Venta ·/)).toBeVisible();
          await expect(order).toContainText(amount);
          await order.getByText('Ver importes', { exact: true }).click();
          await expect(order.getByText(/3 × Bs 50,00/)).toBeVisible();
        } finally {
          await customerContext.close();
        }
      }
    } finally {
      const account = await db.account.findFirst({
        where: { phone: '+591' + phone, name: customerName },
      });
      if (account) {
        const customerId = account.id;
        await db.sale.deleteMany({ where: { quotation: { customerId } } });
        await db.quoteLine.deleteMany({ where: { quotation: { customerId } } });
        await db.quotation.deleteMany({ where: { customerId } });
        await db.refreshSession.deleteMany({ where: { accountId: customerId } });
        await db.account.delete({ where: { id: customerId } });
      }
      await db.product.delete({ where: { id: product.id } });
      await db.$disconnect();
    }
  });
}
