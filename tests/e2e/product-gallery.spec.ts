import { expect, test } from './fixtures';

test.use({ hasTouch: true });

test('Visitante: ve la foto completa, amplía los detalles y cambia de foto sin conservar el zoom', async ({
  page,
  clothes,
  data,
}) => {
  const product = await data.product({
    additionalImages: [clothes[0]!.additionalImages[0] ?? clothes[1]!.image],
  });
  const enlarge = page.getByRole('button', { name: 'Ampliar foto' });
  const restore = page.getByRole('button', { name: 'Ver foto completa' });
  const cover = page.getByRole('img', { name: `${product.name}, foto 1 de 2` });

  await test.step('El visitante abre la ficha y ve la portada completa en escritorio', async () => {
    await page.goto(`/products/${product.slug}`);
    await cover.evaluate((img: HTMLImageElement) => img.decode());
    await expect(cover).toHaveCSS('object-fit', 'contain');
    await expect(cover).toBeInViewport({ ratio: 1 });
    await expect(cover).toHaveCSS('transform', 'none');
  });

  await test.step('El visitante amplía la portada y recupera la vista completa con Escape', async () => {
    await enlarge.click();
    await expect(cover).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
    await restore.press('Escape');
    await expect(cover).toHaveCSS('transform', 'none');
  });

  await test.step('El visitante toca la lupa en el celular y elige otra foto', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await enlarge.tap();
    await expect(restore).toBeVisible();
    await page.getByRole('button', { name: `${product.name}, foto 2 de 2` }).tap();
    const second = enlarge.getByRole('img', { name: `${product.name}, foto 2 de 2` });
    await second.evaluate((img: HTMLImageElement) => img.decode());
    await expect(second).toHaveCSS('object-fit', 'contain');
    await expect(second).toHaveCSS('transform', 'none');
    await expect(second).toBeInViewport({ ratio: 1 });
  });
});
