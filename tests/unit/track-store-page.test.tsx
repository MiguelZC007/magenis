// @vitest-environment jsdom
import './web-setup';
import { act, render, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_ENDPOINTS } from '../../packages/api-contract/src';
import { routing } from './web-setup';

const tracker = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/lib/api/request', () => ({ request: tracker.request }));

const tabKey = 'magenis.analytics.tab';
const savedTab = '0a0b581d-1385-4951-a80a-035c2410b973';
const { activity, view } = API_ENDPOINTS.analytics;

function showPage(persisted: boolean) {
  window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }));
}

function useLocks(request: ReturnType<typeof vi.fn>) {
  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } });
}

beforeEach(() => {
  vi.resetModules();
  sessionStorage.clear();
  tracker.request.mockReset().mockResolvedValue({ ok: true });
});
afterEach(() => {
  window.dispatchEvent(new Event('pagehide'));
  Reflect.deleteProperty(navigator, 'locks');
  vi.useRealTimers();
});

describe('storefront visit tracking', () => {
  it.each([
    ['?utm_source=ig', 'https://example.test/private', 'instagram'],
    ['?utm_source=fb', '', 'facebook'],
    ['?utm_source=wa', '', 'whatsapp'],
    ['?utm_source=unrecognized', '', 'other'],
    ['', 'https://www.google.com.bo/search?q=private', 'google'],
    ['', 'https://l.facebook.com/', 'facebook'],
    ['', 'https://instagram.com/', 'instagram'],
    ['', 'https://wa.me/1234', 'whatsapp'],
    ['', 'https://notgoogle.com/', 'other'],
  ])('sends just the channel for %s from %s', async (query, referrer, source) => {
    window.history.replaceState(null, '', `/products${query}`);
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer);
    const { TrackStorePage } = await import(
      '../../apps/web/src/features/analytics/track-store-page'
    );
    render(<TrackStorePage page="catalog" />);
    await waitFor(() => expect(tracker.request).toHaveBeenCalledTimes(1));
    const { body } = tracker.request.mock.calls[0]![1];
    expect(body.source).toBe(source);
    expect(JSON.stringify(body)).not.toMatch(/https:|utm_source|private/);
  });

  it('uses one tab across navigation and only tracks visible pages and restored history', async () => {
    vi.useFakeTimers();
    sessionStorage.setItem(tabKey, savedTab);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
      { type: 'reload' } as PerformanceNavigationTiming,
    ]);
    const { TrackStorePage } = await import(
      '../../apps/web/src/features/analytics/track-store-page'
    );
    const component = render(<TrackStorePage page="catalog" />);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(tracker.request).not.toHaveBeenCalled();

    visibility.mockReturnValue('visible');
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    expect(tracker.request).toHaveBeenNthCalledWith(
      1,
      view,
      expect.objectContaining({
        body: {
          id: expect.any(String),
          tabId: savedTab,
          page: 'catalog',
          source: 'direct',
          productId: undefined,
          reload: true,
        },
      }),
    );
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(tracker.request).toHaveBeenNthCalledWith(
      2,
      activity,
      expect.objectContaining({
        body: { tabId: savedTab },
      }),
    );

    routing.pathname = '/products/labial';
    await act(async () =>
      component.rerender(<TrackStorePage page="product" productId="lipstick" />),
    );
    expect(tracker.request).toHaveBeenNthCalledWith(
      3,
      view,
      expect.objectContaining({
        body: {
          id: expect.any(String),
          tabId: savedTab,
          page: 'product',
          source: 'direct',
          productId: 'lipstick',
          reload: false,
        },
      }),
    );
    await act(async () => showPage(false));
    expect(tracker.request).toHaveBeenCalledTimes(3);
    await act(async () => showPage(true));
    expect(tracker.request).toHaveBeenCalledTimes(4);

    component.unmount();
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(tracker.request).toHaveBeenCalledTimes(4);
  });

  it('releases the tab lock for history or reload, then reclaims the stored identity', async () => {
    const request = vi.fn(
      async (_: unknown, callbackOrOptions: unknown, callback?: (lock: object) => unknown) => {
        if (callback) return callback({});
        return (callbackOrOptions as () => unknown)();
      },
    );
    useLocks(request);
    const { TrackStorePage } = await import(
      '../../apps/web/src/features/analytics/track-store-page'
    );
    const component = render(<TrackStorePage page="catalog" />);
    await waitFor(() => expect(tracker.request).toHaveBeenCalledTimes(1));
    const id = sessionStorage.getItem(tabKey);
    expect(id).toBeTruthy();
    window.dispatchEvent(new Event('pagehide'));
    component.unmount();
    render(<TrackStorePage page="catalog" />);
    await waitFor(() => expect(tracker.request).toHaveBeenCalledTimes(2));
    expect(request.mock.calls.filter(([name]) => name === tabKey + '/' + id)).toHaveLength(2);
  });

  it('assigns a new ID when a duplicated tab has inherited a lock held elsewhere', async () => {
    sessionStorage.setItem(tabKey, savedTab);
    useLocks(
      vi.fn(async (_: unknown, callbackOrOptions: unknown, callback?: (lock: null) => unknown) => {
        if (callback) return callback(null);
        return (callbackOrOptions as () => unknown)();
      }),
    );
    const { TrackStorePage } = await import(
      '../../apps/web/src/features/analytics/track-store-page'
    );
    render(<TrackStorePage page="catalog" />);
    await waitFor(() => expect(tracker.request).toHaveBeenCalledTimes(1));
    const id = sessionStorage.getItem(tabKey);
    expect(id).not.toBe(savedTab);
    expect(tracker.request.mock.calls[0]?.[1].body.tabId).toBe(id);
  });

  it('keeps tracking after storage, lock and network failures', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    useLocks(
      vi.fn(async (_: unknown, callbackOrOptions: unknown, callback?: unknown) => {
        if (callback) throw new Error('lock unavailable');
        return (callbackOrOptions as () => unknown)();
      }),
    );
    tracker.request.mockRejectedValueOnce(new Error('offline'));
    const { TrackStorePage } = await import(
      '../../apps/web/src/features/analytics/track-store-page'
    );
    render(<TrackStorePage page="cart" />);
    await waitFor(() => expect(tracker.request).toHaveBeenCalledTimes(1));
    fireVisibility();
    await waitFor(() => expect(tracker.request).toHaveBeenCalledTimes(2));
    expect(tracker.request.mock.calls[1]?.[1].body.tabId).toBe(
      tracker.request.mock.calls[0]?.[1].body.tabId,
    );
  });

  it('skips tracking when the browser cannot generate secure event IDs', async () => {
    vi.stubGlobal('crypto', {});
    try {
      const { TrackStorePage } = await import(
        '../../apps/web/src/features/analytics/track-store-page'
      );
      render(<TrackStorePage page="catalog" />);
      fireVisibility();
      expect(tracker.request).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

function fireVisibility() {
  act(() => document.dispatchEvent(new Event('visibilitychange')));
}
