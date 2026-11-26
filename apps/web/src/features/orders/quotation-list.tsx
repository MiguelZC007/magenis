'use client';
import { useCallback, useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import { useLocale, useTranslations } from 'next-intl';
import { API_ENDPOINTS, type QuoteView } from '@magenis/api-contract';
import { authenticated } from '@/lib/api/session';
import { ApiError } from '@/lib/api/request';
import { money } from '@/lib/money';
import { Feedback } from '@/components/feedback';
import { Link } from '@/i18n/navigation';
export function QuotationList({ admin = false }: Readonly<{ admin?: boolean }>) {
  const t = useTranslations(),
    locale = useLocale(),
    [quotes, setQuotes] = useState<QuoteView[] | null>(null),
    [error, setError] = useState<unknown>(null),
    [busy, setBusy] = useState(false);
  const load = useCallback(
    async () =>
      setQuotes(
        await authenticated<QuoteView[]>(
          admin ? API_ENDPOINTS.quotations.list : API_ENDPOINTS.quotations.mine,
        ),
      ),
    [admin],
  );
  useEffect(() => {
    void load().catch(setError);
  }, [load]);
  async function decide(quotationId: string, action: 'approve' | 'reject') {
    setBusy(true);
    setError(null);
    try {
      await authenticated(API_ENDPOINTS.quotations[action], { params: { quotationId } });
      await load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h1>{t(admin ? 'panel.quotations' : 'orders.title')}</h1>
      {error instanceof ApiError && error.status === 401 ? (
        <Link className="chip" href={admin ? '/admin/sign-in' : '/sign-in'}>
          {t('auth.signIn')}
        </Link>
      ) : (
        !!error && <Feedback error={error} />
      )}
      {!quotes && !error && <p>{t('common.loading')}</p>}
      {quotes?.length === 0 && <p>{t(admin ? 'panel.empty' : 'orders.empty')}</p>}
      {quotes?.map((q) => (
        <article className="row" key={q.id}>
          <div>
            <strong>{admin ? q.customerName : t('orders.quote') + ' · ' + q.id.slice(0, 8)}</strong>
            <p>{q.lines.map((l) => l.quantity + ' × ' + l.name).join(', ')}</p>
            <span>
              {money(q.total, locale)} · {t('states.' + q.status)}
            </span>
          </div>
          {admin && q.status === 'PENDING' && (
            <div className="actions">
              <Button variant="contained" disabled={busy} onClick={() => decide(q.id, 'approve')}>
                {t('panel.approve')}
              </Button>
              <Button disabled={busy} onClick={() => decide(q.id, 'reject')}>
                {t('panel.reject')}
              </Button>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
