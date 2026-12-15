// @vitest-environment jsdom
import './web-setup';
import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AdminHome } from '../../apps/web/src/features/admin/admin-home';
import { type Endpoint, API_ENDPOINTS as endpoints } from '../../packages/api-contract/src';

const network = vi.hoisted(() => ({ authenticated: vi.fn() }));
vi.mock('@/lib/api/session', () => network);

const sale = { id: 'sale', name: 'Camila', amount: 32000, createdAt: '2026-11-30T16:00:00Z' };
const currentPage = (items: unknown[], total = items.length) => ({
  items,
  total,
  page: 1,
  pageSize: 10,
  hasMore: false,
});

beforeEach(() => {
  network.authenticated.mockReset();
});

it('shows daily totals, the three latest transactions, and links to the filtered pending lists', async () => {
  network.authenticated.mockImplementation(async (endpoint: Endpoint) => {
    if (endpoint === endpoints.reports.profit) return { sales: 32000 };
    if (endpoint === endpoints.sales.page)
      return currentPage([
        sale,
        { id: 'two', name: 'Alicia' },
        { id: 'three', name: 'Rosa' },
        { id: 'four', name: 'Beatriz' },
      ]);
    return currentPage([{ id: 'pending' }], endpoint === endpoints.quotations.page ? 3 : 1);
  });
  render(<AdminHome />);
  const daily = screen.getByRole('region', { name: 'Ventas de hoy' });
  await within(daily).findAllByText('Bs 320,00');
  expect(await within(daily).findByText('4')).toBeTruthy();
  expect(within(daily).getAllByRole('listitem')).toHaveLength(3);
  expect(within(daily).getByText('12:00')).toBeTruthy();
  expect(within(daily).queryByText('Beatriz')).toBeNull();
  expect(within(daily).getByRole('link', { name: 'Ver ventas' }).getAttribute('href')).toMatch(
    /\/admin\/sales\?status=APPROVED&from=\d{4}-\d{2}-\d{2}&to=/,
  );
  expect(
    (await screen.findByRole('link', { name: /^Cotizaciones pendientes\s*3$/ })).getAttribute(
      'href',
    ),
  ).toBe('/admin/quotations?status=PENDING');
  expect(
    (await screen.findByRole('link', { name: /^Productos sin existencias\s*1$/ })).getAttribute(
      'href',
    ),
  ).toBe('/admin/inventory?stock=no');
});

it('retains navigation during isolated failures and reloads zero values on retry', async () => {
  const failed = new Set<Endpoint>();
  network.authenticated.mockImplementation(async (endpoint: Endpoint) => {
    if (!failed.has(endpoint)) {
      failed.add(endpoint);
      throw new Error('offline');
    }
    return endpoint === endpoints.reports.profit ? { sales: 0 } : currentPage([]);
  });

  render(<AdminHome />);
  expect(screen.getByRole('link', { name: 'Nueva venta' }).getAttribute('href')).toBe(
    '/admin/checkout',
  );
  const daily = screen.getByRole('region', { name: 'Ventas de hoy' });
  const work = screen.getByRole('region', { name: 'Pendientes de atención' });
  await within(daily).findAllByRole('alert');
  await within(work).findAllByRole('alert');
  const retry = await screen.findAllByRole('button', { name: 'Volver a intentar' });
  expect(retry).toHaveLength(4);
  for (const button of retry) fireEvent.click(button);
  expect(await screen.findByText('Aún no hay ventas completadas hoy.')).toBeTruthy();
  expect(within(daily).getByText('Bs 0,00')).toBeTruthy();
  expect(
    await within(work).findByRole('link', { name: /^Cotizaciones pendientes\s*0$/ }),
  ).toBeTruthy();
  expect(
    await within(work).findByRole('link', { name: /^Productos sin existencias\s*0$/ }),
  ).toBeTruthy();
});
