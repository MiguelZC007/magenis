import { localizedPath } from '@/i18n/routing';
export function languageAlternates(locale: string, path: string) {
  return {
    canonical: localizedPath(locale, path),
    languages: { es: path, en: localizedPath('en', path), 'x-default': path },
  };
}
