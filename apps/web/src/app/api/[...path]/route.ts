import { isIP } from 'node:net';
import { API_ENDPOINTS, API_PREFIX, endpointPath } from '@magenis/api-contract';

// Keep the browser on the storefront origin and resolve the backend at runtime.
async function forward(request: Request) {
  const incoming = new URL(request.url);
  const origin = process.env.API_ORIGIN ?? 'http://127.0.0.1:4310';
  const upstream = new URL(origin);
  upstream.pathname = incoming.pathname;
  upstream.search = incoming.search;
  if (!upstream.pathname.startsWith(API_PREFIX + '/')) return new Response(null, { status: 404 });
  const headers = new Headers();
  for (const key of ['authorization', 'cookie', 'content-type', 'accept']) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  if (
    upstream.pathname === endpointPath(API_ENDPOINTS.analytics.activity) ||
    upstream.pathname === endpointPath(API_ENDPOINTS.analytics.view)
  ) {
    const agent = request.headers.get('user-agent');
    if (agent) headers.set('user-agent', agent);
    // Traefik appends its peer. Never relay a client-supplied chain of addresses.
    const peer = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
    if (process.env.ANALYTICS_TRUST_PROXY === '1' && peer && isIP(peer)) {
      headers.set('x-forwarded-for', peer);
    }
  }
  try {
    const init: RequestInit & { duplex?: 'half' } = {
      method: request.method,
      headers,
      cache: 'no-store',
      redirect: 'manual',
      signal: request.signal,
    };
    // An empty POST can still expose a stream. Forwarding it as chunked makes Fastify expect a media type.
    if (request.method !== 'GET' && request.body && request.headers.get('content-length') !== '0') {
      init.body = request.body;
      init.duplex = 'half';
    }
    const result = await fetch(upstream, init);
    const responseHeaders = new Headers({ 'cache-control': 'private, no-store' });
    const contentType = result.headers.get('content-type');
    if (contentType) responseHeaders.set('content-type', contentType);
    for (const cookie of result.headers.getSetCookie())
      responseHeaders.append('set-cookie', cookie);
    return new Response(result.body, { status: result.status, headers: responseHeaders });
  } catch {
    return Response.json({ code: 'INTERNAL_ERROR' }, { status: 502 });
  }
}

export { forward as GET, forward as POST };
