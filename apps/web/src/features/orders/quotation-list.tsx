'use client';
import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { API_ENDPOINTS, type QuoteView } from '@magenis/api-contract';
import { authenticated } from '@/lib/api/session';
import { ApiError } from '@/lib/api/request';
import { money } from '@/lib/money';
import { Feedback } from '@/components/feedback';
import { SaleBreakdown } from '@/components/sale-breakdown';
import { Link } from '@/i18n/navigation';
export function QuotationList() {
  const t = useTranslations(),
    locale = useLocale(),
    [quotes, setQuotes] = useState<QuoteView[] | null>(null),
    [error, setError] = useState<unknown>(null);
  useEffect(() => {
    authenticated<QuoteView[]>(API_ENDPOINTS.quotations.mine).then(setQuotes).catch(setError);
  }, []);
  return (
    <section>
      <h1>{t('orders.title')}</h1>
      {error instanceof ApiError && error.status === 401 ? (
        <Link className="chip" href="/sign-in">
          {t('auth.signIn')}
        </Link>
      ) : (
        !!error && <Feedback error={error} />
      )}
      {!quotes && !error && <p>{t('common.loading')}</p>}
      {quotes?.length === 0 && <p>{t('orders.empty')}</p>}
      {quotes?.map((q) => (
        <article className="row" key={q.id}>
          <div>
            <strong>
              {t(q.manualSale ? 'orders.sale' : 'orders.quote') + ' · ' + q.id.slice(0, 8)}
            </strong>
            <p>{q.lines.map((l) => l.quantity + ' × ' + l.name).join(', ')}</p>
            <span>
              {money(q.total, locale)} ·{' '}
              {t(
                q.manualSale && q.status === 'APPROVED'
                  ? 'checkout.completed'
                  : 'states.' + q.status,
              )}
            </span>
            {q.manualSale && <SaleBreakdown sale={q.manualSale} />}
          </div>
        </article>
      ))}
    </section>
  );
}
