export function money(cents: number, locale: string) {
  return (
    'Bs ' +
    new Intl.NumberFormat(locale === 'es' ? 'es-BO' : 'en', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(cents / 100)
  );
}
