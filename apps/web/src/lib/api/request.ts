import { type Endpoint, endpointPath } from '@magenis/api-contract';
export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}
export interface RequestOptions {
  params?: Record<string, string>;
  query?: Record<string, string>;
  body?: unknown;
  token?: string;
  signal?: AbortSignal;
  responseType?: 'blob';
}
export async function request<T>(endpoint: Endpoint, options: RequestOptions = {}): Promise<T> {
  const base =
    typeof window === 'undefined' ? (process.env.API_ORIGIN ?? 'http://127.0.0.1:4310') : '';
  const path = endpointPath(endpoint, options.params);
  const query = new URLSearchParams(options.query).toString();
  const headers: Record<string, string> = {};
  const multipart = options.body instanceof FormData;
  if (options.body !== undefined && !multipart) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = 'Bearer ' + options.token;
  const res = await fetch(base + path + (query ? '?' + query : ''), {
    method: endpoint.method,
    headers,
    body: options.body instanceof FormData ? options.body : JSON.stringify(options.body),
    cache: 'no-store',
    signal: options.signal,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.code ?? 'INTERNAL_ERROR', res.status);
  }
  return (options.responseType === 'blob' ? res.blob() : res.json()) as Promise<T>;
}
