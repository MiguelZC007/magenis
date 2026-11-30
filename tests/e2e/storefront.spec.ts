import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';

test('opens a related item from a category without repeating the current product', async ({
  page,
  data,
  db,
}) => {
  const category = await db.category.create({ data: { name: data.key, slug: data.key } });
  const first = await data.product('Abrigo', { categoryId: category.id });
  const related = await data.product('Bolso', { categoryId: category.id });
  await page.goto('/categories/' + category.slug);
  await expect(page.getByRole('heading', { name: category.name, level: 1 })).toBeVisible();
  await page.getByRole('heading', { name: first.name, exact: true }).click();
  const suggestions = page.getByRole('region', { name: 'Productos relacionados' });
  await expect(suggestions.getByRole('heading', { name: first.name })).toHaveCount(0);
  await suggestions.getByRole('heading', { name: related.name, exact: true }).click();
  await expect(page.getByRole('heading', { name: related.name, level: 1 })).toBeVisible();
});

test('requires accepting the new price and removing an unavailable item before quoting', async ({
  db,
  data,
  actors,
}) => {
  const revised = await data.product('Precio actualizado', { price: 2_000 });
  const sold = await data.product('Agotado', { stock: 1 });
  const page = await actors.customer(await data.customer('Cliente'));
  for (const product of [revised, sold]) {
    await page.goto('/products/' + product.slug);
    await page.getByRole('button', { name: 'Agregar al carrito' }).click();
    await expect(page.getByRole('link', { name: 'Ver carrito' })).toBeVisible();
  }
  await page.getByRole('link', { name: 'Ver carrito' }).click();
  await expect(page.getByText('Total · Bs 70,00')).toBeVisible();
  await db.product.update({ where: { id: revised.id }, data: { price: 2_500 } });
  await db.product.update({ where: { id: sold.id }, data: { stock: 0 } });

  await page.reload();
  const row = (name: string) => page.getByRole('article').filter({ hasText: name });
  const submit = page.getByRole('button', { name: 'Enviar cotización' });
  await expect(row(sold.name)).toContainText('Este producto ya no está disponible.');
  await expect(row(revised.name)).toContainText('El precio cambió.');
  await expect(page.getByText('Total · Bs 25,00')).toBeVisible();
  await expect(submit).toBeDisabled();
  await row(revised.name).getByRole('button', { name: 'Aceptar precio actualizado' }).click();
  await expect(row(revised.name).getByText('El precio cambió.')).toHaveCount(0);
  await expect(submit).toBeDisabled();
  await row(sold.name).getByRole('button', { name: 'Quitar' }).click();
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page).toHaveURL(/\/my-orders$/);
  await expect(row(revised.name)).toContainText('Bs 25,00 · Pendiente');
  await expect(row(sold.name)).toHaveCount(0);
  await page.goto('/cart');
  await expect(page.getByText('Tu carrito está vacío.')).toBeVisible();
});

test('keeps an unfulfillable quotation pending and shows the rejection to its customer', async ({
  db,
  data,
  actors,
  adminPage,
}) => {
  const product = await data.product('Última unidad', { stock: 0, price: 2_500 });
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
  await adminPage.goto('/admin/quotations');
  await adminPage.getByRole('searchbox', { name: 'Cliente', exact: true }).fill(customer.name);
  const quote = adminPage.getByRole('row').filter({ hasText: customer.name });
  await quote.getByRole('button', { name: 'Aprobar cotización' }).click();
  await expect(
    adminPage.getByRole('alert').filter({ hasText: 'No hay suficientes unidades.' }),
  ).toBeVisible();
  await expect(quote).toContainText('Pendiente');
  await expect(quote).toContainText('Bs 25,00');
  await quote.getByRole('button', { name: 'Rechazar cotización' }).click();
  await expect(quote).toContainText('Rechazada');

  const orders = await actors.customer(customer);
  await orders.goto('/my-orders');
  await expect(orders.getByRole('article').filter({ hasText: product.name })).toContainText(
    'Bs 25,00 · Rechazada',
  );
  await adminPage.goto('/admin/sales');
  await adminPage.getByRole('searchbox', { name: 'Cliente', exact: true }).fill(customer.name);
  await expect(adminPage.getByText('Sin registros.')).toBeVisible();
});
