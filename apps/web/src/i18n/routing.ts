import { defineRouting } from 'next-intl/routing';
export const routing = defineRouting({
  locales: ['es', 'en'],
  defaultLocale: 'es',
  localePrefix: 'as-needed',
  localeDetection: false,
  localeCookie: false,
});
export function localizedPath(locale: string, path: string) {
  if (locale !== 'en') return path;
  return path === '/' ? '/en' : '/en' + path;
}
