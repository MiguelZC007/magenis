// @vitest-environment jsdom
import './web-setup';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import LotPage from '../../apps/web/src/app/[locale]/admin/(protected)/lots/[lotId]/page';
import LotsPage from '../../apps/web/src/app/[locale]/admin/(protected)/lots/page';
import ReportsPage from '../../apps/web/src/app/[locale]/admin/(protected)/reports/page';
import { Editor } from '../../apps/web/src/features/admin/editor';
import { AdminQuotations } from '../../apps/web/src/features/admin/panel';
import { ProductDetails } from '../../apps/web/src/features/admin/record-details';
import { ApiError, type RequestOptions } from '../../apps/web/src/lib/api/request';
import {
  API_ENDPOINTS as api,
  type Endpoint,
  type LotDetail,
  type ProfitReport,
} from '../../packages/api-contract/src';
import { routing } from './web-setup';

const network = vi.hoisted(() => ({ authenticated: vi.fn() }));
vi.mock('@/lib/api/session', () => ({ authenticated: network.authenticated }));
const mock = network.authenticated;

const lot: LotDetail = {
  id: 'lot',
  number: 12,
  purchaseDate: '2026-11-27',
  cost: 60000,
  received: 60,
  remaining: 58,
  averageCost: 1000,
  lines: [{ productId: 'coat', name: 'Abrigo', linked: true, received: 60, remaining: 58 }],
};
const expense = {
  id: 'freight',
  concept: 'Flete',
  date: '2026-11-27',
  amount: 3000,
  lotId: lot.id,
  lotNumber: lot.number,
};
const report: ProfitReport = {
  sales: 10500,
  investment: 60000,
  expenses: 3000,
  soldCost: 2000,
  salesWithUnknownCost: 500,
  unitsWithUnknownCost: 1,
  balance: -52500,
  profit: 5000,
  lots: [],
};
const page = (items: unknown[], total = items.length) => ({
  items,
  total,
  page: 1,
  pageSize: 10,
  hasMore: total > 10,
});
const origins = [
  { lotId: lot.id, lotNumber: lot.number, quantity: 58 },
  { lotId: null, lotNumber: null, quantity: 2 },
  { lotId: 'old', lotNumber: 9, quantity: 0 },
];
const button = (name: string) => screen.getByRole('button', { name });
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
const submit = (name: string) => fireEvent.submit(button(name).closest('form')!);
const quote = {
  id: 'quote',
  status: 'PENDING',
  customerName: 'Ana',
  createdAt: '2026-11-28T12:00:00Z',
  total: 4000,
  lines: [{ productId: 'coat', name: 'Abrigo', quantity: 2, price: 2000 }],
};

beforeEach(() => {
  mock.mockReset().mockImplementation(async (route: Endpoint) => {
    if (route === api.lots.page) return page([lot]);
    if (route === api.lots.create) return { id: lot.id };
    if (route === api.lots.detail) return lot;
    if (route === api.catalog.products.page) return page([{ id: 'coat', name: 'Abrigo' }], 15);
    if (route === api.reports.profit) return report;
    if (route === api.reports.expenses) return page([expense]);
    if (route === api.inventory.sources) return origins;
    if (route === api.quotations.page) return page([quote]);
    return {};
  });
});

it('muestra fotos, precio y existencias por origen tras reintentar la consulta de inventario', async () => {
  mock.mockRejectedValueOnce(new Error('offline'));
  const row = {
    id: 'coat',
    name: 'Abrigo',
    image: '/coat.jpg',
    additionalImages: ['/back.jpg'],
    description: 'De lana',
    linkedIds: ['x'],
    active: true,
    cost: 1000,
    amount: 2000,
  };
  const subcategories = [{ id: 'x', name: 'Invierno', active: true }];
  const { rerender } = render(<ProductDetails row={row} subcategories={subcategories} inventory />);
  expect(screen.getByText('Invierno')).toBeTruthy();
  expect(screen.getByText('De lana')).toBeTruthy();
  expect(screen.getByText('Bs 10,00')).toBeTruthy();
  expect(screen.getByText('Bs 20,00')).toBeTruthy();
  expect(screen.getByAltText('Abrigo, foto 2 de 2').getAttribute('src')).toBe('/back.jpg');
  fireEvent.click(await screen.findByRole('button', { name: 'Volver a intentar' }));
  expect((await screen.findByText('Lote n.º 12')).nextElementSibling?.textContent).toBe('58');
  expect(screen.getByText('Sin lote').nextElementSibling?.textContent).toBe('2');
  expect(screen.queryByText('Lote n.º 9')).toBeNull();
  const minimal = { id: row.id, name: row.name };
  rerender(<ProductDetails row={minimal} subcategories={subcategories} inventory />);
  expect(screen.getByText('Despublicada')).toBeTruthy();
  expect(screen.queryByRole('img')).toBeNull();
  rerender(
    <ProductDetails row={{ ...minimal, image: row.image }} subcategories={[]} inventory={false} />,
  );
  expect(screen.getByAltText('Abrigo, foto 1 de 1')).toBeTruthy();
  expect(screen.queryByText('Sin lote')).toBeNull();
});

