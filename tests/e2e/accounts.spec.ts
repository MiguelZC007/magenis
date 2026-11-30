import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';

test('creates a secondary administrator, verifies login and logout, then withdraws access', async ({
  adminPage,
  data,
  page,
}) => {
  const name = data.key + ' Encargado';
  const email = data.key + '@example.test';
  const password = 'magenis-' + randomUUID();
  await adminPage.goto('/admin/administrators');
  await adminPage.getByRole('searchbox', { name: 'Nombre o correo' }).fill(name);
  await adminPage.getByRole('button', { name: 'Crear', exact: true }).click();
  const dialog = adminPage.getByRole('dialog');
  await dialog.getByLabel('Nombre', { exact: true }).fill(name);
  await dialog.getByLabel('Correo electrónico').fill(email);
  await dialog.getByLabel('Contraseña').fill(password);
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  const row = adminPage.getByRole('row').filter({ hasText: name });
  await expect(row).toContainText('Habilitado');

  async function login() {
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Contraseña').fill(password);
    await page.getByRole('button', { name: 'Acceso administrativo', exact: true }).click();
  }

  await page.goto('/admin/sign-in');
  await login();
  await expect(page.getByRole('heading', { name: 'Productos', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/sign-in$/);
  await page.goto('/admin/inventory');
  await expect(page).toHaveURL(/\/admin\/sign-in$/);

  await row.getByRole('button', { name: 'Editar', exact: true }).click();
  await dialog.getByRole('checkbox', { name: 'Habilitado', exact: true }).uncheck();
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(row).toContainText('Deshabilitado');
  await login();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Inicia sesión con credenciales válidas.' }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/sign-in$/);
});

test('renames a customer and keeps each customer’s order history private', async ({
  adminPage,
  db,
  data,
  actors,
}) => {
  const first = await data.customer('Primera cuenta');
  const second = await data.customer('Segunda cuenta');
  const firstProduct = await data.product('Pedido primero');
  const secondProduct = await data.product('Pedido segundo');
  for (const [customer, product] of [
    [first, firstProduct],
    [second, secondProduct],
  ] as const) {
    await db.quotation.create({
      data: {
        customerId: customer.id,
        requestId: randomUUID(),
        lines: {
          create: { productId: product.id, name: product.name, price: product.price, quantity: 1 },
        },
      },
    });
  }

  await adminPage.goto('/admin/customers');
  await adminPage.getByRole('searchbox', { name: 'Nombre o celular' }).fill(first.phone);
  await adminPage
    .getByRole('row')
    .filter({ hasText: first.name })
    .getByRole('button', { name: 'Editar', exact: true })
    .click();
  const renamed = data.key + ' Cliente corregido';
  const dialog = adminPage.getByRole('dialog');
  await dialog.getByLabel('Nombre', { exact: true }).fill(renamed);
  await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(adminPage.getByRole('row').filter({ hasText: renamed })).toBeVisible();

  for (const [customer, own, other] of [
    [first, firstProduct, secondProduct],
    [second, secondProduct, firstProduct],
  ] as const) {
    const page = await actors.customer(customer);
    await page.goto('/my-orders');
    await expect(page.getByRole('article')).toHaveCount(1);
    await expect(page.getByRole('article')).toContainText(own.name);
    await expect(page.getByRole('article')).not.toContainText(other.name);
    await page.goto('/admin/inventory');
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
  }
});
