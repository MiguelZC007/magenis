import { cleanup } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, vi } from 'vitest';
import messages from '../../apps/web/messages/es.json';

const routing = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  redirect: vi.fn(),
  pathname: '/products',
  params: new URLSearchParams(),
}));
const serverLocale = vi.hoisted(() => ({ value: 'es' }));
const translate = (namespace = '') => {
  const t = (key: string, values: Record<string, unknown> = {}) => {
    const full = [namespace, key].filter(Boolean).join('.');
    let value: unknown = messages;
    for (const part of full.split('.')) value = (value as Record<string, unknown>)?.[part];
    let text = typeof value === 'string' ? value : full;
    for (const [key, replacement] of Object.entries(values))
      text = text.replaceAll('{' + key + '}', String(replacement));
    return text;
  };
  t.has = (key: string) => t(key) !== [namespace, key].filter(Boolean).join('.');
  return t;
};
vi.mock('next-intl', () => ({
  useTranslations: (namespace: string) => translate(namespace),
  useLocale: () => serverLocale.value,
  hasLocale: (locales: string[], locale: string) => locales.includes(locale),
  NextIntlClientProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('next-intl/server', () => ({
  getTranslations: async (config: string | { namespace: string }) =>
    translate(typeof config === 'string' ? config : config?.namespace),
  getLocale: async () => serverLocale.value,
  getRequestConfig: (config: unknown) => config,
}));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  useRouter: () => routing,
  usePathname: () => routing.pathname,
  redirect: vi.fn(),
}));
function subscribeToSearch(listener: () => void) {
  window.addEventListener('popstate', listener);
  return () => window.removeEventListener('popstate', listener);
}
const currentSearch = () => window.location.search;
vi.mock('next/navigation', () => ({
  usePathname: () => routing.pathname,
  useSearchParams: () => {
    const search = React.useSyncExternalStore(subscribeToSearch, currentSearch);
    return search ? new URLSearchParams(search) : routing.params;
  },
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  redirect: routing.redirect,
}));
vi.mock('next/root-params', () => ({ locale: async () => serverLocale.value }));
vi.mock('next/image', () => ({
  default: ({ priority, preload, ...props }: Record<string, unknown>) => <img alt="" {...props} />,
}));
vi.mock('@mui/material-nextjs/v16-appRouter', () => ({
  AppRouterCacheProvider: ({ children }: { children: React.ReactNode }) => children,
}));
beforeEach(() => {
  const replaceState = window.history.replaceState.bind(window.history);
  vi.spyOn(window.history, 'replaceState').mockImplementation((...args) => {
    replaceState(...args);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  routing.push.mockClear();
  routing.replace.mockClear();
  routing.redirect.mockClear();
  routing.pathname = '/products';
  routing.params = new URLSearchParams();
  serverLocale.value = 'es';
  window.history.replaceState(null, '', '/');
  localStorage.clear();
});

export { routing, serverLocale };
