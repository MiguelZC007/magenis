// @vitest-environment jsdom
import './web-setup';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import DiscountsPage from '../../apps/web/src/app/[locale]/admin/(protected)/discounts/page';
import { ApiError, type RequestOptions } from '../../apps/web/src/lib/api/request';
import {
  API_ENDPOINTS,
  type Discount,
  discountStatus,
  type Endpoint,
  offerPrice,
} from '../../packages/api-contract/src';

const mock = vi.hoisted(() => ({ request: vi.fn(), write: vi.fn() }));
vi.mock('@/lib/api/session', () => ({ authenticated: mock.request }));
const api = API_ENDPOINTS.catalog;
const discount: Discount = {
  name: 'Navidad',
  id: 'a',
  kind: 'PERCENT',
  value: 2000,
  revision: 3,
  active: true,
  startsAt: null,
  endsAt: null,
  productIds: ['1'],
};
const products = [
  {
    id: '1',
    name: 'Abrigo',
    amount: 10000,
    cost: 8100,
    categoryId: 'a',
    linkedIds: ['x'],
    image: '/coat.jpg',
  },
  { id: '2', name: 'Pantalón', amount: 9000, categoryId: 'a', linkedIds: ['x'] },
  { id: '3', name: 'Conjunto', amount: 20000, categoryId: 'b' },
  { id: '4', name: 'Vestido', amount: 5000, categoryId: 'b' },
];
const other: Discount = {
  ...discount,
  id: 'b',
  active: false,
  name: 'Verano',
  kind: 'FIXED',
  value: 5000,
  productIds: ['3'],
};
const dialog = () => within(screen.getByRole('dialog'));
const button = (name: string) => dialog().getByRole('button', { name }) as HTMLButtonElement;
const change = (label: string, value: string) =>
  fireEvent.change(dialog().getByLabelText(label), { target: { value } });

beforeEach(() => {
  mock.write.mockReset();
  mock.request.mockReset().mockImplementation(async (route: Endpoint, options: RequestOptions) => {
    if (route === api.discounts.list) return [discount, other];
    if (route === api.products.manage) return products;
    if (route === api.options)
      return {
        categories: [{ id: 'a', name: 'Ropa' }],
        subcategories: [{ id: 'x', name: 'Invierno' }],
      };
    return mock.write(route, options.body);
  });
});

async function open(action: string, name = 'Navidad') {
  render(<DiscountsPage />);
  const row = await screen.findByRole('row', { name: new RegExp(name) });
  fireEvent.click(within(row).getByRole('button', { name: action }));
}

it('aplica el descuento por unidad al inicio exacto y lo retira al vencer', () => {
  const startsAt = '2030-01-01T00:00:00-04:00';
  const endsAt = '2030-01-02T00:00:00-04:00';
  const scheduled = { ...discount, startsAt, endsAt };
  expect(discountStatus(scheduled, Date.parse(startsAt) - 1)).toBe('scheduled');
  expect(discountStatus(scheduled, Date.parse(startsAt))).toBe('active');
  expect(discountStatus(scheduled, Date.parse(endsAt))).toBe('ended');
  expect(offerPrice(103, discount)).toBe(82);
  expect(offerPrice(1, discount)).toBeNull();
  expect(offerPrice(5000, other)).toBeNull();
});

it('programa en hora de Bolivia, bloquea valores imposibles y advierte al vender bajo costo', async () => {
  await open('Editar descuento');
  change('Tipo de descuento', 'FIXED');
  change('Valor', '100');
  expect(button('Guardar').disabled).toBe(true);
  change('Valor', '25.25');
  expect(dialog().getByText('Productos por debajo del costo: 1')).toBeTruthy();
  change('Inicio (opcional)', '2030-05-01T20:00');
  change('Fin (opcional)', '2030-05-01T19:00');
  expect(button('Guardar').disabled).toBe(true);
  change('Fin (opcional)', '2030-05-02T20:00');
  fireEvent.click(button('Guardar'));
  await waitFor(() =>
    expect(mock.write).toHaveBeenCalledWith(api.discounts.save, {
      id: 'a',
      revision: 3,
      name: 'Navidad',
      kind: 'FIXED',
      value: 2525,
      active: true,
      startsAt: '2030-05-02T00:00:00.000Z',
      endsAt: '2030-05-03T00:00:00.000Z',
    }),
  );
});

