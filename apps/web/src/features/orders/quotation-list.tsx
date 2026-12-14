'use client';
import { API_ENDPOINTS, type QuoteView } from '@magenis/api-contract';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Feedback } from '@/components/feedback';
import { Receipt } from '@/components/receipt';
import { ViewDetails } from '@/components/record-dialog';
import {
  AdminOrderAccess,
  EmptyShopping,
  ShoppingHeader,
  ShoppingPhoto,
  unitCount,
} from '@/components/shopping';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';
import { money } from '@/lib/money';

const filters = ['ALL', 'PENDING', 'APPROVED', 'COMPLETED', 'REJECTED', 'CANCELLED'] as const;
type Filter = (typeof filters)[number];

function orderState(order: QuoteView) {
  return order.manualSale && order.status === 'APPROVED' ? 'COMPLETED' : order.status;
}

function OrderCard({ order, date }: Readonly<{ order: QuoteView; date: Intl.DateTimeFormat }>) {
  const t = useTranslations();
  const locale = useLocale();
  const state = orderState(order);
  const title = `${t(order.manualSale ? 'orders.sale' : 'orders.quote')} #${order.id.slice(0, 8).toUpperCase()}`;
  const status = (
    <span className="order-status" data-state={state}>
      {t(state === 'COMPLETED' ? 'checkout.completed' : 'states.' + state)}
    </span>
  );
  return (
    <article className="order-card">
      <header>
        <div>
          <h2>{title}</h2>
          {order.createdAt && (
            <time dateTime={order.createdAt}>{date.format(new Date(order.createdAt))}</time>
          )}
        </div>
        {status}
      </header>
      <ul>
        {order.lines.map((line) => (
          <li key={line.slug ?? line.name}>
            <ShoppingPhoto line={line} small />
            <div>
              <strong>{line.name}</strong>
              <div>
                {line.quantity} ×{' '}
                {line.originalPrice && <del>{money(line.originalPrice, locale)} </del>}
                {money(line.price, locale)}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <footer>
        <div>
          <span>{t('shopping.units', { count: unitCount(order.lines) })}</span>
          {!!order.manualSale?.discountAmount && (
            <span>
              {t('checkout.discount')}: −{money(order.manualSale.discountAmount, locale)}
            </span>
          )}
          <strong className="money">
            {t('cart.total')} {money(order.total, locale)}
          </strong>
        </div>
        <ViewDetails title={title} receipt triggerLabel={t('orders.details')}>
          <Receipt order={order} date={date} status={status} />
        </ViewDetails>
      </footer>
    </article>
  );
}

function Orders({ orders }: Readonly<{ orders: QuoteView[] }>) {
  const t = useTranslations('orders');
  const locale = useLocale();
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'America/La_Paz' });
  const [filter, setFilter] = useState<Filter>('ALL');
  const states = new Set(orders.map(orderState));
  return (
    <>
      {states.size > 1 && (
        <fieldset className="order-filters" aria-label={t('filter')}>
          {filters.map(
            (value) =>
              (value === 'ALL' || states.has(value)) && (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {t('filters.' + value)}
                </button>
              ),
          )}
        </fieldset>
      )}
      <div className="order-list">
        {orders
          .filter((order) => filter === 'ALL' || filter === orderState(order))
          .map((order) => (
            <OrderCard key={order.id} order={order} date={date} />
          ))}
      </div>
    </>
  );
}

export function QuotationList() {
  const t = useTranslations(),
    [quotes, setQuotes] = useState<QuoteView[] | null>(null),
    [error, setError] = useState<unknown>(null);
  useEffect(() => {
    authenticated<QuoteView[]>(API_ENDPOINTS.quotations.mine).then(setQuotes).catch(setError);
  }, []);
  const status = error instanceof ApiError ? error.status : undefined;
  return (
    <section className="shopping orders-page">
      <ShoppingHeader title={t('orders.title')} browse={!!quotes?.length || status === 403} />
      {status === 401 && <EmptyShopping kind="signIn" />}
      {status === 403 && <AdminOrderAccess />}
      {!!error && status !== 401 && status !== 403 && <Feedback error={error} />}
      {!quotes && !error && <p>{t('common.loading')}</p>}
      {quotes && (quotes.length ? <Orders orders={quotes} /> : <EmptyShopping kind="orders" />)}
    </section>
  );
}
