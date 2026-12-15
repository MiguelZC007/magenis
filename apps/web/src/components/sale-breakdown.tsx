'use client';

import type { SaleAmounts } from '@magenis/api-contract';
import { useLocale, useTranslations } from 'next-intl';
import { money } from '@/lib/money';

export function SaleTotals({
  amounts,
  showTotal = true,
}: Readonly<{ amounts?: SaleAmounts; showTotal?: boolean }>) {
  const t = useTranslations('checkout');
  const locale = useLocale();
  return (
    <dl className="sale-totals" aria-live="polite">
      <div>
        <dt>{t('subtotal')}</dt>
        <dd>{amounts ? money(amounts.subtotal, locale) : '—'}</dd>
      </div>
      <div>
        <dt>{t('discount')}</dt>
        <dd>{amounts ? money(amounts.discountAmount, locale) : '—'}</dd>
      </div>
      {showTotal && (
        <div className="sale-total">
          <dt>{t('total')}</dt>
          <dd>{amounts ? money(amounts.total, locale) : '—'}</dd>
        </div>
      )}
    </dl>
  );
}
