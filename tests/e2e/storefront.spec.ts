import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';

test('Visitante: ve al final la prenda vendida con su cinta central y puede comprarla tras la reposición', async ({
  page,
  data,
  clothes,
  db,
}) => {
  const sold = await data.product({
    stock: 0,
    price: 1000,
    additionalImages: [clothes[0]!.additionalImages[0] ?? clothes[1]!.image],
  });
  const available = await data.product({ stock: 1, price: 2000 });
  const catalog = `/products?q=${data.key}&sort=price-asc#catalog-results`;
  const cards = page.getByRole('article');
  const ribbon = cards.last().locator('.sold-ribbon');

  await test.step('El visitante ordena por precio y ve primero la prenda disponible aunque cueste más', async () => {
    await page.goto(catalog);
    await expect(cards.getByRole('heading')).toHaveText([available.name, sold.name]);
    await expect(cards.first().locator('.sold-ribbon')).toHaveCount(0);
    await expect(cards.last().locator('.product-cart-button')).toBeDisabled();
    await expect(ribbon).toHaveText('Vendido');
    const centered = await ribbon.evaluate((el) => {
      const band = el.getBoundingClientRect();
      const image = el.closest('article')!.querySelector('img')!.getBoundingClientRect();
      const matrix = new DOMMatrix(getComputedStyle(el).transform);
      return {
        x: Math.round(Math.abs(band.left + band.width / 2 - image.left - image.width / 2)),
        y: Math.round(Math.abs(band.top + band.height / 2 - image.top - image.height / 2)),
        angle: Math.round((Math.atan2(matrix.b, matrix.a) * 180) / Math.PI),
      };
    });
    expect(centered).toEqual({ x: 0, y: 0, angle: -45 });
  });

  await test.step('El visitante abre la foto en el celular y sigue viendo la cinta al cambiar de imagen', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await cards.last().getByRole('img').click();
    const detailRibbon = page.locator('.detail-gallery .sold-ribbon');
    await expect(detailRibbon).toHaveText('Vendido');
    await page.getByRole('button', { name: `${sold.name}, foto 2 de 2` }).click();
    await expect(page.getByRole('img', { name: `${sold.name}, foto 2 de 2` })).toBeVisible();
    await expect(detailRibbon).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Agregar al carrito', exact: true }),
    ).toBeDisabled();
    await page.getByRole('link', { name: 'English' }).click();
    await expect(detailRibbon).toHaveText('Sold');
  });

  await test.step('Tras la reposición, el visitante vuelve a encontrar la prenda por precio, sin cinta y con el carrito habilitado', async () => {
    await db.product.update({ where: { id: sold.id }, data: { stock: 1 } });
    await page.goto(catalog);
    await expect(cards.getByRole('heading')).toHaveText([sold.name, available.name]);
    await expect(cards.locator('.sold-ribbon')).toHaveCount(0);
    await expect(cards.first().locator('.product-cart-button')).toBeEnabled();
  });
});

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
  const revised = await data.product({ price: 2_000, stock: 2 });
  const sold = await data.product({ price: 5_000, stock: 1 });
  const page = await actors.customer(await data.customer('Cliente'));
  const summary = page.getByRole('complementary', { name: 'Tu cotización' });
  const row = (name: string) => page.getByRole('article').filter({ hasText: name });
  const submit = page.getByRole('button', { name: 'Enviar cotización' });
  await test.step('El cliente agrega dos productos al carrito y comprueba el total inicial', async () => {
    for (const product of [revised, sold]) {
      await page.goto('/products/' + product.slug);
      await page.getByRole('button', { name: 'Agregar al carrito' }).click();
      await expect(page.getByRole('link', { name: 'Ver carrito' })).toBeVisible();
    }
    await page.getByRole('link', { name: 'Ver carrito' }).click();
    await expect(summary).toContainText('Total Bs 70,00');
  });

  await test.step('El cliente ajusta la cantidad desde el celular y ve el límite de existencias y el nuevo total', async () => {
    await page.setViewportSize({ width: 390, height: 780 });
    const item = row(revised.name);
    await expect(item.getByRole('link', { name: revised.name })).toHaveAttribute(
      'href',
      '/products/' + revised.slug,
    );
    const increase = item.getByRole('button', { name: /Aumentar cantidad/ });
    await increase.click();
    await expect(item.getByRole('spinbutton')).toHaveValue('2');
    await expect(increase).toBeDisabled();
    await expect(summary).toContainText('Total Bs 90,00');
    await expect(submit).toBeInViewport();
    await item.getByRole('button', { name: /Reducir cantidad/ }).click();
    await expect(summary).toContainText('Total Bs 70,00');
  });

  // El precio y las existencias cambian mientras el cliente tiene abierto el carrito.
  await db.product.update({ where: { id: revised.id }, data: { price: 2_500 } });
  await db.product.update({ where: { id: sold.id }, data: { stock: 0 } });

  await test.step('El cliente recarga el carrito y ve por qué no puede enviar la cotización', async () => {
    await page.reload();
    await expect(row(sold.name)).toContainText('Este producto ya no está disponible.');
    await expect(row(revised.name)).toContainText('El precio cambió.');
    await expect(summary).toContainText('Total Bs 25,00');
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
    await expect(row(revised.name)).toContainText('Total Bs 25,00');
    await expect(row(revised.name)).toContainText('Pendiente');
    await expect(row(sold.name)).toHaveCount(0);
  });

  await test.step('El cliente vuelve al carrito y lo encuentra vacío', async () => {
    await page.goto('/cart');
    await expect(page.getByText('Tu carrito está vacío.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Explorar productos' })).toHaveAttribute(
      'href',
      '/products',
    );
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
    const order = orders.getByRole('article').filter({ hasText: product.name });
    await expect(order).toContainText('Total Bs 25,00');
    await expect(order).toContainText('Rechazada');
  });

  await test.step('El vendedor comprueba que no se registró una venta para el cliente', async () => {
    await adminPage.goto('/admin/sales');
    await adminPage.getByRole('searchbox', { name: 'Cliente', exact: true }).fill(customer.name);
    await expect(adminPage.getByText('No hay resultados para estos filtros.')).toBeVisible();
  });
});
