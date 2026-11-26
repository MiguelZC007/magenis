// @vitest-environment jsdom
import './web-setup';
import { describe, it, expect, vi } from 'vitest';
import { API_ENDPOINTS } from '../../packages/api-contract/src';
import { ApiError, request } from '../../apps/web/src/lib/api/request';
import { loadCart, saveCart } from '../../apps/web/src/features/cart/selection';
import { localizedPath } from '../../apps/web/src/i18n/routing';
import { catalogHref } from '../../apps/web/src/features/catalog/catalog-href';
import { money } from '../../apps/web/src/lib/money';
import { languageAlternates } from '../../apps/web/src/lib/seo';

describe('browser request', () => {
  it('encodes queries and forwards tokens and multipart bodies', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json({ ok: true }));
    expect(
      await request(API_ENDPOINTS.catalog.products.list, { query: { q: 'a b' }, token: 'token' }),
    ).toEqual({ ok: true });
    expect(fetch).toHaveBeenLastCalledWith(
      '/api/products?q=a+b',
      expect.objectContaining({ headers: { Authorization: 'Bearer token' }, cache: 'no-store' }),
    );
    await request(API_ENDPOINTS.cart.review, { body: { items: [] } });
    expect(fetch).toHaveBeenLastCalledWith(
      '/api/cart/review',
      expect.objectContaining({
        body: '{"items":[]}',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const form = new FormData();
    form.append('name', 'image');
    await request(API_ENDPOINTS.catalog.media.upload, { body: form });
    expect(fetch).toHaveBeenLastCalledWith(
      '/api/admin/media',
      expect.objectContaining({ body: form, headers: {} }),
    );
  });
  it('preserves API error codes and handles non-JSON failures', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(Response.json({ code: 'FORBIDDEN' }, { status: 403 }));
    await expect(request(API_ENDPOINTS.auth.me)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      status: 403,
    });
    fetch.mockResolvedValue(new Response('unavailable', { status: 503 }));
    await expect(request(API_ENDPOINTS.auth.me)).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
      status: 503,
    });
    expect(new ApiError('CODE', 400).message).toBe('CODE');
  });
  it('refreshes once for concurrent calls, retries 401 and propagates other errors', async () => {
    vi.resetModules();
    const session = await import('../../apps/web/src/lib/api/session');
    const user = { user: { id: 'a', name: 'A', role: 'CUSTOMER' }, accessToken: 'one' };
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).endsWith('/auth/refresh')) return Response.json(user);
      return Response.json({ ok: true });
    });
    await Promise.all([
      session.authenticated(API_ENDPOINTS.auth.me),
      session.authenticated(API_ENDPOINTS.auth.me),
    ]);
    expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/refresh'))).toHaveLength(1);
    fetch
      .mockResolvedValueOnce(Response.json({}, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ ...user, accessToken: 'two' }))
      .mockResolvedValueOnce(Response.json({ ok: 'retry' }));
    expect(await session.authenticated(API_ENDPOINTS.auth.me)).toEqual({ ok: 'retry' });
    fetch.mockResolvedValueOnce(Response.json({}, { status: 403 }));
    await expect(session.authenticated(API_ENDPOINTS.auth.me)).rejects.toMatchObject({
      status: 403,
    });
    fetch.mockImplementation(async () => Response.json({ ok: true }));
    await session.signOut();
    fetch.mockRejectedValueOnce(new Error('offline'));
    await expect(session.renew()).rejects.toThrow('offline');
    fetch.mockResolvedValueOnce(Response.json(user));
    expect(await session.renew()).toEqual(user);
  });
});
describe('selection and presentation helpers', () => {
  it('creates stable cart requests and recovers from malformed local storage', () => {
    const empty = loadCart();
    expect(empty.items).toEqual([]);
    saveCart([
      { productId: '00000000-0000-4000-8000-000000000001', quantity: 1, expectedPrice: 100 },
    ]);
    expect(loadCart().items).toHaveLength(1);
    expect(loadCart().requestId).not.toBe(empty.requestId);
    localStorage.setItem('magenis.cart.v1', '{broken');
    expect(loadCart()).toHaveProperty('requestId');
  });
  it('uses default Spanish, English URLs and independent catalog parameters', () => {
    expect(localizedPath('es', '/products')).toBe('/products');
    expect(localizedPath('en', '/')).toBe('/en');
    expect(localizedPath('en', '/products')).toBe('/en/products');
    expect(catalogHref('', '', 'name')).toContain('/products');
    expect(catalogHref('ropa', 'a b', 'price-asc')).toContain(
      '/categories/ropa?q=a+b&sort=price-asc',
    );
    expect(languageAlternates('es', '/products').languages.en).toBe('/en/products');
    expect(money(12345, 'es')).toContain('123,45');
    expect(money(100, 'en')).toContain('1.00');
  });
});
