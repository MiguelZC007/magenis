// @vitest-environment jsdom
import './web-setup';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MyOrders, {
  metadata as ordersMetadata,
} from '../../apps/web/src/app/[locale]/(storefront)/(account)/my-orders/page';
import Cart, {
  metadata as cartMetadata,
} from '../../apps/web/src/app/[locale]/(storefront)/cart/page';
import { AdminAccess } from '../../apps/web/src/features/admin/admin-access';
import { Editor } from '../../apps/web/src/features/admin/editor';
import { AdminQuotations, Panel } from '../../apps/web/src/features/admin/panel';
import { AuthForm } from '../../apps/web/src/features/auth/auth-form';
import { AddProduct } from '../../apps/web/src/features/cart/add-product';
import { CartPage } from '../../apps/web/src/features/cart/cart-page';
import { loadCart, saveCart } from '../../apps/web/src/features/cart/selection';
import { QuotationList } from '../../apps/web/src/features/orders/quotation-list';
import { ApiError } from '../../apps/web/src/lib/api/request';
import { API_ENDPOINTS } from '../../packages/api-contract/src';
import { routing } from './web-setup';

const network = vi.hoisted(() => ({ request: vi.fn(), authenticated: vi.fn(), remember: vi.fn() }));
vi.mock('@/lib/api/request', async (original) => ({
  ...(await original()),
  request: network.request,
}));
vi.mock('@/lib/api/session', () => ({
  authenticated: network.authenticated,
  remember: network.remember,
}));
const product = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Product',
  price: 100,
  canAdd: true,
};
const line = {
  productId: product.id,
  name: 'Product',
  expectedPrice: 100,
  quantity: 1,
  availableStock: 2,
  price: 100,
  subtotal: 100,
  issue: null,
};
const review = { lines: [line], total: 100, canSubmit: true };
const quote = {
  id: 'q',
  status: 'PENDING',
  customerName: 'Ana',
  lines: [{ name: 'Product', quantity: 1, price: 100 }],
  total: 100,
};
beforeEach(() => {
  network.request.mockReset();
  network.authenticated.mockReset();
  network.remember.mockReset();
});

