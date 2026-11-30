'use client';
import { useState, useEffect } from 'react';
import Button from '@mui/material/Button';
import { useLocale, useTranslations } from 'next-intl';
import { API_ENDPOINTS, type CartReview, type Selection } from '@magenis/api-contract';
import { ApiError, request } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';
import { Feedback } from '@/components/feedback';
import { money } from '@/lib/money';
import { Link, useRouter } from '@/i18n/navigation';
import { loadCart, saveCart } from './selection';

export function CartPage() {
  const t = useTranslations('cart'),
    errors = useTranslations('errors'),
    common = useTranslations('common'),
    locale = useLocale(),
    router = useRouter();
  const [review, setReview] = useState<CartReview | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(null);
  async function refresh() {
    const { items } = loadCart();
    setReview(await request<CartReview>(API_ENDPOINTS.cart.review, { body: { items } }));
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: Load once on mount; refresh only uses the stable state setter.
  useEffect(() => {
    void refresh().catch(setError);
  }, []);
  async function edit(change: (items: Selection[]) => Selection[]) {
    setBusy(true);
    setError(null);
    try {
      const items = change(loadCart().items);
      const result = await request<CartReview>(API_ENDPOINTS.cart.review, { body: { items } });
      saveCart(items);
      setReview(result);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const cart = loadCart();
      await authenticated(API_ENDPOINTS.quotations.submit, { body: cart });
      if (loadCart().requestId === cart.requestId) saveCart([]);
      router.push('/my-orders');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        router.push('/sign-in?from=cart');
        return;
      }
      setError(e);
      await refresh().catch(setError);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="narrow">
      <h1>{t('title')}</h1>
      {!!error && <Feedback error={error} />}
      {!review && !error && <p>{common('loading')}</p>}
      {review?.lines.length === 0 && (
        <>
          <p>{t('empty')}</p>
          <Link href="/products">{common('home')}</Link>
        </>
      )}
      {review && review.lines.length > 0 && (
        <>
          <div className="rows">
            {review.lines.map((line) => (
              <article className="row" key={line.productId}>
                <div>
                  <h2>{line.name || t('unavailable')}</h2>
                  <span>{t('stock', { count: line.availableStock })}</span>
                  {line.issue && <output>{errors(line.issue)}</output>}
                </div>
                <div className="actions">
                  <label>
                    {t('quantity')}{' '}
                    <input
                      aria-label={t('quantity') + ' · ' + line.name}
                      style={{ width: 70 }}
                      type="number"
                      min="1"
                      defaultValue={line.quantity}
                      key={line.quantity}
                      disabled={busy}
                      onBlur={(e) => {
                        const quantity = e.currentTarget.valueAsNumber;
                        if (!Number.isInteger(quantity) || quantity < 1) {
                          e.currentTarget.value = String(line.quantity);
                          return;
                        }
                        if (quantity !== line.quantity)
                          void edit((items) =>
                            items.map((i) =>
                              i.productId === line.productId ? { ...i, quantity } : i,
                            ),
                          );
                      }}
                    />
                  </label>
                  <strong>{money(line.subtotal, locale)}</strong>
                  <Button
                    disabled={busy}
                    onClick={() =>
                      edit((items) => items.filter((i) => i.productId !== line.productId))
                    }
                  >
                    {t('remove')}
                  </Button>
                  {line.issue === 'PRICE_CHANGED' && (
                    <Button
                      disabled={busy}
                      onClick={() =>
                        edit((items) =>
                          items.map((i) =>
                            i.productId === line.productId
                              ? { ...i, expectedPrice: line.price }
                              : i,
                          ),
                        )
                      }
                    >
                      {t('acceptPrice')}
                    </Button>
                  )}
                </div>
              </article>
            ))}
          </div>
          <p>
            <strong>
              {t('total')} · {money(review.total, locale)}
            </strong>
          </p>
          <div className="actions">
            <Button variant="contained" disabled={busy || !review.canSubmit} onClick={submit}>
              {t('submit')}
            </Button>
            <Button disabled={busy} onClick={() => edit(() => [])}>
              {t('clear')}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
