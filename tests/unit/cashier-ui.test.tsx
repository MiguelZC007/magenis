// @vitest-environment jsdom
import './web-setup';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import CheckoutPage from '../../apps/web/src/app/[locale]/admin/(protected)/checkout/page';
import { Panel } from '../../apps/web/src/features/admin/panel';
import { QuotationList } from '../../apps/web/src/features/orders/quotation-list';
import { ApiError, type RequestOptions } from '../../apps/web/src/lib/api/request';
import {
  API_ENDPOINTS,
  type Endpoint,
  type ManualSaleDetails,
} from '../../packages/api-contract/src';

const network = vi.hoisted(() => ({
  authenticated: vi.fn(),
  lookup: vi.fn(),
  customer: vi.fn(),
  sale: vi.fn(),
}));
vi.mock('@/lib/api/session', () => ({ authenticated: network.authenticated }));

const buyer = { id: 'customer', name: 'Ana', phone: '+59171234567' };
const product = { id: 'product', name: 'Abrigo', amount: 2_000, stock: 2 };
const other = { id: 'other', name: 'Bolso', amount: 1_000, stock: 10 };
const page = (items: unknown[], current = 1, total = items.length) => ({
  items,
  total,
  page: current,
  pageSize: 10,
  hasMore: total > current * 10,
});

beforeEach(() => {
  network.lookup.mockReset().mockResolvedValue({ customer: buyer });
  network.customer.mockReset();
  network.sale.mockReset();
  network.authenticated
    .mockReset()
    .mockImplementation(async (route: Endpoint, options: RequestOptions) => {
      if (route === API_ENDPOINTS.customers.lookup) return network.lookup(options.query);
      if (route === API_ENDPOINTS.customers.page) return page([{ ...buyer, detail: buyer.phone }]);
      if (route === API_ENDPOINTS.customers.create) return network.customer(options.body);
      if (route === API_ENDPOINTS.inventory.sources)
        return [{ lotId: null, lotNumber: null, quantity: product.stock }];
      if (route === API_ENDPOINTS.sales.create) return network.sale(options.body);
      return page([product, other]);
    });
});

const button = (name: string) => screen.getByRole('button', { name });
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
const submit = (name: string) => fireEvent.submit(button(name).closest('form')!);
const customerSearch = 'Buscar cliente por nombre o celular';
async function addProduct(name: string) {
  fill('Buscar un producto', name);
  fireEvent.click(await screen.findByRole('option', { name: new RegExp(name) }));
}

it('revalida el stock y registra solo el lote elegido tras cancelar el primer intento', async () => {
  render(<CheckoutPage />);
  fill(customerSearch, 'Ana');
  fireEvent.click(await screen.findByRole('option', { name: /Ana.*71234567/ }));
  await addProduct('Abrigo');
  const sources = [
    { lotId: 'a', lotNumber: 1, quantity: 1 },
    { lotId: null, lotNumber: null, quantity: 1 },
  ];
  network.authenticated
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce(sources)
    .mockResolvedValueOnce(sources);
  network.sale.mockResolvedValue({ id: 'sale', subtotal: 2000, discountAmount: 0, total: 2000 });
  fireEvent.click(button('Confirmar venta'));
  expect((await screen.findByRole('alert')).textContent).toContain('No hay suficientes unidades');
  fireEvent.click(button('Confirmar venta'));
  fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
  expect(network.sale).not.toHaveBeenCalled();
  fireEvent.click(button('Confirmar venta'));
  const dialog = await screen.findByRole('dialog');
  submit('Confirmar y descontar');
  expect(network.sale).not.toHaveBeenCalled();
  fill('Lote n.º 1 (1 disponibles)', '0');
  expect(within(dialog).getByText('Pendientes de asignar: 1')).toBeTruthy();
  fill('Lote n.º 1 (1 disponibles)', '1');
  fireEvent.click(button('Confirmar y descontar'));
  await screen.findByRole('heading', { name: 'Venta registrada' });
  expect(network.sale).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      customerId: buyer.id,
      items: [
        expect.objectContaining({ productId: product.id, origins: [{ lotId: 'a', quantity: 1 }] }),
      ],
    }),
  );
});

