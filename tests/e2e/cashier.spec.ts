import { randomInt } from 'node:crypto';
import { expect, test } from './fixtures';

for (const mobile of [false, true]) {
  test(`Vendedor: registra una venta manual con descuentos desde ${mobile ? 'el celular' : 'el escritorio'}`, async ({
    db,
    data,
    adminPage: page,
    actors,
  }) => {
    const product = await data.product({ stock: 6, price: 5_555, cost: 1_000 });
    const { name } = product;
    const phone = '7' + randomInt(1000000, 9999999);
    const customerName = `${data.key} Cliente`;
    const password = 'clave-de-prueba-' + phone;
    const customer = page.getByRole('region', { name: 'Cliente' });
    const searchCustomer = customer.getByRole('combobox', {
      name: 'Buscar cliente por nombre o celular',
    });
    const confirm = page.getByRole('button', { name: 'Confirmar venta' });
    await test.step('El vendedor abre Caja y comprueba que no puede confirmar una venta vacía', async () => {
      await page.emulateMedia({ colorScheme: mobile ? 'dark' : 'light' });
      await page.setViewportSize(
        mobile ? { width: 390, height: 844 } : { width: 1366, height: 768 },
      );
      await page.goto('/admin');
      await expect(page).toHaveURL(/\/admin$/);

      if (mobile) {
        await page.getByRole('button', { name: 'Abrir menú' }).click();
        await page.getByRole('link', { name: 'Caja', exact: true }).click();
      } else {
        await page.getByRole('link', { name: 'Ventas', exact: true }).click();
        await page.getByRole('link', { name: 'Nueva venta' }).click();
      }
      await expect(page.getByRole('heading', { name: 'Caja' })).toBeVisible();
      await expect(confirm).toBeDisabled();
    });

    await test.step('El vendedor busca el celular y registra al nuevo cliente sin salir de Caja', async () => {
      await searchCustomer.fill(phone);
      await page.getByRole('option', { name: /Crear cliente/ }).click();
      const dialog = page.getByRole('dialog', { name: 'Nuevo cliente' });
      await expect(dialog.getByLabel('Número de celular')).toHaveValue(phone);
      await dialog.getByLabel('Nombre', { exact: true }).fill(customerName);
      await dialog.getByLabel('Contraseña', { exact: true }).fill(password);
      await dialog.getByRole('button', { name: 'Crear cliente' }).click();
      await expect(dialog).toBeHidden();
      await expect(customer.getByText(customerName)).toBeVisible();
    });

    await test.step('El vendedor vuelve a buscar al cliente con el prefijo de Bolivia', async () => {
      await customer.getByRole('button', { name: 'Cambiar cliente' }).click();
      await searchCustomer.fill('+591 ' + phone);
      await page.getByRole('option').filter({ hasText: customerName }).click();
      await expect(customer.getByText(customerName)).toBeVisible();
    });

    const quantity = page.getByRole('spinbutton', { name: 'Cantidad de ' + name });
    const price = page.getByLabel(`Precio unitario de ${name} (Bs)`);
    await test.step('El vendedor agrega el producto y cambia la cantidad y el precio unitario', async () => {
      const search = page.getByRole('combobox', { name: 'Buscar un producto' });
      await search.fill(name);
      await expect(page.getByRole('option').filter({ hasText: name })).toBeVisible();
      await search.press('Enter');
      await expect(search).toHaveValue('');
      await expect(search).toBeFocused();
      await expect(price).toHaveValue('55,55');
      await quantity.fill('3');
      await price.fill('50,00');
    });

    const summary = page.getByRole('complementary', { name: 'Resumen de venta' });
    const mode = summary.getByRole('combobox', { name: 'Aplicar descuento' });
    const productDiscount = 'Descuento de ' + name;
    const lineDiscount = page.getByLabel(productDiscount, { exact: true });
    await test.step('El vendedor descuenta Bs 10 del producto y comprueba el total de Bs 140', async () => {
      await mode.selectOption('PRODUCT');
      await lineDiscount.fill('10');
      await expect(summary.getByText('Bs 140,00', { exact: true })).toBeVisible();
      await expect(mode).toBeDisabled();
    });

    await test.step('El vendedor selecciona al cliente por nombre y conserva la venta y su descuento', async () => {
      await customer.getByRole('button', { name: 'Cambiar cliente' }).click();
      await searchCustomer.fill(customerName);
      await page.getByRole('option').filter({ hasText: phone }).click();
      await expect(customer.getByText(customerName)).toBeVisible();
      await expect(quantity).toHaveValue('3');
      await expect(lineDiscount).toHaveValue('10');
      await expect(confirm).toBeEnabled();
    });

    await test.step('El vendedor cambia el descuento del producto al 25,50 %', async () => {
      await page
        .getByRole('combobox', { name: 'Unidad para ' + productDiscount })
        .selectOption('PERCENT');
      await lineDiscount.fill('25,50');
      await expect(summary.getByText('Bs 111,75', { exact: true })).toBeVisible();
    });

    await test.step('El vendedor quita el descuento del producto y descuenta Bs 12,34 de la venta', async () => {
      await summary.getByRole('button', { name: 'Quitar descuentos' }).click();
      await mode.selectOption('SALE');
      await summary.getByLabel('Descuento sobre el total', { exact: true }).fill('12,34');
      await expect(summary.getByText('Bs 137,66', { exact: true })).toBeVisible();
    });

    await test.step('El vendedor aplica un 20 % de descuento al total y verifica que debe cobrar Bs 120', async () => {
      await summary
        .getByRole('combobox', { name: 'Unidad para Descuento sobre el total' })
        .selectOption('PERCENT');
      await summary.getByLabel('Descuento sobre el total', { exact: true }).fill('20');
      await expect(summary.getByText('Bs 120,00', { exact: true })).toBeVisible();
    });

    if (!mobile) {
      await test.step('El vendedor vuelve al descuento fijo de Bs 10 por producto', async () => {
        await summary.getByRole('button', { name: 'Quitar descuentos' }).click();
        await mode.selectOption('PRODUCT');
        await lineDiscount.fill('10');
      });
      // La API guarda la venta, pero el navegador pierde la primera respuesta.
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
    await test.step('El vendedor puede usar Caja sin desplazamiento horizontal', async () => {
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(page.viewportSize()!.width);
      if (!mobile) {
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollHeight))
          .toBeLessThanOrEqual(768);
        await expect(confirm).toBeInViewport({ ratio: 1 });
      }
    });
    if (mobile) {
      await test.step('El vendedor ve el total y el botón de confirmar en el celular', async () => {
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(confirm).toBeInViewport();
        await expect(summary.getByText('Bs 120,00', { exact: true })).toBeInViewport();
      });

      // Otra operación reduce las existencias después de preparar la venta.
      await db.product.update({ where: { id: product.id }, data: { stock: 2 } });
      await test.step('El vendedor intenta vender sin existencias suficientes y conserva los datos', async () => {
        await confirm.click();
        await expect(summary.getByRole('alert')).toHaveText('No hay suficientes unidades.');
        await expect(quantity).toHaveValue('3');
        await expect(price).toHaveValue('50,00');
        await expect(summary.getByText('Bs 120,00', { exact: true })).toBeVisible();
      });
      await db.product.update({ where: { id: product.id }, data: { stock: 6 } });
    }
    await test.step('El vendedor confirma la venta', async () => {
      await confirm.click();
    });
    if (!mobile) {
      await test.step('El vendedor reintenta la confirmación tras perder la respuesta', async () => {
        const retry = page.getByRole('button', { name: 'Reintentar confirmación' });
        await expect(retry).toBeEnabled();
        await expect(quantity).toBeDisabled();
        await retry.click();
      });
    }

    const amount = mobile ? 'Bs 120,00' : 'Bs 140,00';
    const receipt = page.getByRole('region', { name: 'Venta registrada' });
    await test.step('El vendedor verifica el cobro y el descuento de tres unidades sin alterar el precio de catálogo', async () => {
      await expect(receipt.getByText(amount, { exact: true })).toBeVisible();
      expect(await db.product.findUniqueOrThrow({ where: { id: product.id } })).toMatchObject({
        stock: 3,
        price: 5_555,
      });
    });
    // Cambiar el precio de catálogo permite detectar si el historial recalcula la venta.
    await db.product.update({ where: { id: product.id }, data: { price: 6_900 } });
    await test.step('El vendedor encuentra una sola venta con el precio original del comprobante', async () => {
      await receipt.getByRole('link', { name: 'Ver ventas' }).click();
      const record = page.getByRole('row').filter({ hasText: customerName });
      await expect(record).toHaveCount(1);
      await expect(record).toContainText(amount);
      await record.getByRole('button', { name: 'Ver más' }).click();
      const detail = page.getByRole('dialog');
      await expect(detail.getByRole('heading', { name: 'Recibo de venta' })).toBeVisible();
      await expect(detail).toContainText('¡Gracias por tu compra!');
      await expect(detail.getByText(/3 × Bs 50,00/)).toBeVisible();
      await expect(detail.getByText('Descuento', { exact: true })).toBeVisible();
      await expect(detail.getByText('Total', { exact: true }).locator('..')).toContainText(amount);
    });

    await test.step('El vendedor comprueba que la impresión contiene solo el recibo con el importe cobrado', async () => {
      const detail = page.getByRole('dialog');
      await expect(detail.getByRole('button', { name: 'Imprimir' })).toBeVisible();
      const paper = detail.locator('.receipt-body');
      await expect(paper).toHaveCSS(
        'background-color',
        mobile ? 'rgb(42, 32, 49)' : 'rgb(255, 255, 255)',
      );
      await page.emulateMedia({ media: 'print' });
      await expect(paper).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await expect(detail.locator('.receipt')).toHaveCSS('color', 'rgb(73, 57, 79)');
      await expect(page.locator('.admin-workspace')).toBeHidden();
      await expect(detail.getByRole('button')).toHaveCount(0);
      await expect(detail.getByText('Total', { exact: true }).locator('..')).toContainText(amount);
      await expect(detail.getByText('¡Gracias por tu compra!')).toBeVisible();
      await page.emulateMedia({ media: 'screen' });
      await detail.getByRole('button', { name: 'Cerrar' }).click();
    });

    if (!mobile) {
      await test.step('El cliente verifica el total y el desglose de la venta en Mis pedidos', async () => {
        const orders = await actors.customer({ phone, password });
        await orders.goto('/my-orders');
        const order = orders.getByRole('article').filter({ hasText: name });
        await expect(order.getByRole('heading', { name: /^Venta #/ })).toBeVisible();
        await expect(order).toContainText('Completada');
        await expect(order).toContainText(amount);
        await order.getByRole('button', { name: 'Ver detalle' }).click();
        const receipt = orders.getByRole('dialog');
        await expect(receipt.getByText(/3 × Bs 50,00/)).toBeVisible();
        await expect(receipt.getByText('Total', { exact: true }).locator('..')).toContainText(
          amount,
        );
      });
    }
  });
}
