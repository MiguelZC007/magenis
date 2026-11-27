import { localizedPath } from '@/i18n/routing';
export function paginatedPath(path: string, page?: string) {
  const number = Number(page);
  return Number.isSafeInteger(number) && number > 1 ? path + '?page=' + number : path;
}
export function languageAlternates(locale: string, path: string) {
  return {
    canonical: localizedPath(locale, path),
    languages: { es: path, en: localizedPath('en', path), 'x-default': path },
  };
}