it('permite crear desde la búsqueda vacía y evita duplicar el alta de una cuenta en conflicto', async () => {
  network.authenticated.mockResolvedValueOnce(page([]));
  network.customer.mockRejectedValue(new ApiError('ALREADY_EXISTS', 409));
  network.lookup.mockResolvedValue({ customer: null });
  render(<CheckoutPage />);
  fill(customerSearch, 'Ana');
  fireEvent.click(
    await screen.findByRole('option', { name: /No se encontraron clientes.*Crear cliente/ }),
  );
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByDisplayValue('Ana')).toBeTruthy();
  fill('Número de celular', buyer.phone);
  fill('Contraseña', 'clave-de-prueba');
  submit('Crear cliente');
  submit('Crear cliente');
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect((await screen.findByRole('alert')).textContent).toContain('ya existe');
  expect(network.customer).toHaveBeenCalledOnce();
  expect(screen.queryByText('Usar cliente existente')).toBeNull();
  fireEvent.keyDown(dialog, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('evita sumar descuentos de caja a las ofertas del catálogo', async () => {
  render(<CheckoutPage />);
  await addProduct('Bolso');
  fill('Aplicar descuento', 'SALE');
  fill('Unidad para Descuento sobre el total', 'PERCENT');
  fill('Descuento sobre el total', '10');
  expect(screen.getByText('Bs 9,00')).toBeTruthy();
  network.authenticated.mockResolvedValueOnce(page([{ ...product, offerPrice: 1500 }]));
  await addProduct('Abrigo');
  expect(screen.getByRole('alert').textContent).toContain('Quita el descuento sobre el total');
  fireEvent.click(button('Quitar descuentos'));
  fill('Aplicar descuento', 'PRODUCT');
  expect(screen.queryByLabelText('Descuento de Abrigo')).toBeNull();
  fill('Descuento de Bolso', '1');
  expect(screen.getByText('Bs 24,00')).toBeTruthy();
});

it('preserves the pending request across an uncertain result and releases it after a stock rejection', async () => {
  network.sale
    .mockRejectedValueOnce(new ApiError('INSUFFICIENT_STOCK', 409))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ id: 'sale', subtotal: 4_000, discountAmount: 500, total: 3_500 });
  render(<CheckoutPage />);
  fill(customerSearch, 'Ana');
  fireEvent.click(await screen.findByRole('option', { name: /Ana.*71234567/ }));
  expect(network.authenticated).toHaveBeenCalledWith(API_ENDPOINTS.customers.page, {
    query: { state: 'active', q: 'Ana', page: '1', pageSize: '10' },
    signal: expect.any(AbortSignal),
  });
  await addProduct('Abrigo');
  await addProduct('Bolso');
  await addProduct('Abrigo');
  await addProduct('Abrigo');
  const quantity = screen.getByLabelText('Cantidad de Abrigo') as HTMLInputElement;
  expect(quantity.value).toBe('2');
  fireEvent.click(button('Quitar Bolso'));
  fill('Cantidad de Abrigo', '3');
  expect(button('Confirmar venta').hasAttribute('disabled')).toBe(true);
  expect(screen.getByText('Ingresa una cantidad de 1 a 2.')).toBeTruthy();
  fill('Cantidad de Abrigo', '2');
  fill('Precio unitario de Abrigo (Bs)', '20.001');
  expect(button('Confirmar venta').hasAttribute('disabled')).toBe(true);
  fill('Precio unitario de Abrigo (Bs)', '20,00');
  fill('Aplicar descuento', 'PRODUCT');
  fill('Descuento de Abrigo', '45');
  expect(button('Confirmar venta').hasAttribute('disabled')).toBe(true);
  fireEvent.click(button('Quitar descuentos'));
  fill('Aplicar descuento', 'SALE');
  fill('Descuento sobre el total', '5');
  fireEvent.click(button('Confirmar venta'));
  expect((await screen.findByRole('alert')).textContent).toBe('No hay suficientes unidades.');
  expect(quantity.value).toBe('2');
  fireEvent.click(button('Confirmar venta'));
  const retry = await screen.findByRole('button', { name: 'Reintentar confirmación' });
  await waitFor(() => expect(retry.hasAttribute('disabled')).toBe(false));
  fireEvent.click(retry);
  await screen.findByRole('heading', { name: 'Venta registrada' });
  expect(network.sale.mock.calls[0]?.[0].requestId).not.toBe(
    network.sale.mock.calls[1]?.[0].requestId,
  );
  expect(network.sale.mock.calls[1]).toEqual(network.sale.mock.calls[2]);
  expect(screen.getByText('Bs 35,00')).toBeTruthy();
  fireEvent.click(button('Nueva venta'));
  expect(screen.queryByText('Ana')).toBeNull();
  expect(screen.getByText('Busca y agrega un producto para empezar.')).toBeTruthy();
});

