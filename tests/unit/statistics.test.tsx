// @vitest-environment jsdom
import './web-setup';
import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_ENDPOINTS, type AnalyticsSummary } from '../../packages/api-contract/src';
import { ApiError } from '../../apps/web/src/lib/api/request';
import StatisticsPage from '../../apps/web/src/app/[locale]/admin/(protected)/statistics/page';
import { routing } from './web-setup';

const api = vi.hoisted(() => ({ authenticated: vi.fn() }));
vi.mock('@/lib/api/session', () => api);

const empty: AnalyticsSummary = {
  active: 0,
  visitors: 0,
  devices: { desktop: 0, mobile: 0, tablet: 0, unknown: 0 },
  measuredSince: '2026-11-27T04:00:00Z',
  updatedAt: '2026-11-27T15:15:00Z',
  days: [{ date: '2026-11-27', visitors: 0 }],
  transitions: [],
  journeys: [],
  products: [],
};

const week: AnalyticsSummary = {
  ...empty,
  updatedAt: '2026-11-27T15:14:00Z',
  visitors: 4,
  active: 1,
  days: [
    { date: '2026-11-26', visitors: null },
    { date: '2026-11-27', visitors: 4 },
  ],
  devices: { desktop: 1, mobile: 2, tablet: 1, unknown: 0 },
  transitions: [{ from: 'catalog', to: 'product', count: 2 }],
  journeys: [{ pages: ['catalog', 'product', 'cart'], count: 1 }],
  products: [
    {
      id: 'p1',
      slug: 'labial',
      name: 'Labial rosa',
      category: 'Maquillaje',
      visitors: 2,
      views: 3,
    },
    { id: 'p2', slug: null, name: 'Abrigo', category: 'Ropa', visitors: 1, views: 1 },
  ],
};

beforeEach(() => api.authenticated.mockReset());

function reports(...responses: (AnalyticsSummary | Error)[]) {
  let latest = empty;
  api.authenticated.mockImplementation(async (endpoint) => {
    if (endpoint === API_ENDPOINTS.catalog.options) return { categories: [], subcategories: [] };
    if (endpoint === API_ENDPOINTS.analytics.ranking)
      return {
        items: latest.products,
        total: latest.products.length,
        page: 1,
        pageSize: 10,
        hasMore: false,
      };
    const next = responses.shift();
    if (next instanceof Error) throw next;
    latest = next ?? latest;
    return latest;
  });
}
afterEach(() => vi.useRealTimers());

describe('administrator statistics', () => {
  it('shows the daily empty state, then the period, device counts, paths and product ranking', async () => {
    reports(empty, week);
    render(<StatisticsPage />);
    expect(screen.getByRole('status').textContent).toContain('Cargando');
    expect(await screen.findByText('Aún no hay recorridos en este período.')).toBeTruthy();
    expect(await screen.findByText('Aún no hay aperturas de fichas en este período.')).toBeTruthy();
    const filter = screen.getByRole('group', { name: 'Período de medición' });
    expect(within(filter).getByRole('button', { name: 'Hoy' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(within(filter).getByRole('button', { name: '7 días' }));

    expect(await screen.findByText('Catálogo → Ficha de producto → Carrito')).toBeTruthy();
    expect(screen.getByText('Antes del inicio de la medición')).toBeTruthy();
    expect(screen.getByText('Ver valores diarios')).toBeTruthy();
    expect(screen.getByText('—')).toBeTruthy();
    expect((await screen.findByRole('link', { name: 'Labial rosa' })).getAttribute('href')).toBe(
      '/products/labial',
    );
    expect(screen.getByRole('rowheader', { name: /Abrigo/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Abrigo' })).toBeNull();
    const devices = screen.getByRole('region', { name: 'Por dispositivo' });
    expect(within(devices).getByText('Celular').nextElementSibling?.textContent).toBe('2');
    expect(api.authenticated).toHaveBeenCalledWith(
      API_ENDPOINTS.analytics.summary,
      expect.objectContaining({ query: { period: '7d', includeProducts: 'no' } }),
    );
  });

  it('polls while visible, preserves the previous result on failure and retries', async () => {
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    reports(week, new ApiError('INTERNAL_ERROR', 500), empty);
    render(<StatisticsPage />);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(api.authenticated).not.toHaveBeenCalled();

    visibility.mockReturnValue('visible');
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    await act(() => vi.advanceTimersByTimeAsync(180));
    expect(screen.getByRole('link', { name: 'Labial rosa' })).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(screen.getByRole('alert').textContent).toContain('No se pudieron actualizar');
    expect(screen.getByRole('link', { name: 'Labial rosa' })).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Reintentar' })));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Labial rosa' })).toBeNull();
  });

  it.each([401, 403])('returns to sign-in when the API responds with %s', async (status) => {
    api.authenticated.mockRejectedValueOnce(new ApiError('access', status));
    render(<StatisticsPage />);
    await waitFor(() => expect(routing.replace).toHaveBeenCalledWith('/admin/sign-in'));
  });

  it.each(['resolve', 'reject'])('ignores a stale request that settles with %s', async (settle) => {
    let resolve!: (value: AnalyticsSummary) => void;
    let reject!: (error: Error) => void;
    api.authenticated
      .mockImplementationOnce(
        () =>
          new Promise((yes, no) => {
            resolve = yes;
            reject = no;
          }),
      )
      .mockImplementation(async (endpoint) =>
        endpoint === API_ENDPOINTS.catalog.options
          ? { categories: [], subcategories: [] }
          : endpoint === API_ENDPOINTS.analytics.ranking
            ? { items: [], total: 0, page: 1, pageSize: 10, hasMore: false }
            : empty,
      );
    render(<StatisticsPage />);
    fireEvent(document, new Event('visibilitychange'));
    expect(api.authenticated).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '30 días' }));
    expect(api.authenticated.mock.calls[0]?.[1].signal.aborted).toBe(true);
    expect(await screen.findByText('Aún no hay recorridos en este período.')).toBeTruthy();
    await act(async () => {
      if (settle === 'resolve') resolve(week);
      else reject(new Error('offline'));
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Labial rosa' })).toBeNull();
  });
});
