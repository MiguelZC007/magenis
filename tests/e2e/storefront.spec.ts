import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';

test('Visitante: abre un producto relacionado sin que se repita el que está viendo', async ({
  page,
  clothes,
}) => {
  const first = clothes[0]!;
  await test.step('El visitante entra en Ropa y abre la ficha de una prenda', async () => {
    await page.goto('/categories/ropa');
    await expect(page.getByRole('heading', { name: 'Ropa', level: 1 })).toBeVisible();
    await page.getByRole('heading', { name: first.name, exact: true }).click();
  });

  await test.step('El visitante abre otra prenda de la semilla desde las sugerencias', async () => {
    const suggestions = page.getByRole('region', { name: 'Productos relacionados' });
    await expect(suggestions).toBeVisible();
    await expect(suggestions.getByRole('heading', { name: first.name, exact: true })).toHaveCount(
      0,
    );
    const suggestion = suggestions.getByRole('heading', { level: 3 }).first();
    const name = await suggestion.textContent();
    const related = clothes.find((product) => product.name === name);
    if (!related) throw Error(`La sugerencia no pertenece a Ropa: ${name}`);
    await suggestion.click();
    await expect(page).toHaveURL('/products/' + related.slug);
    await expect(page.getByRole('heading', { name: related.name, level: 1 })).toBeVisible();
  });
});

test('Cliente comprador: acepta el precio actualizado y quita el producto agotado para poder cotizar', async ({
  db,
  data,
  actors,
}) => {
  const revised = await data.product({ price: 2_000, stock: 1 });
  const sold = await data.product({ price: 5_000, stock: 1 });
  const page = await actors.customer(await data.customer('Cliente'));
  await test.step('El cliente agrega dos productos al carrito y comprueba el total inicial', async () => {
    for (const product of [revised, sold]) {
      await page.goto('/products/' + product.slug);
      await page.getByRole('button', { name: 'Agregar al carrito' }).click();
      await expect(page.getByRole('link', { name: 'Ver carrito' })).toBeVisible();
    }
    await page.getByRole('link', { name: 'Ver carrito' }).click();
    await expect(page.getByText('Total · Bs 70,00')).toBeVisible();
  });

  // El precio y las existencias cambian mientras el cliente tiene abierto el carrito.
  await db.product.update({ where: { id: revised.id }, data: { price: 2_500 } });
  await db.product.update({ where: { id: sold.id }, data: { stock: 0 } });

  const row = (name: string) => page.getByRole('article').filter({ hasText: name });
  const submit = page.getByRole('button', { name: 'Enviar cotización' });
  await test.step('El cliente recarga el carrito y ve por qué no puede enviar la cotización', async () => {
    await page.reload();
    await expect(row(sold.name)).toContainText('Este producto ya no está disponible.');
    await expect(row(revised.name)).toContainText('El precio cambió.');
    await expect(page.getByText('Total · Bs 25,00')).toBeVisible();
    await expect(submit).toBeDisabled();
  });

  await test.step('El cliente acepta el precio nuevo, pero el producto agotado aún impide el envío', async () => {
    await row(revised.name).getByRole('button', { name: 'Aceptar precio actualizado' }).click();
    await expect(row(revised.name).getByText('El precio cambió.')).toHaveCount(0);
    await expect(submit).toBeDisabled();
  });

  await test.step('El cliente quita el producto agotado y habilita el envío', async () => {
    await row(sold.name).getByRole('button', { name: 'Quitar' }).click();
    await expect(submit).toBeEnabled();
  });

  await test.step('El cliente envía la cotización y solo ve el producto disponible en Mis pedidos', async () => {
    await submit.click();
    await expect(page).toHaveURL(/\/my-orders$/);
    await expect(row(revised.name)).toContainText('Bs 25,00 · Pendiente');
    await expect(row(sold.name)).toHaveCount(0);
  });

  await test.step('El cliente vuelve al carrito y lo encuentra vacío', async () => {
    await page.goto('/cart');
    await expect(page.getByText('Tu carrito está vacío.')).toBeVisible();
  });
});

test('Vendedor: rechaza una cotización sin existencias y el cliente ve el rechazo en Mis pedidos', async ({
  db,
  data,
  actors,
  adminPage,
}) => {
  const product = await data.product({ stock: 0, price: 2_500 });
  const customer = await data.customer('Comprador');
  await db.quotation.create({
    data: {
      customerId: customer.id,
      requestId: randomUUID(),
      lines: {
        create: { productId: product.id, name: product.name, quantity: 1, price: product.price },
      },
    },
  });
  const quote = adminPage.getByRole('row').filter({ hasText: customer.name });
  await test.step('El vendedor intenta aprobar sin existencias y la cotización queda pendiente', async () => {
    await adminPage.goto('/admin/quotations');
    await adminPage.getByRole('searchbox', { name: 'Cliente', exact: true }).fill(customer.name);
    await quote.getByRole('button', { name: 'Aprobar cotización' }).click();
    await expect(
      adminPage.getByRole('alert').filter({ hasText: 'No hay suficientes unidades.' }),
    ).toBeVisible();
    await expect(quote).toContainText('Pendiente');
    await expect(quote).toContainText('Bs 25,00');
  });

  await test.step('El vendedor confirma el rechazo de la cotización pendiente', async () => {
    await quote.getByRole('button', { name: 'Rechazar cotización' }).click();
    await adminPage
      .getByRole('dialog')
      .getByRole('button', { name: 'Rechazar cotización' })
      .click();
    await expect(quote).toContainText('Rechazada');
  });

  await test.step('El cliente comprueba el importe y el rechazo en Mis pedidos', async () => {
    const orders = await actors.customer(customer);
    await orders.goto('/my-orders');
    await expect(orders.getByRole('article').filter({ hasText: product.name })).toContainText(
      'Bs 25,00 · Rechazada',
    );
  });

  await test.step('El vendedor comprueba que no se registró una venta para el cliente', async () => {
    await adminPage.goto('/admin/sales');
    await adminPage.getByRole('searchbox', { name: 'Cliente', exact: true }).fill(customer.name);
    await expect(adminPage.getByText('No hay resultados para estos filtros.')).toBeVisible();
  });
});
