import type { AdminRow, CatalogOption, QuoteView } from '@magenis/api-contract';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { SaleTotals } from '@/components/sale-breakdown';
import { money } from '@/lib/money';
import { AdminLoadError } from './admin-list';
import { useProductOrigins } from './stock-selection';
import { DetailFields } from './table-actions';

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
  const quotation = 'customerName' in order;
  const total = quotation ? order.total : order.amount;
  const amounts =
    order.manualSale ??
    (total === undefined ? undefined : { subtotal: total, discountAmount: 0, total });
  const message = quotation
    ? t('receipt.' + order.status)
    : t(order.state === 'CANCELLED' ? 'receipt.void' : 'receipt.thanks');
  const lines =
    order.manualSale?.lines ??
    order.lines?.map(({ name, productId, quantity, price }) => ({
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
          [t('adminTable.customer'), quotation ? order.customerName : order.name],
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
                {line.quantity} × {money(line.unitPrice, locale)}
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

function InventoryOrigins({ productId }: Readonly<{ productId: string }>) {
  const t = useTranslations();
  const { sources, error, reload } = useProductOrigins(productId);
  if (error) return <AdminLoadError error={error} retry={reload} />;
  if (!sources) return <output>{t('common.loading')}</output>;
  return (
    <DetailFields
      fields={sources
        .filter(({ quantity }) => quantity > 0)
        .map(({ lotNumber, quantity }) => [
          lotNumber === null ? t('lots.unassigned') : t('lots.number', { number: lotNumber }),
          quantity,
        ])}
    />
  );
}

export function ProductDetails({
  row,
  subcategories,
  inventory,
}: Readonly<{
  row: AdminRow;
  subcategories: CatalogOption[];
  inventory: boolean;
}>) {
  const t = useTranslations();
  const locale = useLocale();
  const photos = row.image ? [row.image, ...(row.additionalImages ?? [])] : [];
  const linked = subcategories.filter(({ id }) => row.linkedIds?.includes(id));
  return (
    <>
      <DetailFields
        fields={[
          [t('editor.cost'), row.cost === undefined ? '—' : money(row.cost, locale)],
          [t('panel.subcategories'), linked.map(({ name }) => name).join(', ') || '—'],
          [t('editor.description'), row.description || '—'],
        ]}
      />
      {inventory && (
        <>
          <DetailFields
            fields={[
              [t('editor.price'), row.amount === undefined ? '—' : money(row.amount, locale)],
              [
                t('adminTable.publication'),
                t(row.active ? 'adminUi.published' : 'adminUi.unpublished'),
              ],
            ]}
          />
          <InventoryOrigins productId={row.id} />
        </>
      )}
      {photos.length > 0 && (
        <div className="record-photos">
          {photos.map((src, index) => (
            <Image
              key={src}
              src={src}
              width={360}
              height={450}
              sizes="(max-width: 600px) 42vw, 260px"
              alt={t('catalog.galleryPhoto', {
                name: row.name,
                position: index + 1,
                total: photos.length,
              })}
            />
          ))}
        </div>
      )}
    </>
  );
}
