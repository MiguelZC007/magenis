import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';

test('Administrador: puede volver al panel o ingresar como cliente desde Mis pedidos', async ({
  adminPage: page,
  data,
}) => {
  const customer = await data.customer('Comprador');
  await test.step('El administrador reconoce su sesión en Mis pedidos y vuelve al panel', async () => {
    await page.goto('/my-orders');
    await expect(page.getByRole('heading', { name: 'Sesión de administrador' })).toBeVisible();
    await expect(page.getByRole('article')).toHaveCount(0);
    await page.getByRole('link', { name: 'Volver al panel' }).click();
    await expect(page.getByRole('heading', { name: 'Inicio', exact: true })).toBeVisible();
  });

  await test.step('El administrador elige ingresar como cliente desde el celular', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/my-orders');
    await page.getByRole('link', { name: 'Ingresar como cliente' }).click();
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
  });

  await test.step('El cliente inicia sesión y ve su historial vacío', async () => {
    await page.getByLabel('Número de celular').fill(customer.phone);
    await page.getByLabel('Contraseña').fill(customer.password);
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page).toHaveURL(/\/my-orders$/);
    await expect(page.getByText('Todavía no tienes pedidos.')).toBeVisible();
  });
});

test('Administrador: crea una cuenta para el encargado y luego le retira el acceso', async ({
  adminPage,
  data,
  page,
}) => {
  const name = data.key + ' Encargado';
  const email = data.key + '@example.test';
  const password = 'magenis-' + randomUUID();
  const dialog = adminPage.getByRole('dialog');
  const row = adminPage.getByRole('row').filter({ hasText: name });

  await test.step('El administrador registra al encargado y comprueba que queda habilitado', async () => {
    await adminPage.goto('/admin/administrators');
    await adminPage.getByRole('searchbox', { name: 'Nombre o correo' }).fill(name);
    await adminPage.getByRole('button', { name: 'Crear administrador', exact: true }).click();
    await dialog.getByLabel('Nombre', { exact: true }).fill(name);
    await dialog.getByLabel('Correo electrónico').fill(email);
    await dialog.getByLabel('Contraseña').fill(password);
    await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(row).toContainText('Habilitado');
  });

  async function login() {
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Contraseña').fill(password);
    await page.getByRole('button', { name: 'Ingresar al panel', exact: true }).click();
  }

  await test.step('El encargado inicia sesión con su cuenta y accede al panel', async () => {
    await page.goto('/admin/sign-in');
    await login();
    await expect(page.getByRole('heading', { name: 'Inicio', exact: true })).toBeVisible();
  });

  await test.step('El encargado cierra sesión y ya no puede entrar al inventario', async () => {
    await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
    await page.goto('/admin/inventory');
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
  });

  await test.step('El administrador deshabilita la cuenta del encargado', async () => {
    await row.getByRole('button', { name: 'Editar', exact: true }).click();
    await dialog.getByRole('checkbox', { name: 'Habilitado', exact: true }).uncheck();
    await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(row).toContainText('Deshabilitado');
  });

  await test.step('El encargado intenta volver a entrar y recibe un error de acceso', async () => {
    await login();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Inicia sesión con credenciales válidas.' }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
  });
});

test('Administrador: corrige el nombre de un cliente sin mezclar los historiales de pedidos', async ({
  adminPage,
  db,
  data,
  actors,
}) => {
  // Cada cuenta tiene un pedido distinto para detectar si se mezclan los historiales.
  const first = await data.customer('Primera cuenta');
  const second = await data.customer('Segunda cuenta');
  const firstProduct = await data.product();
  const secondProduct = await data.product();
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

  await test.step('El administrador busca al primer cliente por celular y abre su ficha', async () => {
    await adminPage.goto('/admin/customers');
    await adminPage.getByRole('searchbox', { name: 'Nombre o celular' }).fill(first.phone);
    await adminPage
      .getByRole('row')
      .filter({ hasText: first.name })
      .getByRole('button', { name: 'Editar', exact: true })
      .click();
  });

  await test.step('El administrador guarda el nombre corregido y lo ve en el listado', async () => {
    const renamed = data.key + ' Cliente corregido';
    const dialog = adminPage.getByRole('dialog');
    await dialog.getByLabel('Nombre', { exact: true }).fill(renamed);
    await dialog.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(adminPage.getByRole('row').filter({ hasText: renamed })).toBeVisible();
  });

  for (const [customer, own, other] of [
    [first, firstProduct, secondProduct],
    [second, secondProduct, firstProduct],
  ] as const) {
    const page = await actors.customer(customer);
    const actor = customer === first ? 'El cliente con el nombre corregido' : 'El segundo cliente';
    await test.step(`${actor} solo ve su propio pedido`, async () => {
      await page.goto('/my-orders');
      await expect(page.getByRole('article')).toHaveCount(1);
      await expect(page.getByRole('article')).toContainText(own.name);
      await expect(page.getByRole('article')).not.toContainText(other.name);
    });

    await test.step(`${actor} no puede acceder al inventario administrativo`, async () => {
      await page.goto('/admin/inventory');
      await expect(page).toHaveURL(/\/admin\/sign-in$/);
    });
  }
});
