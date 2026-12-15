'use client';
import {
  API_ENDPOINTS,
  type CartLine,
  type CartReview,
  type Selection,
} from '@magenis/api-contract';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Feedback } from '@/components/feedback';
import { EmptyShopping, ShoppingHeader, ShoppingPhoto, unitCount } from '@/components/shopping';
import { StoreIcon } from '@/components/store-icon';
import { trackQuotation } from '@/features/analytics/track-store-page';
import { useRouter } from '@/i18n/navigation';
import { ApiError, request } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';
import { money } from '@/lib/money';
import { loadCart, saveCart } from './selection';

type Edit = (change: (items: Selection[]) => Selection[]) => Promise<void>;

function CartItem({ line, busy, edit }: Readonly<{ line: CartLine; busy: boolean; edit: Edit }>) {
  const t = useTranslations('cart');
  const errors = useTranslations('errors');
  const locale = useLocale();
  const name = line.name || t('unavailable');
  const excluded = line.issue === 'UNAVAILABLE' || line.issue === 'INSUFFICIENT_STOCK';
  function update(change: Partial<Pick<Selection, 'quantity' | 'expectedPrice'>>) {
    return edit((items) =>
      items.map((item) => (item.productId === line.productId ? { ...item, ...change } : item)),
    );
  }
  return (
    <article className="cart-item">
      <ShoppingPhoto line={line} />
      <div className="cart-info">
        <h2>{name}</h2>
        {line.name && (
          <div>
            {t('unitPrice')}:{' '}
            {line.issue === 'PRICE_CHANGED' && <del>{money(line.expectedPrice, locale)} </del>}
            {line.issue !== 'PRICE_CHANGED' && line.originalPrice !== undefined && (
              <del>{money(line.originalPrice, locale)} </del>
            )}
            <strong>{money(line.price, locale)}</strong>
          </div>
        )}
        {line.availableStock > 0 && (
          <span className="cart-stock">
            <StoreIcon name={excluded ? 'alert' : 'check'} />
            {t('stock', { count: line.availableStock })}
          </span>
        )}
      </div>
      <Tooltip title={t('remove')}>
        <span className="cart-remove">
          <IconButton
            aria-label={`${t('remove')} ${name}`}
            disabled={busy}
            onClick={() =>
              edit((items) => items.filter((item) => item.productId !== line.productId))
            }
          >
            <StoreIcon name="remove" />
          </IconButton>
        </span>
      </Tooltip>
      <div className="cart-controls">
        <div className="cart-quantity">
          <IconButton
            disabled={busy || line.quantity <= 1 || !line.availableStock}
            aria-label={t('decrease', { name })}
            onClick={() => update({ quantity: Math.min(line.availableStock, line.quantity - 1) })}
          >
            <StoreIcon name="decrease" />
          </IconButton>
          <input
            aria-label={t('quantity') + ' · ' + name}
            type="number"
            inputMode="numeric"
            min="1"
            max={line.availableStock || undefined}
            defaultValue={line.quantity}
            key={line.quantity}
            disabled={busy || !line.availableStock}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
            onBlur={({ currentTarget }) => {
              const quantity = currentTarget.valueAsNumber;
              currentTarget.value = String(line.quantity);
              if (Number.isInteger(quantity) && quantity > 0 && quantity !== line.quantity)
                void update({ quantity });
            }}
          />
          <IconButton
            disabled={busy || line.quantity >= line.availableStock}
            aria-label={t('increase', { name })}
            onClick={() => update({ quantity: line.quantity + 1 })}
          >
            <StoreIcon name="increase" />
          </IconButton>
        </div>
        {excluded ? (
          <span>{t('excluded')}</span>
        ) : (
          <strong className="money">{money(line.subtotal, locale)}</strong>
        )}
      </div>
      {line.issue && (
        <div className="cart-issue">
          <StoreIcon name="alert" />
          <output>{errors(line.issue)}</output>
          {line.issue === 'PRICE_CHANGED' && (
            <Button disabled={busy} onClick={() => update({ expectedPrice: line.price })}>
              {t('acceptPrice')}
            </Button>
          )}
        </div>
      )}
    </article>
  );
}

export function CartPage() {
  const t = useTranslations('cart'),
    shopping = useTranslations('shopping'),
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
      trackQuotation();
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
  const savings =
    review?.lines.reduce(
      (sum, line) =>
        sum +
        (line.originalPrice && line.subtotal
          ? line.originalPrice * line.quantity - line.subtotal
          : 0),
      0,
    ) ?? 0;
  return (
    <section className="shopping cart-page">
      <ShoppingHeader title={t('title')} browse={!!review?.lines.length} />
      {!!error && <Feedback error={error} />}
      {!review && !error && <p>{common('loading')}</p>}
      {review?.lines.length === 0 && <EmptyShopping kind="cart" />}
      {review && review.lines.length > 0 && (
        <div className="cart-layout">
          <div>
            <div className="cart-list-heading">
              <strong>{shopping('units', { count: unitCount(review.lines) })}</strong>
              <Button disabled={busy} onClick={() => edit(() => [])}>
                {t('clear')}
              </Button>
            </div>
            {review.lines.map((line) => (
              <CartItem key={line.productId} line={line} busy={busy} edit={edit} />
            ))}
          </div>
          <aside className="cart-summary" aria-label={t('summary')}>
            <h2>
              <StoreIcon name="orders" />
              {t('summary')}
            </h2>
            <ul>
              {review.lines.map((line) => (
                <li key={line.productId}>
                  <span>
                    {line.quantity} × {line.name || t('unavailable')}
                  </span>
                  <strong>
                    {line.quantity > line.availableStock ? '—' : money(line.subtotal, locale)}
                  </strong>
                </li>
              ))}
            </ul>
            {savings > 0 && (
              <span className="offer-tag">{t('savings', { amount: money(savings, locale) })}</span>
            )}
            <p>{t('note')}</p>
            <div className="cart-submit">
              {!review.canSubmit && <strong className="error">{t('issues')}</strong>}
              <div aria-live="polite">
                {t('total')} <strong>{money(review.total, locale)}</strong>
              </div>
              <Button variant="contained" disabled={busy || !review.canSubmit} onClick={submit}>
                {t('submit')}
              </Button>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