it('offers the existing account when the phone was registered while the modal was open', async () => {
  network.customer
    .mockRejectedValueOnce(new ApiError('INVALID_INPUT', 400))
    .mockRejectedValueOnce(new ApiError('ALREADY_EXISTS', 409));
  render(<CheckoutPage />);
  fill(customerSearch, ' 71234567 ');
  fireEvent.click(button('Nuevo cliente'));
  expect(within(screen.getByRole('dialog')).getByDisplayValue('71234567')).toBeTruthy();
  fill('Nombre', ' Nueva cuenta ');
  fill('Contraseña', ' clave-prueba ');
  submit('Crear cliente');
  await screen.findByRole('alert');
  submit('Crear cliente');
  await screen.findByRole('button', { name: 'Usar cliente existente' });
  expect(network.lookup).toHaveBeenCalledWith({ phone: '71234567' });
  submit('Usar cliente existente');
  await screen.findByText('Ana');
  expect(network.customer).toHaveBeenCalledWith({
    phone: '71234567',
    name: ' Nueva cuenta ',
    password: ' clave-prueba ',
  });
  fireEvent.click(button('Cambiar cliente'));
  expect(screen.getByLabelText(customerSearch)).toBeTruthy();
});

it('prefills the name and keeps the discounted cart when cancelling and creating a customer', async () => {
  network.customer.mockResolvedValue(buyer);
  render(<CheckoutPage />);
  await addProduct('Abrigo');
  fill('Aplicar descuento', 'SALE');
  fill('Descuento sobre el total', '5');
  fill(customerSearch, buyer.name);
  fireEvent.click(button('Nuevo cliente'));
  expect(within(screen.getByRole('dialog')).getByDisplayValue(buyer.name)).toBeTruthy();
  fireEvent.click(button('Cancelar'));
  expect(screen.getByText('Bs 15,00')).toBeTruthy();
  fireEvent.click(button('Nuevo cliente'));
  fill('Número de celular', buyer.phone);
  fill('Contraseña', 'clave-de-prueba');
  fireEvent.click(button('Mostrar contraseña'));
  expect(screen.getByLabelText('Contraseña').getAttribute('type')).toBe('text');
  fireEvent.click(button('Ocultar contraseña'));
  expect(screen.getByLabelText('Contraseña').getAttribute('type')).toBe('password');
  submit('Crear cliente');
  await screen.findByText(buyer.phone);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByText('Bs 15,00')).toBeTruthy();
  expect(button('Confirmar venta').hasAttribute('disabled')).toBe(false);
});

it('retries the server search and applies the returned offer without filtering by name locally', async () => {
  network.authenticated
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(page([{ ...product, offerPrice: 1500 }]));
  render(<CheckoutPage />);
  fill('Buscar un producto', 'ropa');
  fireEvent.click(await screen.findByRole('option', { name: /Volver a intentar/ }));
  const option = await screen.findByRole('option', { name: /Abrigo/ });
  expect(option.textContent).toContain('Bs 15,00');
  fireEvent.click(option);
  const price = screen.getByLabelText('Precio unitario de Abrigo (Bs)') as HTMLInputElement;
  expect(price.value).toBe('15,00');
  expect(price.readOnly).toBe(true);
  expect(network.authenticated).toHaveBeenCalledTimes(2);
});

it('paginates matching products with stock and clears stale results when the search changes', async () => {
  network.authenticated.mockImplementation(async (_: Endpoint, options: RequestOptions) => {
    if (options.query?.q !== 'ropa') return page([]);
    return options.query.page === '2'
      ? page([other, { id: 'missing', name: 'Sin precio', stock: 2 }], 2, 12)
      : page([product], 1, 12);
  });
  render(<CheckoutPage />);
  fill('Buscar un producto', 'ropa');
  await screen.findByRole('option', { name: /Abrigo/ });
  expect(network.authenticated).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('option', { name: 'Siguiente' }));
  await screen.findByRole('option', { name: /Bolso/ });
  expect(screen.queryByRole('option', { name: /Sin precio/ })).toBeNull();
  expect(network.authenticated).toHaveBeenCalledWith(API_ENDPOINTS.catalog.products.page, {
    query: { state: 'active', stock: 'yes', q: 'ropa', page: '2', pageSize: '10' },
    signal: expect.any(AbortSignal),
  });
  fireEvent.click(screen.getByRole('option', { name: 'Anterior' }));
  await screen.findByRole('option', { name: /Abrigo/ });
  fill('Buscar un producto', 'otro término');
  expect(screen.queryByRole('option', { name: /Abrigo/ })).toBeNull();
  await screen.findByText('No se encontraron productos.');
});