it('conserva la selección al filtrar y comunica el conflicto si otra persona asigna una prenda', async () => {
  mock.write.mockRejectedValueOnce(new ApiError('DISCOUNT_OCCUPIED', 409));
  await open('Asignar productos');
  await dialog().findByRole('option', { name: 'Invierno' });
  expect(dialog().getByLabelText('Conjunto').hasAttribute('disabled')).toBe(true);
  change('Categorías', 'a');
  change('Subcategorías', 'x');
  fireEvent.click(dialog().getByLabelText('Seleccionar todos los disponibles (2)'));
  change('Buscar un producto', 'abrigo');
  fireEvent.click(dialog().getByLabelText('Abrigo'));
  change('Buscar un producto', '');
  fireEvent.click(dialog().getByLabelText('Solo seleccionados'));
  expect(dialog().queryByText('Abrigo')).toBeNull();
  expect(dialog().getByLabelText('Pantalón')).toBeTruthy();
  fireEvent.click(button('Guardar asignación'));
  expect((await dialog().findByRole('alert')).textContent).toContain('Otro descuento');
  expect(mock.write).toHaveBeenCalledWith(api.discounts.assign, {
    id: 'a',
    revision: 3,
    productIds: ['2'],
  });
});

it('reintenta la consulta y crea la primera promoción sin fechas ni productos', async () => {
  mock.request.mockRejectedValueOnce(new Error('offline'));
  render(<DiscountsPage />);
  const retry = await screen.findByRole('button', { name: 'Volver a intentar' });
  mock.request.mockResolvedValueOnce([]);
  fireEvent.click(retry);
  await screen.findByText(/Crea un descuento/);
  fireEvent.click(screen.getByRole('button', { name: 'Crear descuento' }));
  change('Nombre de la promoción', 'Otoño');
  change('Valor', '12.5');
  fireEvent.click(button('Guardar'));
  await waitFor(() =>
    expect(mock.write).toHaveBeenCalledWith(api.discounts.save, {
      name: 'Otoño',
      value: 1250,
      kind: 'PERCENT',
      active: true,
      startsAt: null,
      endsAt: null,
    }),
  );
});

it('muestra períodos abiertos y conserva las fechas al pausar una promoción programada', async () => {
  const startsAt = '2099-01-02T01:00:00.000Z';
  mock.request.mockResolvedValueOnce([
    { ...discount, startsAt, productIds: ['1', 'removed'] },
    { ...other, active: true, endsAt: '2020-12-25T18:00:00.000Z' },
  ]);
  render(<DiscountsPage />);
  const row = within(await screen.findByRole('row', { name: /Navidad/ }));
  expect(row.getByText('Programado')).toBeTruthy();
  expect(row.getByText(/ \/ —$/)).toBeTruthy();
  expect(screen.getByText('Finalizado')).toBeTruthy();
  fireEvent.click(row.getByRole('button', { name: 'Editar descuento' }));
  expect((dialog().getByLabelText('Inicio (opcional)') as HTMLInputElement).value).toBe(
    '2099-01-01T21:00',
  );
  fireEvent.click(button('Cancelar'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(row.getByRole('button', { name: 'Desactivar descuento' }));
  fireEvent.click(button('Desactivar descuento'));
  await waitFor(() =>
    expect(mock.write).toHaveBeenCalledWith(
      api.discounts.save,
      expect.objectContaining({ startsAt, active: false, revision: 3 }),
    ),
  );
});

it('impide asignar un monto igual al precio y guarda los productos válidos', async () => {
  await open('Asignar productos', 'Verano');
  expect(dialog().getByLabelText('Vestido').hasAttribute('disabled')).toBe(true);
  expect(dialog().getByText(/El descuento debe reducir/)).toBeTruthy();
  change('Buscar un producto', 'inexistente');
  expect(dialog().getByText('No se encontraron productos.')).toBeTruthy();
  change('Buscar un producto', 'Pantalón');
  fireEvent.click(dialog().getByLabelText('Pantalón'));
  fireEvent.click(button('Guardar asignación'));
  await waitFor(() =>
    expect(mock.write).toHaveBeenCalledWith(api.discounts.assign, {
      id: 'b',
      revision: 3,
      productIds: ['3', '2'],
    }),
  );
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('permite reactivar una promoción sin sustituir sus productos', async () => {
  await open('Activar descuento', 'Verano');
  fireEvent.click(button('Activar descuento'));
  await waitFor(() =>
    expect(mock.write).toHaveBeenCalledWith(
      api.discounts.save,
      expect.objectContaining({ id: 'b', active: true }),
    ),
  );
});

it('solo elimina la promoción después de confirmar la liberación de las prendas', async () => {
  await open('Eliminar descuento');
  expect(mock.write).not.toHaveBeenCalled();
  fireEvent.click(button('Eliminar descuento'));
  await waitFor(() =>
    expect(mock.write).toHaveBeenCalledWith(api.discounts.remove, { id: 'a', revision: 3 }),
  );
});
