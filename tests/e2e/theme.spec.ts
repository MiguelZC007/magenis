import { expect, test } from './fixtures';

test('Visitante: sigue el tema del sistema y conserva su elección al cambiar de idioma y entrar a Administración', async ({
  page,
}) => {
  const body = page.locator('body');
  const dark = 'rgb(28, 21, 33)';
  const light = 'rgb(255, 255, 255)';
  await test.step('El visitante ve el catálogo con el tema de su dispositivo y lo ve cambiar en vivo', async () => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/products');
    await expect(body).toHaveCSS('background-color', dark);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(body).toHaveCSS('background-color', light);
  });

  await test.step('El visitante elige Oscuro con el teclado y conserva el tema al recargar', async () => {
    const trigger = page.getByRole('button', { name: 'Tema actual: Sistema' });
    await trigger.press('Enter');
    await expect(page.getByRole('menuitemradio', { name: 'Sistema', checked: true })).toBeFocused();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Tema actual: Oscuro' })).toBeFocused();
    await expect(body).toHaveCSS('background-color', dark);
    await page.reload();
    await expect(body).toHaveCSS('background-color', dark);
  });

  await test.step('El visitante cambia a inglés y abre el acceso administrativo en modo oscuro', async () => {
    await page.getByRole('link', { name: 'English' }).click();
    await page.getByRole('contentinfo').getByRole('link', { name: 'Administration' }).click();
    await expect(page).toHaveURL(/\/en\/admin\/sign-in$/);
    await expect(body).toHaveCSS('background-color', dark);
    await expect(page.getByRole('button', { name: 'Current theme: Dark' })).toBeVisible();
  });

  await test.step('El visitante fija el modo claro y vuelve a seguir al sistema desde la tienda', async () => {
    await page.getByRole('button', { name: 'Current theme: Dark' }).click();
    await page.getByRole('menuitemradio', { name: 'Light' }).click();
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/cart');
    await expect(body).toHaveCSS('background-color', light);
    await page.getByRole('button', { name: 'Tema actual: Claro' }).click();
    await page.getByRole('menuitemradio', { name: 'Sistema' }).click();
    await expect(body).toHaveCSS('background-color', dark);
  });
});

test('Administrador: cambia a oscuro en el panel y conserva el tema al visitar la tienda en celular', async ({
  adminPage,
}) => {
  await test.step('El administrador activa el modo oscuro en el panel', async () => {
    await adminPage.setViewportSize({ width: 390, height: 844 });
    await adminPage.goto('/admin');
    await adminPage.getByRole('button', { name: 'Tema actual: Sistema' }).click();
    await adminPage.getByRole('menuitemradio', { name: 'Oscuro' }).click();
    await expect(adminPage.getByRole('complementary')).toHaveCSS(
      'background-color',
      'rgb(58, 43, 69)',
    );
  });

  await test.step('El administrador encuentra el selector y los accesos de la tienda en una pantalla estrecha', async () => {
    await adminPage.setViewportSize({ width: 320, height: 720 });
    await adminPage.goto('/products');
    await expect(adminPage.getByRole('button', { name: 'Tema actual: Oscuro' })).toBeInViewport();
    await expect(adminPage.getByRole('link', { name: 'Carrito', exact: true })).toBeInViewport();
    await expect(adminPage.getByRole('link', { name: 'English' })).toBeInViewport();
    await expect
      .poll(() => adminPage.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(320);
  });
});