it('renders the stored sale amounts in the admin and the customer order history', async () => {
  const manualSale: ManualSaleDetails = {
    subtotal: 3_000,
    discountAmount: 100,
    total: 2_900,
    lines: [
      {
        productId: 'product',
        name: 'Abrigo',
        quantity: 1,
        unitPrice: 2_000,
        subtotal: 2_000,
        discountAmount: 100,
        total: 1_900,
      },
      {
        productId: 'other',
        name: 'Bolso',
        quantity: 1,
        unitPrice: 1_000,
        subtotal: 1_000,
        discountAmount: 0,
        total: 1_000,
      },
    ],
  };
  network.authenticated.mockImplementation(async (route: Endpoint) =>
    route === API_ENDPOINTS.sales.page
      ? page([{ id: 'sale', name: 'Ana', state: 'APPROVED', amount: 2_900, manualSale }])
      : [
          {
            id: 'order',
            customerName: 'Ana',
            status: 'CANCELLED',
            total: 2_900,
            lines: manualSale.lines.map(({ name, quantity, unitPrice }) => ({
              name,
              quantity,
              price: unitPrice,
            })),
            manualSale,
          },
        ],
  );
  const { unmount } = render(<Panel section="sales" />);
  const adminRecord = await screen.findByRole('row', { name: /Ana/ });
  expect(screen.getByRole('columnheader', { name: 'Cliente' })).toBeTruthy();
  expect(screen.getByRole('columnheader', { name: 'Total' })).toBeTruthy();
  expect(within(adminRecord).getByRole('rowheader', { name: 'Ana' })).toBeTruthy();
  expect(within(adminRecord).getByRole('cell', { name: 'Bs 29,00' })).toBeTruthy();
  expect(within(adminRecord).getByText('Completada')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Nueva venta' }).getAttribute('href')).toBe(
    '/admin/checkout',
  );
  fireEvent.click(within(adminRecord).getByRole('button', { name: 'Ver más' }));
  const detail = within(screen.getByRole('dialog', { name: 'Venta · Ana' }));
  expect(detail.getByText('Abrigo')).toBeTruthy();
  expect(detail.getByText('1 × Bs 20,00 − Bs 1,00')).toBeTruthy();
  expect(detail.getByText('Bs 19,00')).toBeTruthy();
  unmount();
  render(<QuotationList />);
  const order = await screen.findByRole('article');
  expect(within(order).getByText('Total Bs 29,00')).toBeTruthy();
  expect(within(order).getByText('Anulada')).toBeTruthy();
  fireEvent.click(within(order).getByRole('button', { name: 'Ver detalle' }));
  const receipt = within(screen.getByRole('dialog', { name: 'Venta #ORDER' }));
  expect(receipt.getByText('Esta venta fue anulada.')).toBeTruthy();
  expect(receipt.getByText('Bolso')).toBeTruthy();
  expect(receipt.getByText('1 × Bs 10,00')).toBeTruthy();
  expect(receipt.getByText('Bs 29,00')).toBeTruthy();
});

it('keeps a single sale total next to the mobile confirmation', async () => {
  vi.mocked(window.matchMedia).mockImplementation(
    (query) =>
      ({
        matches: true,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as never,
  );
  render(<CheckoutPage />);
  const summary = screen.getByRole('complementary', { name: 'Resumen de venta' });
  expect(within(summary).getAllByText('Total', { exact: true })).toHaveLength(1);
  const confirmation = within(summary).getByRole('button', { name: 'Confirmar venta' });
  expect(confirmation.parentElement?.textContent).toContain('Bs 0,00');
  await addProduct('Abrigo');
  fill('Precio unitario de Abrigo (Bs)', '21474836,48');
  expect(confirmation.parentElement?.textContent).toContain('—');
  expect(screen.getByLabelText('Precio unitario de Abrigo (Bs)').getAttribute('aria-invalid')).toBe(
    'true',
  );
});
