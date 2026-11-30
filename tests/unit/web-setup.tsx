import React from 'react';
import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import messages from '../../apps/web/messages/es.json';

const routing = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  pathname: '/products',
  params: new URLSearchParams(),
}));
const serverLocale = vi.hoisted(() => ({ value: 'es' }));
export const translate = (namespace = '') => {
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
vi.mock('next/navigation', () => ({
  usePathname: () => routing.pathname,
  useSearchParams: () => routing.params,
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  redirect: vi.fn(),
}));
vi.mock('next/root-params', () => ({ locale: async () => serverLocale.value }));
vi.mock('next/image', () => ({
  default: ({ priority, preload, ...props }: Record<string, unknown>) => <img alt="" {...props} />,
}));
vi.mock('@mui/material-nextjs/v16-appRouter', () => ({
  AppRouterCacheProvider: ({ children }: { children: React.ReactNode }) => children,
}));
beforeEach(() =>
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
  }),
);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  routing.push.mockClear();
  routing.replace.mockClear();
  routing.pathname = '/products';
  routing.params = new URLSearchParams();
  serverLocale.value = 'es';
  localStorage.clear();
});

export { routing, serverLocale };
