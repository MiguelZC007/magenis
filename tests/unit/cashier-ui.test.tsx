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

it('preserves the pending request across an uncertain result and releases it after a stock rejection', async () => {
  network.sale
    .mockRejectedValueOnce(new ApiError('INSUFFICIENT_STOCK', 409))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ id: 'sale', subtotal: 4_000, discountAmount: 500, total: 3_500 });
  render(<CheckoutPage />);
  fill('Número de celular', '71234567');
  submit('Buscar cliente');
  await screen.findByText('Ana');
  fill('Buscar un producto', 'abrigo');
  fireEvent.click(await screen.findByRole('button', { name: 'Agregar Abrigo' }));
  fireEvent.click(button('Agregar Bolso'));
  fireEvent.click(button('Agregar Abrigo'));
  fireEvent.click(button('Agregar Abrigo'));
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

it('selects the existing account when the phone was registered while the form was open', async () => {
  network.lookup
    .mockRejectedValueOnce(new ApiError('INVALID_PHONE', 400))
    .mockResolvedValueOnce({ customer: null })
    .mockResolvedValueOnce({ customer: buyer });
  network.customer
    .mockRejectedValueOnce(new ApiError('INVALID_INPUT', 400))
    .mockRejectedValueOnce(new ApiError('ALREADY_EXISTS', 409));
  render(<CheckoutPage />);
  fill('Número de celular', '1');
  submit('Buscar cliente');
  expect((await screen.findByRole('alert')).textContent).toBe('Ingresa un celular válido.');
  fill('Número de celular', ' 71234567 ');
  submit('Buscar cliente');
  const status = await screen.findByRole('status');
  expect(status.textContent).toBe(
    'No encontramos una cuenta con ese celular. Puedes crearla aquí.',
  );
  expect(status.tagName).toBe('OUTPUT');
  fill('Nombre', ' Nueva cuenta ');
  fill('Contraseña', ' clave-prueba ');
  submit('Crear cliente');
  await screen.findByRole('alert');
  submit('Crear cliente');
  await screen.findByText('Ana');
  expect(network.customer).toHaveBeenCalledWith({
    phone: '71234567',
    name: ' Nueva cuenta ',
    password: ' clave-prueba ',
  });
  fireEvent.click(button('Cambiar cliente'));
  expect(screen.getByLabelText('Número de celular')).toBeTruthy();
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
  await screen.findByRole('button', { name: 'Agregar Abrigo' });
  fireEvent.click(button('Siguiente'));
  await screen.findByRole('button', { name: 'Agregar Bolso' });
  expect(screen.queryByRole('button', { name: 'Agregar Sin precio' })).toBeNull();
  expect(network.authenticated).toHaveBeenCalledWith(API_ENDPOINTS.catalog.products.page, {
    query: { state: 'active', stock: 'yes', q: 'ropa', page: '2', pageSize: '10' },
    signal: expect.any(AbortSignal),
  });
  fill('Buscar un producto', 'otro término');
  await screen.findByText('No se encontraron productos.');
  expect(screen.queryByRole('button', { name: 'Agregar Bolso' })).toBeNull();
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

it('keeps a single sale total next to the mobile confirmation', () => {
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
});
