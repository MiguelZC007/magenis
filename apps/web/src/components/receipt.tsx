import type { AdminRow, QuoteView } from '@magenis/api-contract';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { SaleTotals } from '@/components/sale-breakdown';
import { money } from '@/lib/money';
import { DetailFields } from './record-dialog';

export function Receipt({
  order,
  date,
  status,
}: Readonly<{
  order: AdminRow | QuoteView;
  date: Intl.DateTimeFormat;
  status: ReactNode;
}>) {
  const t = useTranslations();
  const locale = useLocale();
  const history = 'customerName' in order;
  const quotation = history && !order.manualSale;
  const total = history ? order.total : order.amount;
  const amounts =
    order.manualSale ??
    (total === undefined ? undefined : { subtotal: total, discountAmount: 0, total });
  const state = history ? order.status : order.state;
  const saleMessage = state === 'CANCELLED' ? 'receipt.void' : 'receipt.thanks';
  const message = t(quotation ? 'receipt.' + state : saleMessage);
  const lines =
    order.manualSale?.lines ??
    order.lines?.map(({ name, productId, quantity, price, originalPrice }) => ({
      originalPrice,
      productId,
      name,
      quantity,
      unitPrice: price,
      discountAmount: 0,
      total: quantity * price,
    }));
  return (
    <article className="receipt">
      <header className="receipt-brand">
        <strong>Magenis Store</strong>
        <h2>{t(quotation ? 'orders.quote' : 'receipt.sale')}</h2>
      </header>
      <DetailFields
        fields={[
          [t('adminTable.date'), order.createdAt && date.format(new Date(order.createdAt))],
          [t('adminTable.customer'), history ? order.customerName : order.name],
          [t('panel.status'), status],
        ]}
      />
      <div className="receipt-columns">
        <span>{t('adminUi.product')}</span>
        <span>{t('panel.price')}</span>
      </div>
      <ul className="receipt-items" aria-label={t('adminUi.items')}>
        {lines?.map((line) => (
          <li key={line.productId ?? line.name}>
            <div>
              <strong>{line.name}</strong>
              <div>
                {line.quantity} ×{' '}
                {line.originalPrice && <del>{money(line.originalPrice, locale)} </del>}
                {money(line.unitPrice, locale)}
                {!!line.discountAmount && ` − ${money(line.discountAmount, locale)}`}
              </div>
            </div>
            <strong>{money(line.total, locale)}</strong>
          </li>
        )) ?? <li>{'detail' in order && order.detail}</li>}
      </ul>
      <SaleTotals amounts={amounts} />
      <footer>{message}</footer>
    </article>
  );
}