describe('adding products', () => {
  it('serializes additions and reports success', async () => {
    network.request.mockResolvedValue(review);
    render(<AddProduct product={product} />);
    fireEvent.click(screen.getByRole('button', { name: 'Agregar al carrito' }));
    await screen.findByRole('status');
    expect(loadCart().items[0]?.quantity).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Agregar al carrito' }));
    await waitFor(() => expect(loadCart().items[0]?.quantity).toBe(2));
    expect(screen.getByRole('link', { name: 'Ver carrito' }).getAttribute('href')).toBe('/cart');
  });
  it.each([undefined, 'UNAVAILABLE', 'INSUFFICIENT_STOCK'])(
    'shows server rejection and keeps the cart intact',
    async (issue) => {
      network.request.mockResolvedValue({ ...review, lines: issue ? [{ ...line, issue }] : [] });
      render(<AddProduct product={product} iconOnly />);
      fireEvent.click(screen.getByRole('button'));
      await screen.findByRole('alert');
      expect(loadCart().items).toEqual([]);
    },
  );
  it('disables sold products and accepts an updated reference price', async () => {
    network.request.mockResolvedValue({ ...review, lines: [{ ...line, issue: 'PRICE_CHANGED' }] });
    const { rerender } = render(<AddProduct product={{ ...product, canAdd: false }} iconOnly />);
    expect(screen.getByRole('button').hasAttribute('disabled')).toBe(true);
    rerender(<AddProduct product={product} iconOnly />);
    fireEvent.click(screen.getByRole('button'));
    await screen.findByRole('status');
    expect(loadCart().items).toHaveLength(1);
  });
});
describe('cart management', () => {
  it('mantiene el carrito y el historial fuera del índice de buscadores', () => {
    for (const metadata of [cartMetadata, ordersMetadata]) {
      expect(metadata.robots).toEqual({ index: false, follow: false });
    }
  });
  it('recalcula el ahorro al cambiar cantidades y excluye la prenda retirada', async () => {
    const missing = { productId: crypto.randomUUID(), quantity: 1, expectedPrice: 500 };
    saveCart([{ productId: product.id, quantity: 1, expectedPrice: 100 }, missing]);
    network.request.mockImplementation(async (_, { body: { items } }) => {
      const quantity = items[0].quantity;
      return {
        lines: [
          {
            ...line,
            slug: 'abrigo',
            image: '/coat.jpg',
            originalPrice: 150,
            quantity,
            subtotal: 100 * quantity,
          },
          { ...missing, availableStock: 0, name: '', issue: 'UNAVAILABLE', subtotal: 0 },
        ],
        total: 100 * quantity,
        canSubmit: false,
      };
    });
    render(<CartPage />);
    await screen.findByText('Fuera del total');
    expect(screen.getByRole('link', { name: product.name }).getAttribute('href')).toBe(
      '/products/abrigo',
    );
    expect(screen.getByRole('button', { name: 'Enviar cotización' }).hasAttribute('disabled')).toBe(
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: /Aumentar cantidad de Product$/ }));
    await screen.findByText('Ahorras Bs 1,00');
    expect(loadCart().items[1]).toEqual(missing);
    fireEvent.click(screen.getByRole('button', { name: /Reducir cantidad de Product$/ }));
    await screen.findByText('Ahorras Bs 0,50');
    const input = screen.getByRole('spinbutton', { name: /· Product$/ });
    input.focus();
    fireEvent.change(input, { target: { value: '2' } });
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    expect(loadCart().items[0]?.quantity).toBe(1);
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(loadCart().items[0]?.quantity).toBe(2));
  });
  it('handles loading and an empty cart', async () => {
    network.request.mockResolvedValue({ lines: [], total: 0, canSubmit: false });
    render(<Cart />);
    await screen.findByRole('link', { name: 'Explorar productos' });
    expect(screen.queryByRole('button', { name: 'Enviar cotización' })).toBeNull();
  });
  it('requires acknowledgment of changed prices, validates quantities and removes items', async () => {
    saveCart([{ productId: product.id, quantity: 1, expectedPrice: 100 }]);
    network.request.mockResolvedValue({
      ...review,
      canSubmit: false,
      lines: [{ ...line, issue: 'PRICE_CHANGED', price: 125 }],
    });
    render(<CartPage />);
    await screen.findByRole('button', { name: 'Aceptar precio actualizado' });
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar precio actualizado' }));
    await waitFor(() => expect(loadCart().items[0]?.expectedPrice).toBe(125));
    const quantity = screen.getByRole('spinbutton');
    fireEvent.change(quantity, { target: { value: '0' } });
    fireEvent.blur(quantity);
    expect((quantity as HTMLInputElement).value).toBe('1');
    fireEvent.change(quantity, { target: { value: '2' } });
    fireEvent.blur(quantity);
    await waitFor(() => expect(loadCart().items[0]?.quantity).toBe(2));
    fireEvent.change(quantity, { target: { value: '1' } });
    fireEvent.blur(quantity);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Quitar Product' }).hasAttribute('disabled')).toBe(
        false,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Quitar Product' }));
    await waitFor(() => expect(loadCart().items).toEqual([]));
  });
  it('clears after submission, preserves a concurrently changed cart and routes to orders', async () => {
    saveCart([{ productId: product.id, quantity: 1, expectedPrice: 100 }]);
    network.request.mockResolvedValue(review);
    network.authenticated.mockResolvedValue({});
    const { unmount } = render(<CartPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar cotización' }));
    await waitFor(() => expect(routing.push).toHaveBeenCalledWith('/my-orders'));
    expect(loadCart().items).toEqual([]);
    unmount();
    routing.push.mockClear();
    saveCart([{ productId: product.id, quantity: 1, expectedPrice: 100 }]);
    network.authenticated.mockImplementation(async () => {
      saveCart([{ productId: product.id, quantity: 2, expectedPrice: 100 }]);
    });
    render(<CartPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar cotización' }));
    await waitFor(() => expect(routing.push).toHaveBeenCalled());
    expect(loadCart().items[0]?.quantity).toBe(2);
  });
  it('prompts login on 401 and refreshes stale carts after other errors', async () => {
    network.request.mockResolvedValue(review);
    network.authenticated.mockRejectedValue(new ApiError('UNAUTHORIZED', 401));
    render(<CartPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar cotización' }));
    await waitFor(() => expect(routing.push).toHaveBeenCalledWith('/sign-in?from=cart'));
    network.authenticated.mockRejectedValue(new ApiError('CART_CHANGED', 409));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar cotización' }));
    await screen.findByRole('alert');
    network.request.mockRejectedValue(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Vaciar carrito' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Vaciar carrito' }).hasAttribute('disabled')).toBe(
        false,
      ),
    );
  });
});
describe('orders', () => {
  it('separa las ventas completadas de las cotizaciones y permite imprimir el comprobante', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const item = {
      ...line,
      originalPrice: 150,
      image: '/coat.jpg',
      slug: 'abrigo',
      unitPrice: 100,
      discountAmount: 10,
      total: 90,
    };
    network.authenticated.mockResolvedValue([
      quote,
      {
        ...quote,
        id: 'venta',
        createdAt: '2026-02-04T12:00:00Z',
        status: 'APPROVED',
        total: 90,
        lines: [item],
        manualSale: { lines: [item], subtotal: 100, discountAmount: 10, total: 90 },
      },
    ]);
    render(<QuotationList />);
    fireEvent.click(await screen.findByRole('button', { name: 'Completadas' }));
    expect(screen.queryByText('Cotización #Q')).toBeNull();
    expect(screen.getByText('Venta #VENTA')).toBeTruthy();
    expect(screen.getByText(/−Bs 0,10/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('¡Gracias por tu compra!')).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: 'Imprimir' }));
    expect(print).toHaveBeenCalledOnce();
    fireEvent.click(dialog.getByRole('button', { name: 'Cerrar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });
  it('distingue el historial vacío del acceso como administrador y los fallos de conexión', async () => {
    network.authenticated
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new ApiError('FORBIDDEN', 403))
      .mockRejectedValueOnce(new Error('offline'));
    const first = render(<MyOrders />);
    await screen.findByText('Todavía no tienes pedidos.');
    first.unmount();
    const second = render(<QuotationList />);
    expect(
      (await screen.findByRole('link', { name: 'Volver al panel' })).getAttribute('href'),
    ).toBe('/admin');
    expect(screen.getByRole('link', { name: 'Ingresar como cliente' }).getAttribute('href')).toBe(
      '/sign-in',
    );
    second.unmount();
    render(<QuotationList />);
    await screen.findByRole('alert');
    expect(screen.queryByRole('link')).toBeNull();
  });
  it('shows customer history and links to login when signed out', async () => {
    network.authenticated.mockResolvedValue([quote]);
    const { unmount } = render(<QuotationList />);
    await screen.findByRole('heading', { name: 'Cotización #Q' });
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle' }));
    const receipt = within(screen.getByRole('dialog', { name: 'Cotización #Q' }));
    expect(receipt.getByText('Tu cotización está pendiente de aprobación.')).toBeTruthy();
    expect(receipt.getByRole('button', { name: 'Imprimir' })).toBeTruthy();
    unmount();
    network.authenticated.mockRejectedValue(new ApiError('UNAUTHORIZED', 401));
    render(<QuotationList />);
    expect((await screen.findByRole('link')).getAttribute('href')).toBe('/sign-in');
  });
  it('approves, rejects and reloads pending admin quotations', async () => {
    network.authenticated.mockResolvedValue(testPage([quote]));
    render(<AdminQuotations />);
    fireEvent.click(await screen.findByRole('button', { name: 'Aprobar cotización' }));
    await waitFor(() =>
      expect(network.authenticated).toHaveBeenCalledWith(API_ENDPOINTS.quotations.approve, {
        params: { quotationId: 'q' },
      }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Rechazar cotización' }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Rechazar cotización' }),
    );
    await waitFor(() =>
      expect(network.authenticated).toHaveBeenCalledWith(API_ENDPOINTS.quotations.reject, {
        params: { quotationId: 'q' },
      }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Rechazar cotización' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(
      network.authenticated.mock.calls.filter(
        ([endpoint]) => endpoint === API_ENDPOINTS.quotations.reject,
      ),
    ).toHaveLength(1);
    const reject = await screen.findByRole('button', { name: 'Rechazar cotización' });
    network.authenticated.mockRejectedValue(new Error('offline'));
    fireEvent.click(reject);
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Rechazar cotización' }),
    );
    await screen.findByRole('alert');
  });
  it('handles empty histories and load failures', async () => {
    network.authenticated.mockResolvedValue(testPage([]));
    const { unmount } = render(<AdminQuotations />);
    await screen.findByText('Sin registros.');
    unmount();
    network.authenticated.mockRejectedValue(new Error('offline'));
    render(<QuotationList />);
    expect(await screen.findByRole('alert')).not.toBeNull();
  });
});
describe('authentication form', () => {
  it.each(['signIn', 'signUp', 'adminSignIn'] as const)(
    'submits %s and uses the correct destination',
    async (mode) => {
      network.request.mockResolvedValue({
        accessToken: 'token',
        user: { role: mode === 'adminSignIn' ? 'ADMIN' : 'CUSTOMER' },
      });
      render(<AuthForm mode={mode} from="cart" />);
      fireEvent.change(
        screen.getByLabelText(mode === 'adminSignIn' ? 'Correo electrónico' : 'Número de celular'),
        { target: { value: mode === 'adminSignIn' ? 'admin@example.com' : '69680252' } },
      );
      fireEvent.change(screen.getByLabelText('Contraseña'), {
        target: { value: 'password-fixture' },
      });
      if (mode === 'signUp')
        fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Ana' } });
      fireEvent.submit(document.querySelector('form')!);
      await waitFor(() => expect(network.remember).toHaveBeenCalled());
      expect(routing.replace).toHaveBeenCalledWith(mode === 'adminSignIn' ? '/admin' : '/cart');
    },
  );
  it('validates before requesting and displays API failures', async () => {
    network.request.mockRejectedValue(new ApiError('UNAUTHORIZED', 401));
    render(<AuthForm mode="signIn" />);
    fireEvent.submit(document.querySelector('form')!);
    await screen.findAllByText('Completa este campo.');
    expect(network.request).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Número de celular'), { target: { value: '69680252' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'wrong' } });
    fireEvent.submit(document.querySelector('form')!);
    expect(await screen.findByRole('alert')).not.toBeNull();
  });
});
describe('administrative access', () => {
  it.each(['resolved', 'rejected'])(
    'ignora una sesión tardía al salir del panel: %s',
    async (result) => {
      const pending = Promise.withResolvers<{ role: string }>();
      network.authenticated.mockReturnValueOnce(pending.promise);
      const view = render(<AdminAccess>Privado</AdminAccess>);
      view.unmount();
      if (result === 'resolved') pending.resolve({ role: 'CUSTOMER' });
      else pending.reject(new ApiError('FORBIDDEN', 403));
      await pending.promise.catch(() => undefined);
      expect(routing.replace).not.toHaveBeenCalled();
    },
  );
  it('allows enabled admins and redirects customer sessions', async () => {
    network.authenticated.mockResolvedValue({ role: 'ADMIN' });
    const { unmount } = render(
      <AdminAccess>
        <h1>Allowed</h1>
      </AdminAccess>,
    );
    await screen.findByRole('heading', { name: 'Allowed' });
    unmount();
    network.authenticated.mockResolvedValue({ role: 'CUSTOMER' });
    render(
      <AdminAccess>
        <h1>Hidden</h1>
      </AdminAccess>,
    );
    await waitFor(() => expect(routing.replace).toHaveBeenCalledWith('/admin/sign-in'));
    expect(screen.queryByRole('heading')).toBeNull();
  });
  it.each([
    new ApiError('UNAUTHORIZED', 401),
    new ApiError('FORBIDDEN', 403),
    new Error('offline'),
  ])('handles authorization or connection failures', async (error) => {
    network.authenticated.mockRejectedValue(error);
    render(
      <AdminAccess>
        <h1>Hidden</h1>
      </AdminAccess>,
    );
    await waitFor(() => expect(network.authenticated).toHaveBeenCalled());
    if (error instanceof ApiError) await waitFor(() => expect(routing.replace).toHaveBeenCalled());
    else await screen.findByRole('alert');
  });
});
describe('administrative editor and panels', () => {
  const row = {
    id: product.id,
    name: 'Product',
    active: true,
    image: '/cover.jpg',
    additionalImages: ['/photo.jpg'],
    amount: 100,
    cost: 50,
    categoryId: 'c',
    linkedIds: ['s'],
    description: 'Description',
    inQuotation: false,
    detail: 'admin@example.com',
    stock: 1,
  };
  function fill(name: string, value: string) {
    fireEvent.change(document.querySelector('[name="' + name + '"]')!, { target: { value } });
  }
  it('conserva las asociaciones inactivas del producto existente y oculta las ajenas', async () => {
    const inactive = { id: 'other', name: 'Archivada', active: false };
    network.authenticated.mockResolvedValue({
      categories: [{ id: 'c', name: 'Ropa', active: false }, inactive],
      subcategories: [{ id: 's', name: 'Invierno', active: false }, inactive],
    });
    const saved = vi.fn();
    render(
      <Editor
        section="products"
        row={{ ...row, stock: undefined }}
        saved={saved}
        close={vi.fn()}
      />,
    );
    fireEvent.submit(document.querySelector('form')!);
    expect(await screen.findByDisplayValue('Ropa')).toBeTruthy();
    expect(screen.getByDisplayValue('Invierno')).toBeTruthy();
    expect(screen.queryByText('Archivada')).toBeNull();
    expect(screen.getByText('Unidades disponibles: 0')).toBeTruthy();
    expect(network.authenticated).toHaveBeenCalledOnce();
    fireEvent.submit(document.querySelector('form')!);
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(network.authenticated).toHaveBeenLastCalledWith(API_ENDPOINTS.catalog.products.save, {
      body: expect.objectContaining({ categoryId: 'c', subcategoryIds: ['s'] }),
    });
  });
  it('bloquea los ajustes sin orígenes y muestra el fallo de inventario', async () => {
    network.authenticated.mockRejectedValueOnce(new Error('offline'));
    render(<Editor section="inventory" row={row} saved={vi.fn()} close={vi.fn()} />);
    await screen.findByRole('alert');
    fill('quantity', '2');
    expect(screen.getByRole('button', { name: 'Guardar' }).hasAttribute('disabled')).toBe(true);
    fireEvent.submit(document.querySelector('form')!);
    expect(network.authenticated).toHaveBeenCalledOnce();
  });
  it('filtra prendas por subcategoría y recupera la oferta al limpiar el filtro', async () => {
    network.authenticated.mockImplementation(async (endpoint, options) => {
      if (endpoint === API_ENDPOINTS.catalog.options)
        return {
          categories: [{ id: 'c', name: 'Ropa' }],
          subcategories: [{ id: 's', name: 'Verano' }],
        };
      if (options.query.subcategory) return testPage([]);
      return testPage([{ ...row, active: false, stock: undefined, offerPrice: 80 }]);
    });
    render(<Panel section="products" />);
    await screen.findByText('Despublicada');
    expect(screen.getByText('Bs 1,00').tagName).toBe('DEL');
    expect(screen.getByText('Bs 0,80')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    fireEvent.change(screen.getByLabelText('Subcategoría'), { target: { value: 's' } });
    await screen.findByText('No hay resultados para estos filtros.');
    expect(window.location.search).toBe('?subcategory=s');
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await screen.findByText('Despublicada');
    expect(window.location.search).toBe('');
  });
  it('conserva el detalle de una venta anulada sin desglose ni importe', async () => {
    network.authenticated.mockResolvedValue(
      testPage([
        {
          id: 'a',
          name: 'Ana',
          createdAt: '2026-05-01T12:00:00Z',
          state: 'CANCELLED',
          detail: 'Abrigo × 2',
        },
      ]),
    );
    render(<Panel section="sales" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver más' }));
    const detail = within(screen.getByRole('dialog'));
    expect(detail.getByRole('listitem').textContent).toBe('Abrigo × 2');
    expect(detail.getByText('Esta venta fue anulada.')).toBeTruthy();
    expect(detail.getAllByText('—')).toHaveLength(3);
  });
  it.each([
    'categories',
    'subcategories',
    'products',
    'customers',
    'administrators',
    'inventory',
    'sales',
  ] as const)('saves %s and closes after success', async (section) => {
    network.authenticated.mockImplementation(async (endpoint) =>
      endpoint === API_ENDPOINTS.catalog.options
        ? {
            categories: [
              { id: 'c', name: 'C', active: true },
              { id: 'second', name: 'Second', active: true },
            ],
            subcategories: [{ id: 's', name: 'S', active: true }],
          }
        : endpoint === API_ENDPOINTS.inventory.sources
          ? [{ lotId: null, lotNumber: null, quantity: 1 }]
          : {},
    );
    const saved = vi.fn(),
      close = vi.fn();
    render(<Editor section={section} row={row} saved={saved} close={close} />);
    if (section === 'products' || section === 'subcategories')
      await waitFor(() => expect(screen.queryAllByRole('option').length).toBeGreaterThan(1));
    if (section === 'inventory') {
      fireEvent.change(screen.getByLabelText('Tipo de ajuste'), { target: { value: 'remove' } });
      fill('quantity', '1');
      fill('reason', 'Adjustment');
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Guardar' }).hasAttribute('disabled')).toBe(
          false,
        ),
      );
    }
    fireEvent.submit(document.querySelector('form')!);
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(close).toHaveBeenCalled();
  });
  it('creates admins and reports form-validation and request errors', async () => {
    network.authenticated.mockResolvedValue({});
    const saved = vi.fn();
    render(<Editor section="administrators" row={null} saved={saved} close={vi.fn()} />);
    fill('name', 'Admin');
    fill('email', 'bad');
    fireEvent.submit(document.querySelector('form')!);
    await screen.findByRole('alert');
    expect(saved).not.toHaveBeenCalled();
    fill('email', 'a@example.com');
    fill('password', 'long-password');
    fireEvent.submit(document.querySelector('form')!);
    await waitFor(() => expect(saved).toHaveBeenCalled());
    network.authenticated.mockRejectedValue(new Error('offline'));
    fireEvent.submit(document.querySelector('form')!);
    await screen.findByRole('alert');
  });
  it('rejects a product without a cover', async () => {
    vi.mocked(window.matchMedia).mockImplementation(
      (query) =>
        ({
          matches: true,
          media: query,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }) as never,
    );
    network.authenticated.mockResolvedValue({
      categories: [{ id: 'c', name: 'C', active: true }],
      subcategories: [],
    });
    const saved = vi.fn();
    render(<Editor section="products" row={null} saved={saved} close={vi.fn()} />);
    expect(screen.getByRole('dialog').classList.contains('MuiDialog-paperFullScreen')).toBe(true);
    fill('name', 'Product');
    await screen.findAllByRole('option', { name: 'C' });
    fill('category', 'c');
    fireEvent.submit(document.querySelector('form')!);
    await screen.findByRole('alert');
    expect(saved).not.toHaveBeenCalled();
  });
  it('filters rows, opens editors and reloads after saving', async () => {
    network.authenticated.mockImplementation(async (endpoint, options) => {
      if (endpoint === API_ENDPOINTS.catalog.categories.page) {
        const items = [
          { ...row, state: 'ACTIVE' },
          { ...row, id: 'other', name: 'Other', state: 'INACTIVE' },
        ].filter((item) =>
          item.name.toLowerCase().includes((options?.query?.q ?? '').toLowerCase()),
        );
        return { items, total: items.length, page: 1, pageSize: 10, hasMore: false };
      }
      return {};
    });
    render(<Panel section="categories" />);
    await screen.findByText('Other');
    fireEvent.change(screen.getByLabelText(/Filtrar por nombre/), { target: { value: 'Product' } });
    await waitFor(() => expect(screen.queryByText('Other')).toBeNull());
    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    fireEvent.submit(document.querySelector('form')!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(await screen.findByRole('button', { name: 'Crear categoría' }));
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it.each([
    'products',
    'subcategories',
    'customers',
    'administrators',
    'inventory',
    'sales',
  ] as const)('renders %s administrative lists', async (section) => {
    network.authenticated.mockImplementation(async (endpoint) =>
      endpoint === API_ENDPOINTS.catalog.options
        ? { categories: [], subcategories: [] }
        : testPage([
            { ...row, state: 'ACTIVE' },
            { ...row, id: 'cancelled', name: 'Cancelled', state: 'CANCELLED' },
          ]),
    );

    render(<Panel section={section} />);
    await screen.findByText('Cancelled');
    expect(screen.getAllByRole('row')).toHaveLength(3);
    const action =
      section === 'sales'
        ? 'Anular venta'
        : section === 'inventory'
          ? 'Ajustar inventario'
          : 'Editar';
    fireEvent.click(screen.getByRole('button', { name: action }));
    await screen.findByRole('dialog');
  });
  it('returns to the last available page after a filtered record is disabled', async () => {
    const item = { ...row, name: 'First category', state: 'ACTIVE' };
    const last = { ...row, id: 'last', name: 'Last category', state: 'ACTIVE' };
    let disabled = false;
    network.authenticated.mockImplementation(async (endpoint, options) => {
      if (endpoint === API_ENDPOINTS.catalog.categories.save) {
        disabled = true;
        return {};
      }
      const page = Number(options.query.page);
      const pageSize = Number(options.query.pageSize);
      const total = disabled ? 10 : 11;
      const items = page === 1 ? [item] : disabled ? [] : [last];
      return { items, total, page, pageSize, hasMore: page * pageSize < total };
    });
    render(<Panel section="categories" />);
    await screen.findByText('First category');
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'active' } });
    await screen.findByText('First category');
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByText('Last category');
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    fireEvent.submit(document.querySelector('form')!);
    await screen.findByText('First category');
    expect(screen.queryByText('Last category')).toBeNull();
    expect(screen.getByRole('button', { name: 'Anterior' }).hasAttribute('disabled')).toBe(true);
    expect(network.authenticated).toHaveBeenLastCalledWith(
      API_ENDPOINTS.catalog.categories.page,
      expect.objectContaining({ query: { state: 'active', page: '1', pageSize: '10' } }),
    );
    fireEvent.change(screen.getByLabelText('Filas por página'), { target: { value: '25' } });
    await screen.findByText('First category');
    expect(network.authenticated).toHaveBeenLastCalledWith(
      API_ENDPOINTS.catalog.categories.page,
      expect.objectContaining({ query: { state: 'active', page: '1', pageSize: '25' } }),
    );
  });

  it('shows quotations, empty lists and login or connection errors', async () => {
    network.authenticated.mockResolvedValue(testPage([]));
    const { unmount } = render(<Panel section="quotations" />);
    await screen.findByText('Sin registros.');
    unmount();
    network.authenticated.mockRejectedValue(new ApiError('UNAUTHORIZED', 401));
    const login = render(<Panel section="products" />);
    await screen.findByRole('link', { name: 'Acceso administrativo' });
    login.unmount();
    network.authenticated.mockRejectedValue(new Error('offline'));
    render(<Panel section="categories" />);
    expect(await screen.findByRole('alert')).not.toBeNull();
  });
});

function testPage<T>(items: T[]) {
  return { items, total: items.length, page: 1, pageSize: 10, hasMore: false };
}
