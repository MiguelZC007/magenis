'use client';
import { API_ENDPOINTS, type Endpoint, type SignInResult } from '@magenis/api-contract';
import { request, ApiError, type RequestOptions } from './request';
let session: SignInResult | null = null;
let renewal: Promise<SignInResult> | undefined;
export function remember(result: SignInResult) {
  session = result;
  return result;
}
export function renew() {
  renewal ??= request<SignInResult>(API_ENDPOINTS.auth.refresh)
    .then(remember)
    .finally(() => {
      renewal = undefined;
    });
  return renewal;
}
export async function authenticated<T>(endpoint: Endpoint, options: RequestOptions = {}) {
  const current = session ?? (await renew());
  try {
    return await request<T>(endpoint, { ...options, token: current.accessToken });
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    session = null;
    return request<T>(endpoint, { ...options, token: (await renew()).accessToken });
  }
}
export async function signOut() {
  await request(API_ENDPOINTS.auth.signOut);
  session = null;
}
