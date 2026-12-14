import { expect, test } from './fixtures';

test('Administrador: asigna una oferta exclusiva a varias prendas y el cliente conserva el precio cotizado', async ({
  data,
  adminPage,
  actors,
}) => {
  const first = await data.product({ stock: 2, price: 10000, cost: 8500 });
  const second = await data.product({ stock: 1, price: 15000, cost: 5000 });
  const customer = await actors.customer(await data.customer('Comprador'));
  const name = `${data.key} Temporada`;
  const other = `${data.key} Liquidación`;
  const row = adminPage.getByRole('row').filter({ hasText: name });
  const dialog = adminPage.getByRole('dialog');
  async function create(title: string) {
    await adminPage.getByRole('button', { name: 'Crear descuento' }).click();
    await dialog.getByLabel('Nombre de la promoción').fill(title);
    await dialog.getByLabel('Valor').fill('20');
    await dialog.getByRole('button', { name: 'Guardar' }).click();
    await expect(adminPage.getByRole('row').filter({ hasText: title })).toContainText('Activo');
  }
  await test.step('El administrador crea una promoción del 20 % y asigna las dos prendas desde el buscador', async () => {
    await adminPage.goto('/admin/discounts');
    await create(name);
    await row.getByRole('button', { name: 'Asignar productos' }).click();
    await dialog.getByRole('searchbox').fill(data.key);
    await dialog.getByRole('checkbox', { name: 'Seleccionar todos los disponibles (2)' }).check();
    await expect(dialog.getByText('Seleccionados: 2')).toBeVisible();
    await expect(dialog.getByText('Precio inferior al costo')).toBeVisible();
    await expect(dialog.getByText('Bs 80,00')).toBeVisible();
    await dialog.getByRole('button', { name: 'Guardar asignación' }).click();
    await expect(row.getByRole('cell', { name: '2', exact: true })).toBeVisible();
  });
  await test.step('El cliente filtra las ofertas y ve el precio original tachado en el catálogo y la ficha', async () => {
    await customer.goto(`/products?q=${data.key}&sort=price-asc`);
    const filter = customer.getByRole('checkbox', { name: 'En oferta' });
    await filter.click();
    await expect(customer).toHaveURL(/offers=1/);
    await expect(filter).toBeChecked();
    const cards = customer.getByRole('article');
    await expect(cards.getByRole('heading')).toHaveText([first.name, second.name]);
    await expect(cards.first().locator('del')).toHaveText('Bs 100,00');
    await expect(cards.first()).toContainText('−20%');
    await expect(cards.first()).toContainText('Bs 80,00');
    await customer.setViewportSize({ width: 390, height: 844 });
    await cards.first().getByRole('heading').click();
    await expect(customer.getByText('Ahorras Bs 20,00')).toBeVisible();
    await expect(
      customer.getByRole('article').filter({ hasText: first.name }).locator('del'),
    ).toHaveText('Bs 100,00');
  });
  await test.step('El cliente comprueba el ahorro y envía su cotización', async () => {
    await customer.getByRole('button', { name: 'Agregar al carrito', exact: true }).click();
    await customer.getByRole('link', { name: 'Ver carrito' }).click();
    await expect(customer.getByText('Ahorras Bs 20,00')).toBeVisible();
    await customer.getByRole('button', { name: 'Enviar cotización' }).click();
    await expect(customer).toHaveURL(/my-orders/);
  });
  await test.step('El administrador desactiva el descuento y ve las prendas bloqueadas en otra promoción', async () => {
    await row.getByRole('button', { name: 'Desactivar descuento' }).click();
    await dialog.getByRole('button', { name: 'Desactivar descuento' }).click();
    await expect(row).toContainText('Inactivo');
    await adminPage.setViewportSize({ width: 390, height: 844 });
    await create(other);
    await adminPage
      .getByRole('row')
      .filter({ hasText: other })
      .getByRole('button', { name: 'Asignar productos' })
      .click();
    await dialog.getByRole('searchbox').fill(data.key);
    await expect(dialog.getByRole('checkbox', { name: first.name })).toBeDisabled();
    await expect(dialog.getByRole('checkbox', { name: second.name })).toBeDisabled();
    await expect(dialog.getByText(`Asignado a ${name}`)).toHaveCount(2);
  });
  await test.step('El cliente ve el precio normal en el catálogo y mantiene su cotización rebajada', async () => {
    await customer.goto(`/products?q=${data.key}`);
    await expect(customer.getByRole('article').filter({ hasText: first.name })).toContainText(
      'Bs 100,00',
    );
    await expect(customer.locator('del')).toHaveCount(0);
    await customer.goto('/my-orders');
    await expect(customer.getByRole('article')).toContainText('Bs 80,00');
    await expect(customer.getByRole('article').locator('del')).toHaveText('Bs 100,00');
  });
});
