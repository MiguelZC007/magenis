import type { SaleDiscount } from '@magenis/api-contract';

export function discountLabel({ kind, value }: SaleDiscount, locale: string) {
  return kind === 'FIXED' ? money(value, locale) : (value / 100).toLocaleString(locale) + '%';
}

export function money(cents: number, locale: string) {
  return (
    'Bs ' +
    new Intl.NumberFormat(locale === 'es' ? 'es-BO' : 'en', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(cents / 100)
  );
}
