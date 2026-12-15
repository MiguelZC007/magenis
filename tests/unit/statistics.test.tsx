// @vitest-environment jsdom
import './web-setup';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StatisticsPage from '../../apps/web/src/app/[locale]/admin/(protected)/statistics/page';
import { ApiError } from '../../apps/web/src/lib/api/request';
import { type AnalyticsSummary, API_ENDPOINTS } from '../../packages/api-contract/src';
import { routing } from './web-setup';

const api = vi.hoisted(() => ({ authenticated: vi.fn() }));
vi.mock('@/lib/api/session', () => api);

const empty: AnalyticsSummary = {
  active: 0,
  geography: { total: 0, abroad: 0, countries: [], cities: [] },
  visitors: 0,
  devices: { desktop: 0, mobile: 0, tablet: 0, unknown: 0 },
  measuredSince: '2026-11-27T04:00:00Z',
  updatedAt: '2026-11-27T15:15:00Z',
  days: [{ date: '2026-11-27', visitors: 0, excluded: 0, flagged: 0 }],
  today: '2026-11-27',
  oldestDay: '2025-11-28',
  views: 0,
  sessions: 0,
  averageSeconds: null,
  previousVisitors: null,
  previousViews: null,
  previousSessions: null,
  sources: { direct: 0, google: 0, facebook: 0, instagram: 0, whatsapp: 0, other: 0, unknown: 0 },
  traffic: { external: 0, internal: 0, bot: 0, suspicious: 0, unknown: 0 },
  funnel: { catalog: 0, product: 0, cart: 0, quotation: 0 },
  hours: [],
  pages: [],
  pattern: null,
  excludedDevice: false,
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
    { date: '2026-11-26', visitors: null, excluded: 0, flagged: 0 },
    { date: '2026-11-27', visitors: 4, excluded: 0, flagged: 0 },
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

beforeEach(() => {
  api.authenticated.mockReset();
});

function reports(...responses: (AnalyticsSummary | Error)[]) {
  let latest = empty;
  api.authenticated.mockImplementation(async (endpoint, options) => {
    if (endpoint === API_ENDPOINTS.analytics.review) return { updated: 53 };
    if (endpoint === API_ENDPOINTS.analytics.device) return { excludedDevice: true };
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
    return {
      ...latest,
      tab: options.query.tab,
      countries: latest.geography.countries.map((item) => item.country).filter(Boolean),
      from: latest.days[0]?.date,
      flaggedDays: latest.days.filter((item) => item.flagged),
    };
  });
}
afterEach(() => vi.useRealTimers());

function openTab(name: string) {
  fireEvent.click(screen.getByRole('tab', { name }));
}

describe('administrator statistics', () => {
  it('muestra el valor de la barra con ratón y teclado y abre el día seleccionado', async () => {
    reports(week, empty, week, empty);
    window.history.replaceState(null, '', '?period=7d');
    render(<StatisticsPage />);
    const bar = await screen.findByRole('button', { name: /Visitantes únicos: 4/ });
    const label = bar.getAttribute('aria-label')!;
    for (const [enter, leave] of [
      [fireEvent.mouseEnter, fireEvent.mouseLeave],
      [fireEvent.focus, fireEvent.blur],
    ] as const) {
      enter(bar);
      expect(screen.getByText(label)).toBeTruthy();
      leave(bar);
      expect(screen.getByText(/Selecciona un día/)).toBeTruthy();
    }
    fireEvent.click(bar);
    await screen.findByText('Ver valores por hora');
    expect(window.location.search).toContain('day=2026-11-27');
    fireEvent.click(screen.getByRole('button', { name: /Volver al período/ }));
    fireEvent.click(await screen.findByText('Ver valores diarios'));
    fireEvent.click(screen.getByRole('button', { name: /^27 \D+$/ }));
    await screen.findByText('Ver valores por hora');
    expect(window.location.search).toContain('day=2026-11-27');
  });

  it('distingue errores de fecha de errores de red y permite volver a hoy', async () => {
    reports(empty, new ApiError('INVALID_INPUT', 400), new Error('offline'), empty);
    window.history.replaceState(null, '', '?period=7d&traffic=all');
    render(<StatisticsPage />);
    await screen.findByText('Ver valores por hora');
    fireEvent.click(screen.getByRole('button', { name: 'Personalizado' }));
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudieron actualizar');
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2020-01-01' } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2020-02-01' } });
    fireEvent.submit(screen.getByLabelText('Desde').closest('form')!);
    expect((await screen.findByRole('alert')).textContent).toContain('últimos 12 meses');
    fireEvent.click(screen.getByRole('button', { name: 'Hoy' }));
    await screen.findByText('Ver valores por hora');
    expect(window.location.search).toBe('?traffic=all');
    fireEvent.change(screen.getByRole('combobox', { name: 'Tráfico' }), {
      target: { value: 'clean' },
    });
    await screen.findByText('Ver valores por hora');
    expect(window.location.search).toBe('');
  });

  it('ordena las procedencias, informa fallos de clasificación y desglosa las páginas vistas', async () => {
    reports({
      ...week,
      days: [week.days[1]!],
      traffic: { ...week.traffic, bot: 4 },
      sources: { ...week.sources, google: 1, instagram: 3 },
      views: 6,
      pages: [{ page: 'product', views: 6 }],
      pattern: { count: 4, review: 'auto', start: empty.measuredSince!, end: empty.updatedAt },
    });
    window.history.replaceState(null, '', '?tab=traffic&traffic=bot');
    render(<StatisticsPage />);
    const sources = within(await screen.findByRole('region', { name: 'Procedencia' }));
    expect(sources.getAllByRole('term').map((term) => term.textContent)).toEqual([
      'Instagram',
      'Google',
    ]);
    expect(screen.getByText(/Los bots se identifican/)).toBeTruthy();
    api.authenticated.mockRejectedValueOnce(new Error('offline'));
    fireEvent.change(screen.getByLabelText('Clasificación de este grupo'), {
      target: { value: 'internal' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar clasificación' }));
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo guardar');
    openTab('Recorridos');
    const pages = within(await screen.findByRole('region', { name: 'Páginas de la tienda' }));
    expect(pages.getByText('Ficha de producto').nextElementSibling?.textContent).toBe('6');
  });

  it('distingue la falta de visitas de las visitas sin ciudad identificada', async () => {
    const geography = {
      total: 1,
      abroad: 0,
      countries: [{ country: 'BO', visitors: 1 }],
      cities: [],
    };
    reports(
      empty,
      { ...week, geography },
      {
        ...week,
        geography: {
          ...geography,
          cities: [{ country: 'BO', city: null, region: null, visitors: 1 }],
        },
      },
    );
    window.history.replaceState(null, '', '?tab=locations');
    render(<StatisticsPage />);
    await screen.findByText(/No hay ubicaciones/);
    expect(screen.queryByText(/Ciudades ·/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '7 días' }));
    await screen.findByText(/Ciudades ·/);
    expect(screen.getByText(/No hay ubicaciones/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '30 días' }));
    expect(await screen.findByText('Sin ciudad identificada')).toBeTruthy();
  });
  it('keeps worldwide totals visible and filters both reports by country across periods', async () => {
    const geography = {
      total: 4,
      abroad: 1,
      countries: [
        { country: 'BO', visitors: 2 },
        { country: 'AR', visitors: 1 },
        { country: null, visitors: 1 },
      ],
      cities: [{ country: 'AR', city: 'Rosario', region: 'Santa Fe', visitors: 1 }],
    };
    reports({ ...week, geography });
    window.history.replaceState(null, '', '?tab=locations');
    render(<StatisticsPage />);
    const select = screen.getByRole('combobox', { name: 'País' });
    await screen.findByRole('option', { name: 'Argentina' });
    fireEvent.change(select, { target: { value: 'AR' } });
    const region = within(await screen.findByRole('region', { name: 'Navegadores por país' }));
    expect(region.getByText('Ciudades · Argentina')).toBeTruthy();
    expect(region.getByText('Santa Fe, Argentina')).toBeTruthy();
    expect(region.getByText('Bolivia')).toBeTruthy();
    expect(region.getByText('Sin ubicación')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '7 días' }));
    await screen.findByText('Ciudades · Argentina');
    openTab('Productos');
    await waitFor(() => {
      for (const endpoint of [API_ENDPOINTS.analytics.summary, API_ENDPOINTS.analytics.ranking]) {
        expect(api.authenticated).toHaveBeenCalledWith(
          endpoint,
          expect.objectContaining({
            query: expect.objectContaining({ country: 'AR', period: '7d' }),
          }),
        );
      }
    });
    openTab('Ubicaciones');
    fireEvent.change(select, { target: { value: 'abroad' } });
    expect(await screen.findByText('Ciudades · Fuera de Bolivia')).toBeTruthy();
    fireEvent.change(select, { target: { value: '' } });
    expect(await screen.findByText('Ciudades · Todo el mundo')).toBeTruthy();
    expect(new URLSearchParams(window.location.search).get('tab')).toBe('locations');
    expect(new URLSearchParams(window.location.search).has('country')).toBe(false);
  });

  it('opens an excluded spike, reviews just that day and keeps the traffic filter on return', async () => {
    const period = {
      ...week,
      days: [week.days[0]!, { date: '2026-11-27', visitors: 3, excluded: 53, flagged: 53 }],
    };
    const pattern = {
      count: 53,
      start: '2026-11-27T07:20:00Z',
      end: '2026-11-27T08:44:00Z',
      review: 'auto',
    } as const;
    const day = {
      ...empty,
      pattern,
      visitors: 3,
      previousVisitors: 1,
      views: 3,
      sessions: 3,
      averageSeconds: 64,
      hours: [{ hour: 3, visitors: 0, excluded: 28, views: 0 }],
      pages: [{ page: 'catalog' as const, views: 3 }],
      sources: { ...empty.sources, google: 3 },
    };
    reports(
      period,
      day,
      { ...day, pattern: { ...pattern, review: 'external' }, visitors: 56 },
      day,
      period,
    );
    window.history.replaceState(null, '', '?period=30d');
    render(<StatisticsPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Revisar .*53 navegadores/ }));
    expect(await screen.findByText(/53 navegadores de una sola vista/)).toBeTruthy();
    expect(screen.getByRole('img', { name: /03:00 .*Fuera del filtro: 28/ })).toBeTruthy();
    expect(screen.getByText('Período anterior: 1')).toBeTruthy();
    expect(screen.getByText('Duración media: 1:04')).toBeTruthy();
    expect(screen.queryByText('Google')).toBeNull();
    fireEvent.change(screen.getByLabelText('Clasificación de este grupo'), {
      target: { value: 'external' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar clasificación' }));
    expect(await screen.findByText('Clasificación actualizada.')).toBeTruthy();
    expect(api.authenticated).toHaveBeenCalledWith(API_ENDPOINTS.analytics.review, {
      body: { day: '2026-11-27', decision: 'external' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Tráfico' }), {
      target: { value: 'all' },
    });
    await waitFor(() =>
      expect(api.authenticated).toHaveBeenCalledWith(
        API_ENDPOINTS.analytics.summary,
        expect.objectContaining({
          query: expect.objectContaining({
            traffic: 'all',
            tab: 'overview',
            period: 'custom',
            from: '2026-11-27',
            to: '2026-11-27',
          }),
        }),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: /Volver al período/ }));
    expect(await screen.findByText('Ver valores diarios')).toBeTruthy();
    expect(window.location.search).toBe('?period=30d&traffic=all');
  });

  it('applies a custom range and updates the device marker after saving', async () => {
    reports(empty, empty, week, { ...week, excludedDevice: true });
    render(<StatisticsPage />);
    await screen.findByText('Ver valores por hora');
    fireEvent.click(screen.getByRole('button', { name: 'Personalizado' }));
    await screen.findByText('Ver valores por hora');
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-26' } });
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-11-27' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await screen.findByText('Ver valores diarios');
    expect(api.authenticated).toHaveBeenCalledWith(
      API_ENDPOINTS.analytics.summary,
      expect.objectContaining({
        query: { period: 'custom', from: '2026-11-26', to: '2026-11-27', tab: 'overview' },
      }),
    );
    api.authenticated.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Excluir este dispositivo' }));
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo guardar');
    fireEvent.click(screen.getByRole('button', { name: 'Excluir este dispositivo' }));
    expect(await screen.findByText('Dispositivo excluido')).toBeTruthy();
  });

  it('loads only the active tab and retains the period across all reports', async () => {
    reports(empty, empty, empty, week);
    render(<StatisticsPage />);
    expect(screen.getByRole('status').textContent).toContain('Cargando');
    await screen.findByText('Ver valores por hora');
    expect(screen.getByRole('tab', { name: 'Resumen', selected: true })).toBeTruthy();
    expect(screen.getAllByRole('tab')).toHaveLength(5);
    expect(screen.queryByText('Productos más visitados')).toBeNull();
    openTab('Recorridos');
    expect(await screen.findByText('Aún no hay recorridos en este período.')).toBeTruthy();
    expect(api.authenticated.mock.calls.map(([endpoint]) => endpoint)).toEqual([
      API_ENDPOINTS.analytics.summary,
      API_ENDPOINTS.analytics.summary,
    ]);
    openTab('Productos');
    expect(await screen.findByText('Aún no hay aperturas de fichas en este período.')).toBeTruthy();
    const filter = screen.getByRole('group', { name: 'Período de medición' });
    expect(within(filter).getByRole('button', { name: 'Hoy' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(within(filter).getByRole('button', { name: '7 días' }));

    expect((await screen.findByRole('link', { name: 'Labial rosa' })).getAttribute('href')).toBe(
      '/products/labial',
    );
    expect(screen.getByRole('rowheader', { name: /Abrigo/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Abrigo' })).toBeNull();
    openTab('Recorridos');
    expect(await screen.findByText('Catálogo → Ficha de producto → Carrito')).toBeTruthy();
    openTab('Tráfico');
    const devices = await screen.findByRole('region', { name: 'Por dispositivo' });
    expect(within(devices).getByText('Celular').nextElementSibling?.textContent).toBe('2');
    openTab('Resumen');
    expect(await screen.findByText('Antes del inicio de la medición')).toBeTruthy();
    expect(screen.getByText('Ver valores diarios')).toBeTruthy();
    expect(screen.getByText('—')).toBeTruthy();
    expect(api.authenticated).toHaveBeenCalledWith(
      API_ENDPOINTS.analytics.summary,
      expect.objectContaining({ query: { period: '7d', tab: 'overview' } }),
    );
  });

  it('polls while visible, preserves the previous result on failure and retries', async () => {
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    reports(week, new ApiError('INTERNAL_ERROR', 500), empty);
    window.history.replaceState(null, '', '?tab=products');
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
            : { ...empty, tab: 'overview', countries: [] },
      );
    render(<StatisticsPage />);
    fireEvent(document, new Event('visibilitychange'));
    expect(api.authenticated).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: '30 días' }));
    expect(api.authenticated.mock.calls[0]?.[1].signal.aborted).toBe(true);
    expect(await screen.findByText('Ver valores por hora')).toBeTruthy();
    await act(async () => {
      if (settle === 'resolve') resolve(week);
      else reject(new Error('offline'));
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Labial rosa' })).toBeNull();
  });
});