it('recupera el desglose del lote y distingue las prendas desvinculadas', async () => {
  render(<LotsPage />);
  await screen.findByRole('link', { name: 'Lote n.º 12' });
  mock.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    ...lot,
    lines: [
      ...lot.lines,
      { productId: 'hat', name: 'Gorro', linked: false, received: 1, remaining: 0 },
    ],
  });
  fireEvent.click(button('Ver más'));
  fireEvent.click(await screen.findByRole('button', { name: 'Volver a intentar' }));
  const details = within(screen.getByRole('dialog'));
  expect(await details.findByText('Abrigo')).toBeTruthy();
  expect(details.getByText('Desvinculado').closest('li')?.textContent).toContain('Gorro');
  fireEvent.click(details.getByRole('button', { name: 'Cerrar' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('muestra el lote vacío al consultar sus productos desde el listado', async () => {
  render(<LotsPage />);
  await screen.findByRole('link', { name: 'Lote n.º 12' });
  mock.mockResolvedValueOnce({ ...lot, lines: [] });
  fireEvent.click(button('Ver más'));
  expect(await screen.findByText('Sin registros.')).toBeTruthy();
});

it('opens a lot after registering its date and purchase price', async () => {
  routing.params = new URLSearchParams({ q: '12' });
  render(<LotsPage />);
  expect((await screen.findByRole('link', { name: 'Lote n.º 12' })).getAttribute('href')).toBe(
    '/admin/lots/lot?q=12',
  );
  fireEvent.click(button('Crear lote'));
  fill('Fecha de compra', '2026-11-27');
  fill('Costo total de compra (Bs)', '600');
  submit('Guardar');
  await waitFor(() => expect(routing.push).toHaveBeenCalledWith('/admin/lots/lot?q=12'));
  expect(mock).toHaveBeenCalledWith(api.lots.create, {
    body: { id: expect.any(String), purchaseDate: '2026-11-27', cost: 60000 },
  });
});

it('loads lot details and submits link and unlink operations using the selected product', async () => {
  routing.params = new URLSearchParams({ q: '12' });
  render(await LotPage({ params: Promise.resolve({ lotId: lot.id }) }));
  await screen.findByRole('heading', { name: 'Lote n.º 12' });
  expect(screen.getByText('Bs 10,00')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Volver a lotes' }).getAttribute('href')).toBe(
    '/admin/lots?q=12',
  );
  fireEvent.click(button('Vincular producto'));
  await screen.findByRole('option', { name: 'Abrigo' });
  fill('Buscar producto por nombre', 'abrigo');
  await screen.findByRole('option', { name: 'Abrigo' });
  await waitFor(() =>
    expect(mock).toHaveBeenCalledWith(api.catalog.products.page, {
      query: expect.objectContaining({ q: 'abrigo' }),
      signal: expect.any(AbortSignal),
    }),
  );
  fill('Productos', 'coat');
  fill('Unidades recibidas', '2');
  fireEvent.submit(
    within(screen.getByRole('dialog'))
      .getByRole('button', { name: 'Vincular producto' })
      .closest('form')!,
  );
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(mock).toHaveBeenCalledWith(api.lots.link, {
    params: { lotId: 'lot' },
    body: { requestId: expect.any(String), productId: 'coat', quantity: 2 },
  });
  fireEvent.click(button('Desvincular producto'));
  expect(screen.getByText(/Se quitarán del inventario 58 unidades/)).toBeTruthy();
  fireEvent.submit(
    within(screen.getByRole('dialog'))
      .getByRole('button', { name: 'Desvincular producto' })
      .closest('form')!,
  );
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(mock).toHaveBeenCalledWith(api.lots.unlink, {
    params: { lotId: 'lot', productId: 'coat' },
    body: { requestId: expect.any(String) },
  });
});

it('renders empty lots and their load failures', async () => {
  mock.mockResolvedValue({ ...lot, averageCost: null, lines: [] });
  const { unmount } = render(await LotPage({ params: Promise.resolve({ lotId: lot.id }) }));
  expect(
    await screen.findByText('Vincula los productos que llegaron con esta compra.'),
  ).toBeTruthy();
  unmount();
  mock.mockRejectedValue(new ApiError('NOT_FOUND', 404));
  render(await LotPage({ params: Promise.resolve({ lotId: 'missing' }) }));
  expect(await screen.findByRole('alert')).toBeTruthy();
});

it('changes report dates and creates, edits and annuls expenses', async () => {
  mock.mockImplementation(async (route: Endpoint, options?: RequestOptions) => {
    if (route === api.reports.profit)
      return {
        ...report,
        lots: [
          {
            ...report,
            lotId: lot.id,
            lotNumber: lot.number,
            recovered: 10000,
            recoveryTarget: 63000,
            pending: 53000,
          },
        ],
      };
    if (route === api.reports.expenses)
      return page([
        expense,
        { ...expense, id: 'other', lotId: null, lotNumber: null, concept: 'Alquiler' },
      ]);
    if (route === api.lots.page) return page(options?.query?.q === '12' ? [lot] : []);
    return {};
  });
  render(<ReportsPage />);
  const table = await screen.findByRole('region', { name: 'Resultados por lote' });
  const scrollBy = vi.fn();
  Object.defineProperties(table, {
    clientWidth: { value: 294 },
    scrollBy: { value: scrollBy },
  });
  fireEvent.click(button('Más columnas'));
  fireEvent.click(button('Columnas anteriores'));
  expect(scrollBy.mock.calls).toEqual([[{ left: 182 }], [{ left: -182 }]]);
  expect(await screen.findByText('Ganancia parcial tras gastos')).toBeTruthy();
  expect(screen.getByText(/Hay 1 unidades vendidas sin costo registrado/)).toBeTruthy();
  expect(screen.getByText('Bs 530,00')).toBeTruthy();
  fill('Desde', '2026-10-01');
  await waitFor(() =>
    expect(mock).toHaveBeenCalledWith(api.reports.profit, {
      query: expect.objectContaining({ from: '2026-10-01' }),
      signal: expect.any(AbortSignal),
    }),
  );
  fireEvent.click(button('Registrar gasto'));
  fill('Concepto', 'Embalaje');
  fill('Importe (Bs)', '18.30');
  fill('Número de lote (opcional)', '13');
  submit('Guardar');
  expect(await screen.findByText('No encontramos ese número de lote.')).toBeTruthy();
  fill('Número de lote (opcional)', '12');
  submit('Guardar');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(mock).toHaveBeenCalledWith(api.reports.saveExpense, {
    body: {
      id: expect.any(String),
      date: expect.stringMatching(/^20\d\d-/),
      concept: 'Embalaje',
      amount: 1830,
      lotId: 'lot',
    },
  });
  const rent = within(await screen.findByRole('row', { name: /Alquiler/ }));
  expect(rent.getByText('General')).toBeTruthy();
  fireEvent.click(rent.getByRole('button', { name: 'Editar' }));
  fill('Importe (Bs)', '11');
  submit('Guardar');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(mock).toHaveBeenCalledWith(api.reports.saveExpense, {
    body: { id: 'other', date: '2026-11-27', concept: 'Alquiler', amount: 1100, lotId: null },
  });
  const freight = within(await screen.findByRole('row', { name: /Flete/ }));
  fireEvent.click(freight.getByRole('button', { name: 'Anular gasto' }));
  expect(screen.getByText(/Flete.*se excluirá/)).toBeTruthy();
  fireEvent.submit(
    within(screen.getByRole('dialog'))
      .getByRole('button', { name: 'Anular gasto' })
      .closest('form')!,
  );
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(mock).toHaveBeenCalledWith(api.reports.voidExpense, { params: { expenseId: 'freight' } });
});

it('shows an empty report, handles failures and closes the expense dialog', async () => {
  mock.mockImplementation(async (route: Endpoint) => {
    if (route === api.reports.expenses) return page([]);
    return { ...report, unitsWithUnknownCost: 0 };
  });
  const { unmount } = render(<ReportsPage />);
  await screen.findByText('No hay compras, ventas o gastos asociados a lotes en este período.');
  expect(screen.getByText('Ganancia tras gastos')).toBeTruthy();
  fireEvent.click(button('Registrar gasto'));
  fireEvent.click(button('Cancelar'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  unmount();
  mock.mockRejectedValue(new ApiError('INVALID_INPUT', 400));
  render(<ReportsPage />);
  await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
});

it('lets the approver split quantities among lots and checks that the allocation balances', async () => {
  render(<AdminQuotations />);
  fireEvent.click(await screen.findByRole('button', { name: 'Aprobar cotización' }));
  await screen.findByRole('dialog');
  const confirm = button('Confirmar y descontar');
  expect(confirm.hasAttribute('disabled')).toBe(true);
  fill('Lote n.º 12 (58 disponibles)', '59');
  expect(confirm.hasAttribute('disabled')).toBe(true);
  fill('Lote n.º 12 (58 disponibles)', '1');
  fill('Sin lote (2 disponibles)', '1');
  submit('Confirmar y descontar');
  await waitFor(() =>
    expect(mock).toHaveBeenCalledWith(api.quotations.approve, {
      params: { quotationId: 'quote' },
      body: {
        lines: [
          {
            productId: 'coat',
            origins: [
              { lotId: 'lot', quantity: 1 },
              { lotId: null, quantity: 1 },
            ],
          },
        ],
      },
    }),
  );
});

it('reports insufficient quotation stock before confirming and allows leaving the allocation dialog', async () => {
  mock.mockImplementation(async (route: Endpoint) =>
    route === api.quotations.page ? page([quote]) : [],
  );
  render(<AdminQuotations />);
  fireEvent.click(await screen.findByRole('button', { name: 'Aprobar cotización' }));
  await screen.findByText('No hay suficientes unidades.');
  mock.mockImplementation(async (route: Endpoint) =>
    route === api.quotations.page ? page([quote]) : origins,
  );
  fireEvent.click(button('Aprobar cotización'));
  await screen.findByRole('dialog');
  fireEvent.click(button('Cancelar'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('posts and refreshes signed adjustments when an origin changes', async () => {
  const row = { id: 'coat', name: 'Abrigo', detail: '', stock: 60 };
  let retry = false;
  mock.mockImplementation(async (route: Endpoint) => {
    if (route === api.inventory.sources) return origins;
    if (!retry) {
      retry = true;
      throw new ApiError('STOCK_ORIGINS_CHANGED', 409);
    }
    return {};
  });
  const saved = vi.fn();
  render(<Editor section="inventory" row={row} close={vi.fn()} saved={saved} />);
  fill('Tipo de ajuste', 'remove');
  fill('Cantidad de unidades', '2');
  const field = await screen.findByLabelText('Lote n.º 12 (58 disponibles)');
  fireEvent.change(field, { target: { value: '1' } });
  fill('Sin lote (2 disponibles)', '1');
  fill('Motivo', 'Ajuste');
  submit('Guardar');
  await screen.findByRole('alert');
  await waitFor(() =>
    expect(mock.mock.calls.filter(([route]) => route === api.inventory.sources)).toHaveLength(2),
  );
  expect(mock).toHaveBeenCalledWith(api.inventory.adjust, {
    params: { productId: 'coat' },
    body: {
      requestId: expect.any(String),
      reason: 'Ajuste',
      quantity: -2,
      origins: [
        { lotId: 'lot', quantity: 1 },
        { lotId: null, quantity: 1 },
      ],
    },
  });
  fill('Tipo de ajuste', 'add');
  fill('Cantidad de unidades', '1');
  const destination = await screen.findByLabelText('Destino de las unidades');
  fireEvent.change(destination, { target: { value: 'old' } });
  submit('Guardar');
  await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
  expect(mock).toHaveBeenCalledWith(api.inventory.adjust, {
    params: { productId: 'coat' },
    body: {
      requestId: expect.any(String),
      reason: 'Ajuste',
      quantity: 1,
      origins: [{ lotId: 'old', quantity: 1 }],
    },
  });
});
