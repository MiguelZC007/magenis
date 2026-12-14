import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '../../apps/web/src/app/api/[...path]/route';
import { request } from '../../apps/web/src/lib/api/request';
import { API_ENDPOINTS } from '../../packages/api-contract/src';

const upstream = 'http://127.0.0.1:4310';
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
describe('same-origin API gateway', () => {
  it('only relays the trusted last hop to storefront analytics', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({}));
    async function forward(path: string, chain: string) {
      await POST(
        new Request(`https://public.example/api/${path}`, {
          method: 'POST',
          headers: { 'x-forwarded-for': chain },
        }),
      );
      return new Headers(fetch.mock.lastCall![1]?.headers).get('x-forwarded-for');
    }
    vi.stubEnv('ANALYTICS_TRUST_PROXY', '0');
    expect(await forward('analytics/views', '190.16.0.1')).toBeNull();
    vi.stubEnv('ANALYTICS_TRUST_PROXY', '1');
    expect(await forward('analytics/views', '8.8.8.8, 190.16.0.1')).toBe('190.16.0.1');
    expect(await forward('analytics/activity', '2001:db8::1')).toBe('2001:db8::1');
    expect(await forward('analytics/views', '8.8.8.8, invalid')).toBeNull();
    expect(await forward('auth/sign-in', '190.16.0.1')).toBeNull();
  });

  it('does not turn an empty refresh POST into a chunked upload', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({}));
    const refresh = new Request('https://public.example/api/auth/refresh', {
      method: 'POST',
      headers: { 'content-length': '0' },
      body: new Uint8Array(),
    });
    await POST(refresh);
    expect(fetch.mock.lastCall?.[1]?.body).toBeUndefined();
  });
  it('forwards the path, query, safe headers, streaming body and all cookies', async () => {
    vi.stubEnv('API_ORIGIN', upstream);
    const headers = new Headers({ 'content-type': 'application/json' });
    headers.append('set-cookie', 'refresh=one; HttpOnly');
    headers.append('set-cookie', 'another=two; Secure');
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response('{"ok":true}', { status: 201, headers }));
    const incoming = new Request('https://public.example/api/auth/sign-in?next=cart', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer token',
        cookie: 'old=one',
        accept: 'application/json',
        'x-untrusted': 'discard',
      },
      body: '{"phone":"69680252"}',
    });
    const response = await POST(incoming);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.getSetCookie()).toHaveLength(2);
    const [url, options = {}] = fetch.mock.lastCall!;
    expect(String(url)).toBe(upstream + '/api/auth/sign-in?next=cart');
    expect(new Headers(options.headers).get('x-untrusted')).toBeNull();
    expect(options.body).toBe(incoming.body);
    expect(options.signal).toBe(incoming.signal);
    expect(options.redirect).toBe('manual');
  });
  it('keeps the API path guard, error responses and missing content types predictable', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => new Response(null, { status: 204 }));
    expect((await GET(new Request('https://public.example/elsewhere'))).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
    expect((await GET(new Request('https://public.example/api/products'))).status).toBe(204);
    fetch.mockRejectedValue(new Error('connection refused with private details'));
    const response = await GET(new Request('https://public.example/api/products'));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ code: 'INTERNAL_ERROR' });
  });
  it('resolves server requests using API_ORIGIN', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json([]));
    await request(API_ENDPOINTS.catalog.products.list);
    expect(fetch.mock.lastCall![0]).toBe(upstream + '/api/products');
    vi.stubEnv('API_ORIGIN', 'https://api.example');
    await request(API_ENDPOINTS.catalog.products.list);
    expect(fetch.mock.lastCall![0]).toBe('https://api.example/api/products');
  });
});
